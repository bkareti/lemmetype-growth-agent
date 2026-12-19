import { describe, expect, it } from "vitest";
import { NO_REPEAT_DAYS, pickIdea, type HistoryEntry } from "../src/ideas";
import { IDEAS, PILLARS } from "../src/pillars";
import { loadFacts } from "../src/facts";

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function simulate(days: number, start = "2026-12-05") {
  const h: HistoryEntry[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const idea = pickIdea(date, h);
    h.push({ date, ideaId: idea.id, pillar: idea.pillar });
  }
  return h;
}

describe("idea picker", () => {
  it("never repeats an idea within 14 days over 120 days", () => {
    const h = simulate(120);
    for (let i = 0; i < h.length; i++)
      for (let j = Math.max(0, i - (NO_REPEAT_DAYS - 1)); j < i; j++) expect(h[j].ideaId, `${h[i].date} repeats ${h[j].date}`).not.toBe(h[i].ideaId);
  });
  it("uses every pillar each week and never the same pillar two days running", () => {
    const h = simulate(28);
    for (let w = 0; w < 4; w++) expect(new Set(h.slice(w * 7, w * 7 + 7).map((x) => x.pillar)).size).toBe(PILLARS.length);
    for (let i = 1; i < h.length; i++) expect(h[i].pillar).not.toBe(h[i - 1].pillar);
  });
  it("is deterministic for a date", () => {
    expect(pickIdea("2026-12-09", []).id).toBe(pickIdea("2026-12-09", []).id);
  });
  it("leans toward heavier-weighted pillars", () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 200; i++) {
      const d = addDays("2027-01-01", i);
      const p = pickIdea(d, [], { weights: { "feature-demo": 6 } }).pillar;
      counts[p] = (counts[p] ?? 0) + 1;
    }
    expect(counts["feature-demo"]).toBeGreaterThan(60);
  });
  it("every idea in the bank cites only real facts", () => {
    const facts = loadFacts();
    for (const i of IDEAS) for (const f of i.factIds) expect(facts.has(f), `${i.id} cites ${f}`).toBe(true);
  });
});
