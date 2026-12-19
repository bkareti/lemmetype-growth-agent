import { z } from "zod";

/**
 * What the copywriter (Claude) must return for one day. Every product statement is
 * declared once in `claims` with the fact ids it rests on; everything else refers to
 * claims by id. The validator enforces that the ids are real.
 */
export const Claim = z.object({
  id: z.string().describe("C1, C2, ..."),
  text: z.string().describe("The product statement in plain words"),
  factIds: z.array(z.string()).describe("Fact ids from product_facts.md that support it, e.g. F03"),
});

export const PosterSlide = z.object({
  headline: z.string().describe("Max ~8 words"),
  body: z.string().describe("Max ~25 words"),
  claimIds: z.array(z.string()),
});

export const FEATURE_ICONS = ["sparkles", "eraser", "undo", "translate", "tone", "lock", "noads", "bolt", "mic", "trial"] as const;

export const FeatureCard = z.object({
  icon: z.enum(FEATURE_ICONS).describe("eraser=fillers, undo=corrections, translate=languages, tone=Casual/Professional, lock/noads=privacy, bolt=Action Button, trial=free trial"),
  title: z.string().describe("2-4 words"),
  text: z.string().describe("Max 8 words"),
  claimIds: z.array(z.string()),
});

/** The cover poster (slide 1): headline, before/after demo, three feature cards. */
export const Cover = z.object({
  badge: z.string().describe("2-3 words naming the feature or theme, e.g. Clean mode"),
  headline: z.string().describe("Scroll-stopping, max 7 words, e.g. 'Say it messy. Send it clean.'"),
  accent: z.string().describe("The last 1-3 words of the headline, copied exactly; drawn in the accent colour"),
  sub: z.string().describe("Max 22 words, plain explanation"),
  features: z.array(FeatureCard).describe("Exactly 3"),
  topNote: z.string().nullable().describe("Optional short trust line, max 6 words, e.g. 'No account · No ads'"),
  claimIds: z.array(z.string()),
});

/** The animated reel: hook, a demo of what you say vs what LemmeType writes, features, end card. */
export const Reel = z.object({
  hook: z.array(z.string()).describe("Exactly 2 short lines (max 4 words each) that stop the scroll, e.g. ['Still typing', 'long messages?']"),
  shout: z.string().describe("What the cartoon mascot shouts after the hook, max 4 words, e.g. 'Just say it!'"),
  headline: z.array(z.string()).describe("Exactly 2 lines over the demo, max 4 words each"),
  ctaTitle: z.string().describe("End card line, max 5 words"),
  youtubeTitle: z.string().describe("Max 90 characters, ends with #Shorts"),
  claimIds: z.array(z.string()),
});

/** The before/after example shared by the cover poster and the reel. */
export const Demo = z.object({
  spoken: z
    .string()
    .describe("What the person says, as they'd really say it. Wrap each word LemmeType drops in [brackets] (fillers it removes, words replaced by a correction), e.g. '[um] can we meet at [5,] [no] [wait,] 6?'. No brackets when nothing is dropped."),
  written: z.string().describe("The English LemmeType writes from it, consistent with the facts"),
  claimIds: z.array(z.string()),
});

export const DailyCopy = z.object({
  nativeLine: z
    .string()
    .nullable()
    .describe("One line in the idea's Indian language (native script), opening the reel and caption. null if no language."),
  claims: z.array(Claim),
  demo: Demo,
  cover: Cover,
  poster: z.object({ slides: z.array(PosterSlide).describe("0-4 extra carousel slides after the cover; 0 = single image") }),
  reel: Reel,
  caption: z.object({ text: z.string().describe("Instagram caption without hashtags"), claimIds: z.array(z.string()) }),
  hashtags: z.array(z.string()).describe("5-10 hashtags, each starting with # (e.g. #LemmeType)"),
  cta: z.string().describe("One short call to action"),
  article: z.object({
    title: z.string(),
    slug: z.string(),
    markdown: z.string().describe("300-500 words, no H1"),
    claimIds: z.array(z.string()),
  }),
});
export type DailyCopy = z.infer<typeof DailyCopy>;
