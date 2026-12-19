import type { Lang } from "./brand.js";

export const PILLARS = [
  "feature-demo",
  "problem-solution",
  "tip-how-to",
  "before-after",
  "myth-buster",
  "behind-the-build",
  "seven-day-challenge",
] as const;
export type Pillar = (typeof PILLARS)[number];

export const PILLAR_LABEL: Record<Pillar, string> = {
  "feature-demo": "Feature demo",
  "problem-solution": "Problem → solution",
  "tip-how-to": "Tip / how-to",
  "before-after": "Before / after",
  "myth-buster": "Myth-buster",
  "behind-the-build": "Behind the build",
  "seven-day-challenge": "Try it for 7 days",
};

/** Short code used in post ids and App Store campaign tokens (keep ≤ 6 chars). */
export const PILLAR_CODE: Record<Pillar, string> = {
  "feature-demo": "demo",
  "problem-solution": "prob",
  "tip-how-to": "tip",
  "before-after": "bfaft",
  "myth-buster": "myth",
  "behind-the-build": "build",
  "seven-day-challenge": "7day",
};

export interface Idea {
  id: string;
  pillar: Pillar;
  /** One-line brief for the copywriter. */
  brief: string;
  /** Facts the idea is built on; the copy may cite only these plus F01/F11. */
  factIds: string[];
  /** Language for the native opening line, if this is a language video. */
  lang?: Lang;
}

/**
 * The idea bank. Each idea is a brief, not finished copy. Add ideas here; never add
 * claims that are not in knowledge/product_facts.md.
 */
export const IDEAS: Idea[] = [
  // Feature demo
  { id: "demo-clean-filler", pillar: "feature-demo", brief: "Show Clean mode stripping 'um, uh, you know' from a rambling voice note into a crisp message.", factIds: ["F03"] },
  { id: "demo-correction", pillar: "feature-demo", brief: "Show a mid-sentence correction ('at 5, no wait, 6') landing as the corrected sentence.", factIds: ["F04"] },
  { id: "demo-cloud-kannada", pillar: "feature-demo", brief: "Speak Kannada mixed with English, get a clean English message for the team chat.", factIds: ["F05"], lang: "kn" },
  { id: "demo-tone", pillar: "feature-demo", brief: "Same dictated note, switched between Casual and Professional tone.", factIds: ["F06"] },
  // Problem → solution
  { id: "prob-email-hindi", pillar: "problem-solution", brief: "You think in Hindi but the client email must be in English. Say it your way, send it in English.", factIds: ["F05", "F06"], lang: "hi" },
  { id: "prob-typing-slow", pillar: "problem-solution", brief: "Long update to type on a phone between meetings: press the Action Button and say it instead.", factIds: ["F02", "F03"] },
  { id: "prob-telugu-standup", pillar: "problem-solution", brief: "Standup notes in your head in Telugu-English; turn them into a clean English summary.", factIds: ["F05"], lang: "te" },
  // Tip / how-to
  { id: "tip-action-button", pillar: "tip-how-to", brief: "How to put LemmeType on the Action Button so dictation is one press away.", factIds: ["F02", "F10"] },
  { id: "tip-correct-yourself", pillar: "tip-how-to", brief: "Tip: don't stop to fix a mistake, just say 'no wait' and the correction is applied.", factIds: ["F04"] },
  { id: "tip-pro-tone", pillar: "tip-how-to", brief: "Tip: use Professional tone before messaging your manager.", factIds: ["F06"] },
  // Before / after
  { id: "ba-voice-note", pillar: "before-after", brief: "Before: a messy spoken voice note. After: the clean text LemmeType writes.", factIds: ["F03", "F04"] },
  { id: "ba-hinglish", pillar: "before-after", brief: "Before: Hinglish as you'd say it. After: polished English.", factIds: ["F05"], lang: "hi" },
  // Myth-buster
  { id: "myth-need-perfect-english", pillar: "myth-buster", brief: "Myth: you must speak perfect English for voice typing. Fact: speak Kannada, Telugu, Hindi, Tamil or Malayalam mixed with English.", factIds: ["F05"], lang: "te" },
  { id: "myth-signup", pillar: "myth-buster", brief: "Myth: every app wants your email first. LemmeType needs no account.", factIds: ["F07", "F08"] },
  { id: "myth-filler", pillar: "myth-buster", brief: "Myth: dictation types every 'um'. Clean mode removes filler.", factIds: ["F03"] },
  // Behind the build
  { id: "build-why-indian-languages", pillar: "behind-the-build", brief: "Why we built LemmeType for people who think in an Indian language and write in English at work.", factIds: ["F05"] },
  { id: "build-no-tracking", pillar: "behind-the-build", brief: "Why LemmeType has no ads, no tracking and no account.", factIds: ["F07", "F08"] },
  { id: "build-on-device-tone", pillar: "behind-the-build", brief: "Why the tone rewrite runs on your device.", factIds: ["F06"] },
  // 7-day challenge
  { id: "7day-voice-first", pillar: "seven-day-challenge", brief: "Challenge: for 7 days, write every work message by voice first. Use the free trial.", factIds: ["F09", "F02"] },
  { id: "7day-mother-tongue", pillar: "seven-day-challenge", brief: "Challenge: for 7 days, say your English messages in your mother tongue first.", factIds: ["F09", "F05"], lang: "kn" },
  { id: "7day-no-typing-standups", pillar: "seven-day-challenge", brief: "Challenge: 7 days of standup updates without typing.", factIds: ["F09", "F03"] },
];
