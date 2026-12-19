import { z } from "zod";
import { Claim } from "../copy/schema.js";

export const STORY_FORMATS = ["junior-senior", "student", "day-in-life", "creator-skit", "user-skit"] as const;
export type StoryFormat = (typeof STORY_FORMATS)[number];

export const Character = z.object({
  id: z.string().describe("A or B"),
  name: z.string().describe("Indian first name"),
  role: z.string().describe("e.g. 'junior software engineer, 23'"),
  look: z
    .string()
    .describe(
      "Exact, fixed look repeated in every clip: age, build, skin tone, hair, face details, exact clothes with colours, accessories. 30-60 words. Never changes between scenes.",
    ),
  voice: z.string().describe("How they sound: e.g. 'soft-spoken, light Telugu accent, Indian English'"),
});

export const Line = z.object({
  who: z.string().describe("Character id"),
  line: z.string().describe("What they say, natural Indian English (a few words of Hindi/Telugu/Kannada are fine). A full sentence that finishes inside this clip."),
});

export const Scene = z.object({
  shot: z.string().describe("Camera: framing and movement, e.g. 'handheld medium shot over A's shoulder, slight sway'"),
  action: z.string().describe("What happens in these 8 seconds, in present tense, continuing exactly from where the previous scene ended"),
  lines: z.array(Line).describe("0-2 lines, at most 16 words in total, so they fit in 8 seconds with a breath at each end"),
  phoneScreen: z.string().nullable().describe("If a phone screen is visible: what it shows, in a few words. Otherwise null."),
  endsOn: z.string().describe("The exact final pose/moment of this clip; the next scene starts from it"),
  claimIds: z.array(z.string()),
});

export const Story = z.object({
  format: z.enum(STORY_FORMATS),
  title: z.string().describe("Internal title, max 8 words"),
  hook: z.string().describe("On-screen text for the first 2 seconds, max 7 words, a relatable pain, not hype"),
  characters: z.array(Character).describe("1 or 2 characters"),
  setting: z
    .string()
    .describe("One fixed place for the whole video: location, time of day, light, key props, background. 25-50 words. Real, ordinary Indian setting."),
  claims: z.array(Claim),
  scenes: z.array(Scene).describe("3 to 5 scenes of 8 seconds each"),
  caption: z.object({ text: z.string().describe("Instagram caption without hashtags; ends pointing to the link in bio"), claimIds: z.array(z.string()) }),
  hashtags: z.array(z.string()).describe("5-10 hashtags starting with #"),
  youtubeTitle: z.string().describe("Max 90 characters, ends with #Shorts"),
});
export type Story = z.infer<typeof Story>;
