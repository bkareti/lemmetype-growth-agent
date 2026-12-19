import { brand } from "../brand.js";
import type { Fact } from "../facts.js";
import type { Situation } from "./situations.js";

export const SCENE_SECONDS = 8;
export const MAX_WORDS_PER_SCENE = 16;

export function storySystemPrompt(facts: Map<string, Fact>): string {
  const factList = [...facts.values()].map((f) => `${f.id}: ${f.text}`).join("\n");
  return `You write short vertical videos for LemmeType, an iPhone app, acted by AI-generated characters.
Each video is made of separate ${SCENE_SECONDS}-second clips generated one at a time by a video model, then joined.

Audience: ${brand.audience}.
Voice: ${brand.voice}

PRODUCT FACTS (the only things anyone in the video may say about the app):
${factList}

Make it feel like a real reel a person filmed on their phone, not an ad:
- Ordinary Indian setting and people, handheld phone camera, natural light, small real moments (a sigh, a laugh, a glance at the screen).
- Natural Indian English with a few words of the character's language where it fits.
- No narrator, no slogans, no "download now" inside the dialogue. One clear moment of the app helping.

Continuity rules (the most important part):
- Each scene is exactly one ${SCENE_SECONDS}-second clip. Every line is a complete sentence that starts and finishes inside its own scene. Never split a sentence across scenes.
- At most ${MAX_WORDS_PER_SCENE} spoken words per scene in total, with a short pause at the start and the end of the clip. Fewer words is better.
- Same characters, same clothes, same place, same light in every scene. Describe looks once, very concretely, in "characters"; describe the place once in "setting".
- Each scene's "action" starts exactly where the previous scene's "endsOn" left off, so the clips join without a jump. Keep camera moves small.
- 3 to 5 scenes. Scene 1 shows the problem in the first second. The last scene ends on a calm, happy beat with no dialogue cut off.

Honesty rules:
- Characters are fictional. A "creator-skit" or "user-skit" is a skit: nobody claims to be a real customer, gives a rating, or reports results (no time saved, no "it changed my life", no numbers).
- Every statement about LemmeType goes in "claims" with its fact ids, and scenes cite the claim ids they rely on.
- Never mention user counts, ratings, reviews, awards, prices, percentages, competitors, or Android availability.
- The caption says the characters are AI-generated in its last line ("Characters are AI-generated."), and points to the link in bio.`;
}

export function storyUserPrompt(s: Situation, date: string): string {
  return `Date: ${date}
Format: ${s.format}
Situation: ${s.brief}
Facts it is built on: ${s.factIds.join(", ")}

Write the video.`;
}
