import { SCENE_SECONDS } from "./prompt.js";
import type { Story } from "./schema.js";

/**
 * Turns a story into one self-contained prompt per clip. The character and setting text is
 * identical in every prompt, so the video model draws the same people in the same place.
 */
export function scenePrompts(story: Story): string[] {
  const cast = story.characters.map((c) => `${c.name} (${c.role}): ${c.look} Voice: ${c.voice}.`).join("\n");
  const names = Object.fromEntries(story.characters.map((c) => [c.id, c.name]));
  return story.scenes.map((s, i) => {
    const said = s.lines.length
      ? s.lines.map((l) => `${names[l.who] ?? l.who} says: "${l.line}"`).join("\n")
      : "No dialogue in this clip, only natural ambient sound.";
    return [
      `Vertical 9:16 video, ${SCENE_SECONDS} seconds. Realistic, filmed on an iPhone by a friend: handheld, natural light, slight camera sway, real skin texture, no cinematic grading. Looks like a genuine Instagram reel, not an ad.`,
      ``,
      `Characters (exactly the same look in every clip):`,
      cast,
      ``,
      `Setting (same in every clip): ${story.setting}`,
      ``,
      `Clip ${i + 1} of ${story.scenes.length}.${i > 0 ? ` It continues directly from the previous clip, which ended on: ${story.scenes[i - 1].endsOn}` : ""}`,
      `Camera: ${s.shot}`,
      `Action: ${s.action}`,
      s.phoneScreen ? `The phone screen shows: ${s.phoneScreen}` : ``,
      `Dialogue (lip-synced, natural pace, a short pause before and after):`,
      said,
      `The clip ends on: ${s.endsOn}`,
      ``,
      `No subtitles, no on-screen text, no logos, no background music.`,
    ]
      .filter((l, k, a) => !(l === "" && a[k - 1] === ""))
      .join("\n");
  });
}
