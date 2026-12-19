/**
 * The daily AI-character story video.
 *  1. `npm run daily` writes the story and one prompt per 8-second clip to outbox/<date>/story/.
 *  2. You make each clip (Gemini app, or later the API) and save them as story/clips/clip-1.mp4, clip-2.mp4, ...
 *  3. `npm run story` joins them into story.mp4 with captions and an end card, and adds it to the
 *     approval page. Approving it posts it, labelled as AI-generated.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { DecisionError, packageFor } from "../approval/store.js";
import { nowIso, type DB } from "../db/db.js";
import type { Fact } from "../facts.js";
import { log } from "../log.js";
import { MAX_WORDS_PER_SCENE, SCENE_SECONDS } from "./prompt.js";
import { scenePrompts } from "./scene-prompts.js";
import { Story } from "./schema.js";
import { pickSituation, SITUATIONS, type Situation } from "./situations.js";
import { validateStory } from "./validate.js";
import type { StoryWriter } from "./writer.js";

const CLIP_EXT = [".mp4", ".mov", ".m4v", ".webm"];

/** Yesterday's (or the latest earlier) situation, so two days in a row never repeat. */
function lastSituation(outbox: string, date: string): string | null {
  if (!existsSync(outbox)) return null;
  const days = readdirSync(outbox).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < date).sort().reverse();
  for (const d of days) {
    const f = join(outbox, d, "story", "story.json");
    if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8")).situation?.id ?? null;
  }
  return null;
}

export async function writeStoryKit(opts: { date: string; dir: string; writer: StoryWriter; facts: Map<string, Fact>; outbox: string; maxAttempts?: number }) {
  const { date, dir, writer, facts } = opts;
  const situation: Situation = pickSituation(date, lastSituation(opts.outbox, date), SITUATIONS);
  let story: Story | null = null;
  let feedback: string[] = [];
  const attempts = writer.name === "fixture" ? 1 : (opts.maxAttempts ?? 3);
  for (let i = 1; i <= attempts && !story; i++) {
    const draft = await writer.write({ situation, date, facts, feedback });
    draft.hashtags = draft.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`));
    const v = validateStory(draft, facts);
    if (v.ok) story = draft;
    else {
      log.warn("story failed validation", { attempt: i, errors: v.errors });
      feedback = v.errors;
    }
  }
  if (!story) throw new Error(`Story for ${date} failed validation: ${feedback.join("; ")}`);

  const out = join(dir, "story");
  mkdirSync(join(out, "clips"), { recursive: true });
  const prompts = scenePrompts(story);
  prompts.forEach((p, i) => writeFileSync(join(out, `prompt-${i + 1}.txt`), p + "\n"));
  writeFileSync(join(out, "story.json"), JSON.stringify({ situation, story }, null, 2) + "\n");
  writeFileSync(join(out, "prompts.md"), promptsDoc(date, story, prompts));
  log.info("story written", { date, situation: situation.id, scenes: story.scenes.length });
  return { situation, story };
}

function promptsDoc(date: string, story: Story, prompts: string[]) {
  const n = prompts.length;
  return `# ${story.title} (${date})

${n} clips of ${SCENE_SECONDS} seconds. Make them in order, one per prompt, in the Gemini app (Video):

1. Paste prompt 1 and generate. Save it as \`clips/clip-1.mp4\`.
2. For clip 2 onwards, also attach the **last frame of the previous clip** as the starting image
   (open the clip, pause on the last frame, screenshot it). This keeps the people and place identical.
3. If a clip cuts a sentence off or changes someone's look, generate it again. Each clip has at most ${MAX_WORDS_PER_SCENE} spoken words, so it should fit.
4. When all ${n} are in \`clips/\`, run \`npm run story\`.

${prompts.map((p, i) => `## Clip ${i + 1}\n\n\`\`\`\n${p}\n\`\`\``).join("\n\n")}
`;
}

/** Finds clip-1..clip-N in story/clips. */
export function findClips(dir: string, count: number): { found: string[]; missing: number[] } {
  const folder = join(dir, "story", "clips");
  const files = existsSync(folder) ? readdirSync(folder) : [];
  const found: string[] = [];
  const missing: number[] = [];
  for (let i = 1; i <= count; i++) {
    const f = files.find((x) => CLIP_EXT.includes(extname(x).toLowerCase()) && new RegExp(`^clip[-_ ]?0?${i}\\.`, "i").test(x));
    if (f) found.push(join(folder, f));
    else missing.push(i);
  }
  return { found, missing };
}

/** Joins the clips, renders story.mp4 + cover, and puts the story on the approval page. */
export async function stitchStory(db: DB, date: string, deps: { render?: typeof renderStory } = {}) {
  const pkg = packageFor(db, date);
  if (!pkg) throw new Error(`No package for ${date}. Run npm run daily first.`);
  const file = join(pkg.dir, "story", "story.json");
  if (!existsSync(file)) throw new Error(`No story for ${date} (expected ${file}).`);
  const { situation, story } = JSON.parse(readFileSync(file, "utf8")) as { situation: Situation; story: Story };
  const parsed = Story.parse(story);
  const { found, missing } = findClips(pkg.dir, parsed.scenes.length);
  if (missing.length) throw new Error(`Missing clip ${missing.join(", ")} in ${join(pkg.dir, "story", "clips")} (name them clip-1.mp4, clip-2.mp4, ...)`);
  const itemId = `${date}:story`;
  if (db.prepare("SELECT 1 FROM decisions WHERE item_id=?").get(itemId)) throw new DecisionError(`${itemId} was already reviewed; not re-stitching it`);

  const names = Object.fromEntries(parsed.characters.map((c) => [c.id, c.name]));
  const { seconds } = await (deps.render ?? renderStory)(
    date,
    found.map((f, i) => ({ file: f, lines: parsed.scenes[i].lines.map((l) => (story.characters.length > 1 ? `${names[l.who] ?? l.who}: ${l.line}` : l.line)) })),
    parsed.hook,
    join(pkg.dir, "story.mp4"),
    join(pkg.dir, "story-cover.jpg"),
  );

  const json = pkg.json;
  json.items.story = { file: "story.mp4", cover: "story-cover.jpg", seconds: Math.round(seconds), situation: situation.id, format: parsed.format, aiCharacters: true };
  db.prepare("UPDATE packages SET json=? WHERE date=?").run(JSON.stringify(json), date);
  writeFileSync(join(pkg.dir, "package.json"), JSON.stringify(json, null, 2) + "\n");

  const caption = `${parsed.caption.text.trim()}\n\n${parsed.hashtags.join(" ")}`;
  const body = parsed.caption.text.trim().replace(/\s*link in bio\.?/gi, "").trim();
  const yt = `${parsed.youtubeTitle}\n\n${body}\n\nGet LemmeType on the App Store: ${json.links?.youtube?.tracked ?? "https://apps.apple.com/app/id6836193229"}\n\n${parsed.hashtags.join(" ")}`;
  db.prepare("DELETE FROM posts WHERE item_id=?").run(itemId);
  db.prepare("DELETE FROM items WHERE id=?").run(itemId);
  db.prepare("INSERT INTO items (id, date, kind, targets, caption, youtube, status, revision, updated_at) VALUES (?,?,?,?,?,?, 'pending', 1, ?)").run(
    itemId,
    date,
    "story",
    JSON.stringify(["instagram", "youtube"]),
    caption,
    yt,
    nowIso(),
  );
  log.info("story ready for approval", { item: itemId, seconds: Math.round(seconds) });
  return { itemId, seconds };
}

/** Copies the clips into public/ (the renderer serves files from there) and renders. */
export async function renderStory(date: string, clips: { file: string; lines: string[] }[], hook: string, outMp4: string, outCover: string) {
  const { getVideoMetadata } = await import("@remotion/renderer");
  const { renderStoryVideo } = await import("../render/render.js");
  const pub = resolve("public", "story", date);
  mkdirSync(pub, { recursive: true });
  const props = {
    hook,
    ctaNote: "Pro: 7-day free trial",
    clips: await Promise.all(
      clips.map(async (c, i) => {
        const name = `clip-${i + 1}${extname(c.file).toLowerCase()}`;
        copyFileSync(c.file, join(pub, name));
        const meta = await getVideoMetadata(c.file);
        if (meta.width > meta.height) log.warn(`clip ${i + 1} is landscape (${meta.width}x${meta.height}); it will be cropped to vertical`);
        return { src: `story/${date}/${name}`, frames: Math.max(30, Math.floor((meta.durationInSeconds ?? 8) * 30)), lines: c.lines };
      }),
    ),
  };
  const seconds = await renderStoryVideo(props, outMp4, outCover);
  return { seconds };
}
