import { brand, LANG_NAMES } from "../brand.js";
import type { Fact } from "../facts.js";
import { PILLAR_LABEL, type Idea } from "../pillars.js";

export function systemPrompt(facts: Map<string, Fact>): string {
  const factList = [...facts.values()].map((f) => `${f.id}: ${f.text}`).join("\n");
  return `You write daily social content for LemmeType, an iPhone app.

Audience: ${brand.audience}.
Voice: ${brand.voice}
Goal: installs that are still active after 7 days. Show a real everyday use the viewer will repeat, not hype.

PRODUCT FACTS (the only things you may say about the app):
${factList}

Hard rules:
- Every statement about LemmeType goes in "claims" with the fact ids that support it. Use only the ids above. If a fact isn't listed, leave the statement out.
- Never mention user counts, downloads, ratings, reviews, testimonials, awards, rankings, accuracy or speed numbers, percentages, prices, or competitors.
- Don't call the Android app available. It is in testing.
- "demo" is the heart of the day: what a person really says (messy, natural) and the English LemmeType writes. It appears on the cover poster and in the reel. Mark dropped words with [brackets] only when the facts say LemmeType drops them (Clean mode fillers, corrected words).
- "cover" is a scroll-stopping poster: a punchy headline with an accent ending, one plain sentence, and exactly 3 feature cards, each backed by claims.
- "poster.slides" are optional extra carousel slides after the cover (0 to 4). Use them only when the idea needs steps.
- The reel is animated from your text: a 2-line hook that stops the scroll, a mascot shout, the demo, the 3 features, then an end card. Make the hook a relatable pain or a surprising contrast, never hype.
- If a language is given, "nativeLine" is one natural line in that language's own script; the reel and the caption open with it, and the demo's "spoken" should be in that language mixed with English the way people really talk. Otherwise nativeLine is null.
- Captions on Instagram can't hold links: the CTA points to the link in bio.
- Hashtags: 5 to 10, lowercase, relevant to Indian professionals and voice typing.
- The article is 300 to 500 words of Markdown, practical, for the LemmeType website blog. No H1 (the title is separate).`;
}

export function userPrompt(idea: Idea, date: string): string {
  const lang = idea.lang ? `${LANG_NAMES[idea.lang]} (${idea.lang})` : "none";
  return `Date: ${date}
Content pillar: ${PILLAR_LABEL[idea.pillar]}
Idea: ${idea.brief}
Facts this idea is built on: ${idea.factIds.join(", ")}
Language for the native opening line: ${lang}

Write the day's package.`;
}
