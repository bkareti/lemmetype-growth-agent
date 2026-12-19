import type { PromoPosterProps } from "../PromoPoster";

/** Hand-written sample posters for review. Every statement maps to knowledge/product_facts.md. */
export const SAMPLE_POSTERS: Record<string, PromoPosterProps> = {
  // F03 fillers, F04 corrections, F07 no account, F08 no ads / no tracking
  clean: {
    layout: "phone",
    badge: "Clean mode",
    headline: "Say it messy. Send it clean.",
    accent: "Send it clean.",
    sub: "Clean mode drops the ums and uhs, and keeps the correction you made mid-sentence.",
    spoken: "[Um,] [so] can we meet at [5,] [no] [wait,] 6? [You] [know,] before the call",
    written: "Can we meet at 6, before the call?",
    features: [
      { icon: "eraser", title: "Drops the fillers", text: "um, uh, you know: gone" },
      { icon: "undo", title: "Keeps your correction", text: "“5, no wait, 6” becomes 6" },
      { icon: "lock", title: "No account needed", text: "No ads. No tracking." },
    ],
    topNote: "No account · No ads · No tracking",
  },
  // F05 Indian languages to English, F06 tone, F02 Action Button
  telugu: {
    layout: "beforeAfter",
    badge: "Cloud mode",
    nativeLine: "మీ భాషలో మాట్లాడండి.",
    headline: "Speak Telugu. Send English.",
    accent: "Send English.",
    sub: "Cloud mode turns Kannada, Telugu, Hindi, Tamil or Malayalam, even mixed with English, into written English.",
    spoken: "రేపు meeting ని 3 కి move చేద్దామా?",
    written: "Shall we move tomorrow's meeting to 3?",
    features: [
      { icon: "translate", title: "5 Indian languages", text: "Kannada, Telugu, Hindi, Tamil, Malayalam" },
      { icon: "tone", title: "Casual or Professional", text: "Pick the tone; it's rewritten on your iPhone" },
      { icon: "bolt", title: "Action Button", text: "Start dictating from anywhere" },
    ],
  },
};

import type { PromoReelProps } from "../PromoReel";

/** Sample animated reel. F03 fillers, F04 corrections, F06 tone, F07/F08, F09 trial, F11 Android in testing. */
export const SAMPLE_REEL: PromoReelProps & { screen: string } = {
  // Uses public/screens/clean-mode.mp4 when it exists (see docs/screen-recordings.md).
  screen: "clean-mode",
  hook: ["Still typing", "long messages?"],
  shout: "Just say it!",
  badge: "Clean mode",
  headline: ["Say it messy.", "Send it clean."],
  spoken: "[Um,] [so] hi team, the deck is [uh] ready. Let's review at [5,] [no] [wait,] 6",
  written: "Hi team, the deck is ready. Let's review at 6.",
  features: [
    { icon: "eraser", title: "Drops the fillers", text: "um, uh, you know: gone" },
    { icon: "tone", title: "Casual or Professional", text: "Rewritten on your iPhone" },
    { icon: "lock", title: "No account, no ads", text: "And no tracking" },
  ],
  ctaTitle: "Talk. Don't type.",
  ctaNote: "Pro: 7-day free trial",
};

/** Telugu Cloud-mode reel. F05, F06, F02, F09, F11. Uses public/screens/telugu-cloud.mp4 when present. */
export const SAMPLE_REEL_TELUGU: PromoReelProps & { screen: string } = {
  screen: "telugu-cloud",
  hook: ["Think in Telugu.", "Write in English."],
  shout: "Just say it!",
  nativeLine: "మీ భాషలో మాట్లాడండి.",
  badge: "Cloud mode",
  headline: ["Speak Telugu.", "Send English."],
  spoken: "రేపు meeting ని 3 కి move చేద్దామా?",
  written: "Shall we move tomorrow's meeting to 3?",
  features: [
    { icon: "translate", title: "5 Indian languages", text: "Kannada, Telugu, Hindi, Tamil, Malayalam" },
    { icon: "tone", title: "Casual or Professional", text: "Rewritten on your iPhone" },
    { icon: "bolt", title: "Action Button", text: "Start dictating from anywhere" },
  ],
  ctaTitle: "Talk. Don't type.",
  ctaNote: "Pro: 7-day free trial",
};

export const SAMPLE_REELS = { clean: SAMPLE_REEL, telugu: SAMPLE_REEL_TELUGU };
