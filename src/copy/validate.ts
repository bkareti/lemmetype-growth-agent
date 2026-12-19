import { LANG_SCRIPT, type Lang } from "../brand.js";
import type { Fact } from "../facts.js";
import type { DailyCopy } from "./schema.js";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

/** Statements the copy must never make, whatever a claim says. */
const BANNED: Array<[RegExp, string]> = [
  [/\b\d[\d,.]*\s*(k|m|lakh|crore)?\+?\s*(users|downloads|installs|people|customers|reviews|professionals)\b/i, "user or download count"],
  [/\b(rated|ratings?|[1-5](\.\d)?\s*stars?|★|award|award-winning|#1|number one|top[- ]rated|best app|testimonial)\b/i, "rating, award or ranking"],
  [/\d+(\.\d+)?\s*%/, "percentage"],
  [/(₹|\$|rs\.?\s?\d|inr\s?\d)/i, "price"],
  [/\b(wispr|otter|dragon|gboard|superwhisper|google voice typing|grammarly)\b/i, "competitor mention"],
  [/\b(bengali|bangla|marathi|gujarati|punjabi|urdu|odia|oriya|assamese)\b/i, "language not in product facts"],
  [/\b(available|download(?:able)?|out now|live)\b[^.]{0,40}\b(android|google play|play store)\b/i, "Android availability (not live yet)"],
  [/\bapple watch|\bmac\b|\bmacos\b|\bwindows\b/i, "platform not in product facts"],
];

function allText(copy: DailyCopy): string[] {
  return [
    copy.nativeLine ?? "",
    ...copy.claims.map((c) => c.text),
    copy.demo.spoken.replace(/[[\]]/g, ""),
    copy.demo.written,
    copy.cover.badge,
    copy.cover.headline,
    copy.cover.sub,
    copy.cover.topNote ?? "",
    ...copy.cover.features.flatMap((f) => [f.title, f.text]),
    ...copy.poster.slides.flatMap((s) => [s.headline, s.body]),
    ...copy.reel.hook,
    copy.reel.shout,
    ...copy.reel.headline,
    copy.reel.ctaTitle,
    copy.reel.youtubeTitle,
    copy.caption.text,
    copy.cta,
    copy.article.title,
    copy.article.markdown,
  ];
}

export function wordCount(md: string): number {
  return md.replace(/[#>*_`\-]/g, " ").split(/\s+/).filter(Boolean).length;
}

export function validateCopy(copy: DailyCopy, facts: Map<string, Fact>, lang?: Lang): ValidationResult {
  const errors: string[] = [];
  const claimIds = new Set<string>();

  // 1. Every claim rests on real facts.
  for (const c of copy.claims) {
    if (claimIds.has(c.id)) errors.push(`duplicate claim id ${c.id}`);
    claimIds.add(c.id);
    if (c.factIds.length === 0) errors.push(`claim ${c.id} cites no fact: "${c.text}"`);
    for (const f of c.factIds) if (!facts.has(f)) errors.push(`claim ${c.id} cites unknown fact ${f}: "${c.text}"`);
  }

  // 2. Every reference points at a declared claim.
  const refs: Array<[string, string[]]> = [
    ...copy.poster.slides.map((s, i) => [`poster slide ${i + 1}`, s.claimIds] as [string, string[]]),
    ["demo", copy.demo.claimIds],
    ["cover", copy.cover.claimIds],
    ...copy.cover.features.map((f, i) => [`cover feature ${i + 1}`, f.claimIds] as [string, string[]]),
    ["reel", copy.reel.claimIds],
    ["caption", copy.caption.claimIds],
    ["article", copy.article.claimIds],
  ];
  for (const [where, ids] of refs) for (const id of ids) if (!claimIds.has(id)) errors.push(`${where} cites undeclared claim ${id}`);

  // 3. Hard bans across all text.
  for (const text of allText(copy)) {
    for (const [re, why] of BANNED) {
      const m = re.exec(text);
      if (m) errors.push(`banned (${why}): "${m[0]}" in "${text.slice(0, 80)}"`);
    }
  }
  if (/\bandroid\b/i.test(allText(copy).join(" ")) && !copy.claims.some((c) => c.factIds.includes("F11")))
    errors.push("mentions Android without citing F11");

  // 4. Shape.
  const slides = copy.poster.slides.length;
  if (slides > 4) errors.push(`poster takes 0-4 extra slides, got ${slides}`);
  if (!copy.demo.spoken.trim() || !copy.demo.written.trim()) errors.push("demo needs spoken and written text");
  if (/[[\]]/.test(copy.demo.written)) errors.push("demo.written must not contain [brackets]");
  if ((copy.demo.spoken.match(/\[/g) ?? []).length !== (copy.demo.spoken.match(/\]/g) ?? []).length) errors.push("demo.spoken has unbalanced [brackets]");
  if (copy.cover.features.length !== 3) errors.push(`cover needs exactly 3 features, got ${copy.cover.features.length}`);
  if (!copy.cover.accent || !copy.cover.headline.includes(copy.cover.accent)) errors.push("cover.accent must be copied exactly from cover.headline");
  if (copy.cover.headline.split(/\s+/).length > 9) errors.push("cover headline over 9 words");
  if (copy.reel.hook.length !== 2) errors.push("reel.hook needs exactly 2 lines");
  if (copy.reel.headline.length !== 2) errors.push("reel.headline needs exactly 2 lines");
  for (const line of [...copy.reel.hook, ...copy.reel.headline]) if (line.split(/\s+/).length > 5) errors.push(`reel line too long: "${line}"`);
  if (copy.reel.youtubeTitle.length > 100) errors.push("YouTube title over 100 characters");
  if (copy.hashtags.length < 5 || copy.hashtags.length > 10) errors.push(`need 5-10 hashtags, got ${copy.hashtags.length}`);
  for (const h of copy.hashtags) if (!/^#[\p{L}\p{N}_]+$/u.test(h)) errors.push(`bad hashtag "${h}"`);
  const words = wordCount(copy.article.markdown);
  if (words < 300 || words > 500) errors.push(`article must be 300-500 words, got ${words}`);
  if (copy.caption.text.length > 2200) errors.push("caption over Instagram's 2,200 characters");

  // 5. Native-language line.
  if (lang) {
    if (!copy.nativeLine) errors.push(`language ${lang} needs a nativeLine`);
    else if (!LANG_SCRIPT[lang].test(copy.nativeLine)) errors.push(`nativeLine is not in ${lang} script`);
    else if (!copy.caption.text.startsWith(copy.nativeLine)) errors.push("caption must open with the nativeLine");
  } else if (copy.nativeLine) errors.push("nativeLine set for an idea with no language");

  return { ok: errors.length === 0, errors };
}
