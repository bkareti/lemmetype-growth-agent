import { IDEAS, PILLARS, type Idea, type Pillar } from "./pillars.js";

export interface HistoryEntry {
  date: string; // YYYY-MM-DD (IST)
  ideaId: string;
  pillar: Pillar;
  track?: string | null;
}

export const NO_REPEAT_DAYS = 14;

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/**
 * Choose the pillar for a day. Default is a plain rotation through the 7 pillars.
 * `weights` (from the weekly report, Phase 6) bias the choice toward pillars that drove
 * day-7 retention; it stays deterministic for a given date so a re-run picks the same.
 */
export function pickPillar(date: string, history: HistoryEntry[], weights?: Partial<Record<Pillar, number>>): Pillar {
  const yesterday = history.find((h) => dayNumber(h.date) === dayNumber(date) - 1)?.pillar;
  if (!weights) {
    let p = PILLARS[((dayNumber(date) % PILLARS.length) + PILLARS.length) % PILLARS.length];
    if (p === yesterday) p = PILLARS[(PILLARS.indexOf(p) + 1) % PILLARS.length];
    return p;
  }
  const candidates = PILLARS.filter((p) => p !== yesterday);
  const total = candidates.reduce((s, p) => s + (weights[p] ?? 1), 0);
  // Deterministic pseudo-random point from the date.
  let x = (dayNumber(date) * 2654435761) % 4294967296;
  let r = (x / 4294967296) * total;
  for (const p of candidates) {
    r -= weights[p] ?? 1;
    if (r < 0) return p;
  }
  return candidates[candidates.length - 1];
}

/** Pick the day's idea: the chosen pillar, never an idea used in the last 14 days. */
export function pickIdea(
  date: string,
  history: HistoryEntry[],
  opts: { weights?: Partial<Record<Pillar, number>>; ideas?: Idea[] } = {},
): Idea {
  const ideas = opts.ideas ?? IDEAS;
  const today = dayNumber(date);
  const recent = new Set(
    history.filter((h) => today - dayNumber(h.date) < NO_REPEAT_DAYS && dayNumber(h.date) < today).map((h) => h.ideaId),
  );
  const pillar = pickPillar(date, history, opts.weights);
  const order = [pillar, ...PILLARS.filter((p) => p !== pillar)];
  for (const p of order) {
    const pool = ideas.filter((i) => i.pillar === p && !recent.has(i.id));
    if (pool.length) {
      // Least recently used first, then bank order.
      const lastUsed = (id: string) => Math.max(-Infinity, ...history.filter((h) => h.ideaId === id).map((h) => dayNumber(h.date)));
      return [...pool].sort((a, b) => lastUsed(a.id) - lastUsed(b.id))[0];
    }
  }
  throw new Error(`No unused idea left in the last ${NO_REPEAT_DAYS} days. Add ideas to src/pillars.ts.`);
}
