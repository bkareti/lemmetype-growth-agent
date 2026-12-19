import type { Fact } from "../facts.js";
import { MAX_WORDS_PER_SCENE } from "./prompt.js";
import type { Story } from "./schema.js";

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

const BANNED: Array<[RegExp, string]> = [
  [/\b\d[\d,.]*\s*(k|m|lakh|crore)?\+?\s*(users|downloads|installs|people|customers|reviews)\b/i, "user or download count"],
  [/\b(rated|ratings?|[1-5](\.\d)?\s*stars?|★|award|#1|number one|top[- ]rated|best app)\b/i, "rating, award or ranking"],
  [/\d+(\.\d+)?\s*%/, "percentage"],
  [/(₹|\$|rs\.?\s?\d|inr\s?\d)/i, "price"],
  [/\b(saved me|saves me|changed my life|hours? (a|every|per) (day|week)|minutes? (a|every|per) (day|week)|\d+\s*(x|times) faster)\b/i, "result or time-saved claim"],
  [/\b(wispr|otter|dragon|gboard|superwhisper|google voice typing|grammarly)\b/i, "competitor mention"],
  [/\b(available|download|out now|live)\b[^.]{0,40}\b(android|google play|play store)\b/i, "Android availability"],
  [/\b(bengali|bangla|marathi|gujarati|punjabi|urdu|odia|assamese)\b/i, "language not in product facts"],
];

/** Checks a story against the facts and the continuity rules. */
export function validateStory(story: Story, facts: Map<string, Fact>): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const claimIds = new Set<string>();
  for (const c of story.claims) {
    claimIds.add(c.id);
    if (!c.factIds.length) errors.push(`claim ${c.id} cites no fact`);
    for (const f of c.factIds) if (!facts.has(f)) errors.push(`claim ${c.id} cites unknown fact ${f}`);
  }
  const refs: Array<[string, string[]]> = [...story.scenes.map((s, i) => [`scene ${i + 1}`, s.claimIds] as [string, string[]]), ["caption", story.caption.claimIds]];
  for (const [where, ids] of refs) for (const id of ids) if (!claimIds.has(id)) errors.push(`${where} cites undeclared claim ${id}`);

  const ids = new Set(story.characters.map((c) => c.id));
  if (story.characters.length < 1 || story.characters.length > 2) errors.push("needs 1 or 2 characters");
  for (const c of story.characters) if (words(c.look) < 15) errors.push(`character ${c.id} needs a more exact look (15+ words) so it stays the same in every clip`);
  if (words(story.setting) < 12) errors.push("setting needs more detail (12+ words) so every clip matches");
  if (story.scenes.length < 3 || story.scenes.length > 5) errors.push(`needs 3-5 scenes, got ${story.scenes.length}`);
  story.scenes.forEach((s, i) => {
    const n = s.lines.reduce((k, l) => k + words(l.line), 0);
    if (n > MAX_WORDS_PER_SCENE) errors.push(`scene ${i + 1} has ${n} spoken words; max ${MAX_WORDS_PER_SCENE} so it fits in 8 seconds`);
    if (s.lines.length > 2) errors.push(`scene ${i + 1} has more than 2 lines`);
    for (const l of s.lines) {
      if (!ids.has(l.who)) errors.push(`scene ${i + 1}: unknown speaker ${l.who}`);
      if (/(\.\.\.|…|—|-)\s*$/.test(l.line.trim()) || !/[.!?।]["'”]?$/.test(l.line.trim())) errors.push(`scene ${i + 1}: line must be a finished sentence: "${l.line}"`);
    }
  });
  if (words(story.hook) > 7) errors.push("hook over 7 words");
  if (!/AI-generated/i.test(story.caption.text)) errors.push('caption must say "Characters are AI-generated."');
  if (story.caption.text.length > 2200) errors.push("caption over 2,200 characters");
  if (story.youtubeTitle.length > 100) errors.push("YouTube title over 100 characters");
  if (story.hashtags.length < 5 || story.hashtags.length > 10) errors.push(`need 5-10 hashtags, got ${story.hashtags.length}`);

  const text = [story.hook, story.caption.text, story.youtubeTitle, ...story.claims.map((c) => c.text), ...story.scenes.flatMap((s) => [...s.lines.map((l) => l.line), s.phoneScreen ?? ""])];
  for (const t of text)
    for (const [re, why] of BANNED) {
      const m = re.exec(t);
      if (m) errors.push(`banned (${why}): "${m[0]}" in "${t.slice(0, 80)}"`);
    }
  return { ok: errors.length === 0, errors };
}
