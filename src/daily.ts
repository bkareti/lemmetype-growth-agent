import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { LANG_NAMES } from "./brand.js";
import { validateCopy, wordCount } from "./copy/validate.js";
import type { CopyProvider } from "./copy/providers.js";
import type { DailyCopy } from "./copy/schema.js";
import { loadFacts } from "./facts.js";
import { HistoryStore } from "./history.js";
import { openDb, type DB } from "./db/db.js";
import { DecisionError, hasDecisions, importPackage } from "./approval/store.js";
import { pickIdea } from "./ideas.js";
import { buildLinks, linkConfigFromEnv, postId } from "./links.js";
import { log } from "./log.js";
import { PILLAR_LABEL } from "./pillars.js";
import { loadTracks, pickTrack, stageTrack, type Track } from "./music/music.js";
import { renderPromoReel, renderStillJpg } from "./render/render.js";
import { REEL_COVER_FRAME } from "./remotion/PromoReel.js";
import { screenFor } from "./screens.js";
import { makeVoiceover, sayable, voiceLang } from "./voice.js";

export interface DailyRunOptions {
  date: string;
  provider: CopyProvider;
  outboxDir?: string;
  /** SQLite database; defaults to data/agent.db. */
  db?: DB;
  render?: boolean;
  maxAttempts?: number;
}


/** Generates one day's package into outbox/<date>/. Never publishes anything. */
export async function runDaily(opts: DailyRunOptions) {
  const { date, provider } = opts;
  const outbox = resolve(opts.outboxDir ?? "outbox");
  const db = opts.db ?? openDb();
  if (hasDecisions(db, date)) throw new DecisionError(`${date} was already reviewed; not regenerating it`);
  const history = new HistoryStore(db);
  history.importJson(resolve("data/history.json"));
  const facts = loadFacts();
  const idea = pickIdea(date, history.all());
  log.info("idea picked", { date, idea: idea.id, pillar: idea.pillar, lang: idea.lang ?? null, provider: provider.name });

  // Generate copy, feeding validation errors back to the writer (live provider only).
  let copy: DailyCopy | null = null;
  let feedback: string[] = [];
  const attempts = provider.name === "fixture" ? 1 : (opts.maxAttempts ?? 3);
  for (let i = 1; i <= attempts; i++) {
    const draft = await provider.generate({ idea, date, facts, feedback });
    draft.hashtags = draft.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)); // harmless tidy-up
    const v = validateCopy(draft, facts, idea.lang);
    if (v.ok) {
      copy = draft;
      break;
    }
    log.warn("copy failed validation", { attempt: i, errors: v.errors });
    feedback = v.errors;
  }
  if (!copy) throw new Error(`Copy for ${date} failed validation: ${feedback.join("; ")}`);

  const id = postId(date, idea.pillar);
  const dir = join(outbox, date);
  mkdirSync(dir, { recursive: true });
  const ig = buildLinks(linkConfigFromEnv(), date, idea.pillar, "instagram");
  const yt = buildLinks(linkConfigFromEnv(), date, idea.pillar, "youtube");

  // Music: a licensed track from assets/music, never the same as the previous reel.
  const lastTrack = history.all().filter((h) => h.date < date).at(-1)?.track ?? null;
  const track: Track | null = pickTrack(date, loadTracks(), lastTrack);
  const attribution = track?.attribution ? `\n\n${track.attribution}` : "";

  // Render: a cover poster (+ optional carousel slides) and the animated reel.
  // Layouts alternate by day so the feed doesn't repeat itself.
  const dayNo = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  const layout = dayNo % 2 === 0 ? "phone" : "beforeAfter";
  const posterFiles: string[] = [];
  const reelFile = "reel.mp4";
  const reelCover = "reel-cover.jpg";
  const screen = screenFor(idea);
  const demoSec = screen?.seconds ?? Math.min(11, Math.max(7, 4 + copy.demo.spoken.split(/\s+/).length * 0.3));
  let reelSeconds = Math.round(2.6 + demoSec + 3.4 + 3.6);
  if (opts.render !== false) {
    // The mascot's voice (made on this Mac, free). Written into public/ before the first render,
    // because the renderer copies public/ once. With a screen recording, the recording is the demo.
    const voice = {
      shout: makeVoiceover(copy.reel.shout, "en", `${date}-shout`),
      demo: screen ? null : makeVoiceover(sayable(copy.demo.spoken), voiceLang(copy.demo.spoken), `${date}-demo`),
    };
    const count = 1 + copy.poster.slides.length;
    await renderStillJpg(
      "PromoPoster",
      {
        layout,
        badge: copy.cover.badge,
        headline: copy.cover.headline,
        accent: copy.cover.accent,
        sub: copy.cover.sub,
        spoken: copy.demo.spoken,
        written: copy.demo.written,
        features: copy.cover.features,
        nativeLine: copy.nativeLine,
        topNote: copy.cover.topNote,
      },
      join(dir, "poster-1.jpg"),
    );
    posterFiles.push("poster-1.jpg");
    for (let i = 0; i < copy.poster.slides.length; i++) {
      const file = `poster-${i + 2}.jpg`;
      await renderStillJpg("PromoSlide", { ...copy.poster.slides[i], index: i + 2, count }, join(dir, file));
      posterFiles.push(file);
    }
    const reelProps = {
        hook: copy.reel.hook,
        shout: copy.reel.shout,
        nativeLine: copy.nativeLine,
        badge: copy.cover.badge,
        headline: copy.reel.headline,
        // With a recording, the captions are what the app really wrote in that recording.
        spoken: screen?.spoken ?? copy.demo.spoken,
        written: screen?.written ?? copy.demo.written,
        features: copy.cover.features,
        ctaTitle: copy.reel.ctaTitle,
        ctaNote: "Pro: 7-day free trial",
        // No licensed track: the reel uses LemmeType's own generated beat (public/audio/bed.wav).
        music: track ? stageTrack(track) : undefined,
        recording: screen?.recording ?? null,
        recordingStartSec: screen?.startSec ?? 0,
        demoSec,
        voice,
    };
    reelSeconds = await renderPromoReel(reelProps, join(dir, reelFile));
    // The reel's cover (Instagram's cover_url): the hook with the mascot shouting, never a blank frame.
    await renderStillJpg("PromoReel", reelProps, join(dir, reelCover), REEL_COVER_FRAME);
  }

  // Text outputs.
  // Skip the CTA line when the caption already ends with a call to action (avoids "Link in bio." twice).
  const endsWithCta = /link in bio\.?\s*$/i.test(copy.caption.text.trim());
  const caption = `${copy.caption.text.trim()}${endsWithCta ? "" : `\n\n${copy.cta}`}\n\n${copy.hashtags.join(" ")}${attribution}`;
  // The caption already opens with the native line. "Link in bio" means nothing on YouTube; the link is right here.
  const ytBody = copy.caption.text.trim().replace(/\s*link in bio\.?\s*$/i, "").trim();
  const ytDescription = `${ytBody}\n\nGet LemmeType on the App Store: ${yt.tracked}\n\n${copy.hashtags.join(" ")}${attribution}`;
  writeFileSync(join(dir, "caption.txt"), caption + "\n");
  writeFileSync(join(dir, "youtube.txt"), `${copy.reel.youtubeTitle}\n\n${ytDescription}\n`);
  writeFileSync(
    join(dir, "article.md"),
    `---\ntitle: ${JSON.stringify(copy.article.title)}\nslug: ${copy.article.slug}\ndate: ${date}\nutm_link: ${"https://www.lemmetype.com/?" + new URLSearchParams({ ...ig.utm, utm_source: "blog" })}\n---\n\n${copy.article.markdown}\n`,
  );

  const pkg = {
    date,
    postId: id,
    status: "awaiting_approval",
    expiresAt: `${date}T23:59:59+05:30`,
    idea: { id: idea.id, pillar: idea.pillar, pillarLabel: PILLAR_LABEL[idea.pillar], brief: idea.brief, language: idea.lang ? LANG_NAMES[idea.lang] : null },
    generatedBy: provider.name,
    items: {
      poster: { files: posterFiles, kind: posterFiles.length > 1 ? "carousel" : "image", size: "1080x1350", layout },
      reel: {
        file: opts.render === false ? null : reelFile,
        cover: opts.render === false ? null : reelCover,
        size: "1080x1920",
        seconds: Math.round(reelSeconds),
        recording: screen?.recording ?? null,
        music: track ? { title: track.title, artist: track.artist, source: track.source, license: track.license, url: track.url ?? null } : null,
      },
      caption: { file: "caption.txt" },
      youtube: { file: "youtube.txt", title: copy.reel.youtubeTitle },
      article: { file: "article.md", words: wordCount(copy.article.markdown) },
    },
    links: { instagram: ig, youtube: yt },
    labels: { instagramIsAiGenerated: false, youtubeContainsSyntheticMedia: false },
    claims: copy.claims.map((c) => ({ ...c, facts: c.factIds.map((f) => facts.get(f)!.text) })),
    copy,
  };
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  history.add({ date, ideaId: idea.id, pillar: idea.pillar, track: track?.file ?? null });
  importPackage(db, dir); // three items, all pending approval
  log.info("package written", { dir, postId: id, posters: posterFiles.length, reel: pkg.items.reel.file });
  return pkg;
}
