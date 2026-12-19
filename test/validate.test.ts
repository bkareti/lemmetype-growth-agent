import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DailyCopy } from "../src/copy/schema";
import { validateCopy } from "../src/copy/validate";
import { loadFacts } from "../src/facts";

const facts = loadFacts();
const fixtures = readdirSync("fixtures/llm").filter((f) => f.endsWith(".json"));
const load = (f: string) => DailyCopy.parse(JSON.parse(readFileSync(`fixtures/llm/${f}`, "utf8")));
const clone = <T>(x: T): T => structuredClone(x);
const base = () => load("2026-12-05.json");

describe("copy validator", () => {
  it.each(fixtures)("fixture %s passes and every claim traces to product_facts.md", (f) => {
    const copy = load(f);
    const lang = copy.nativeLine ? "te" : undefined;
    const v = validateCopy(copy, facts, lang);
    expect(v.errors).toEqual([]);
    for (const c of copy.claims) {
      expect(c.factIds.length).toBeGreaterThan(0);
      for (const id of c.factIds) expect(facts.has(id)).toBe(true);
    }
  });

  const bad: Array<[string, (c: DailyCopy) => void, RegExp]> = [
    ["unknown fact id", (c) => (c.claims[0].factIds = ["F99"]), /unknown fact F99/],
    ["claim with no fact", (c) => (c.claims[0].factIds = []), /cites no fact/],
    ["undeclared claim reference", (c) => (c.caption.claimIds = ["C42"]), /undeclared claim C42/],
    ["user count", (c) => (c.caption.text += " Loved by 10,000+ users."), /user or download count/],
    ["rating", (c) => (c.poster.slides.push({ headline: "x", body: "Rated 4.9 stars on the App Store", claimIds: [] })), /rating/],
    ["award", (c) => (c.cta = "The award-winning dictation app"), /rating, award/],
    ["percentage", (c) => (c.article.markdown += " It is 99% accurate."), /percentage/],
    ["price", (c) => (c.cta = "Only ₹199 a month"), /price/],
    ["competitor", (c) => (c.caption.text += " Better than Wispr."), /competitor/],
    ["unsupported language", (c) => (c.caption.text += " Now in Marathi too."), /language not in product facts/],
    ["Android availability", (c) => (c.cta = "Download now on Android and Google Play"), /Android/],
    ["rating on the cover", (c) => (c.cover.sub = "Rated 4.9 stars on the App Store"), /rating/],
    ["count in a feature card", (c) => (c.cover.features[0].text = "Used by 5,000 professionals"), /user or download count/],
    ["undeclared claim on a feature", (c) => (c.cover.features[1].claimIds = ["C9"]), /cover feature 2 cites undeclared claim C9/],
    ["percentage in the reel hook", (c) => (c.reel.hook[0] = "50% faster"), /percentage/],
    ["accent not in headline", (c) => (c.cover.accent = "Something else"), /accent must be copied/],
    ["two features", (c) => c.cover.features.pop(), /exactly 3 features/],
    ["one-line hook", (c) => (c.reel.hook = ["Stop typing"]), /exactly 2 lines/],
    ["no demo text", (c) => (c.demo.written = ""), /demo needs spoken and written/],
    ["brackets in written", (c) => (c.demo.written = "[um] hi"), /must not contain/],
    ["article too short", (c) => (c.article.markdown = "Too short."), /300-500 words/],
    ["bad hashtag", (c) => (c.hashtags[0] = "#voice typing"), /bad hashtag/],
  ];
  it.each(bad)("rejects %s", (_name, mutate, re) => {
    const c = clone(base());
    mutate(c);
    const v = validateCopy(c, facts);
    expect(v.ok).toBe(false);
    expect(v.errors.join("\n")).toMatch(re);
  });

  it("requires a native-script opening line for language ideas", () => {
    const c = clone(load("2026-12-07.json"));
    expect(validateCopy(c, facts, "te").ok).toBe(true);
    expect(validateCopy(c, facts, "kn").errors.join()).toMatch(/not in kn script/);
    c.nativeLine = null;
    expect(validateCopy(c, facts, "te").errors.join()).toMatch(/needs a nativeLine/);
  });
});
