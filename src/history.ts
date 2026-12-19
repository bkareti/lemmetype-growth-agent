import { existsSync, readFileSync } from "node:fs";
import type { DB } from "./db/db.js";
import type { HistoryEntry } from "./ideas.js";

/** Idea/pillar/track history, kept in SQLite (data/agent.db). */
export class HistoryStore {
  constructor(private db: DB) {}
  all(): HistoryEntry[] {
    return this.db
      .prepare("SELECT date, idea_id AS ideaId, pillar, track FROM history ORDER BY date")
      .all() as HistoryEntry[];
  }
  add(e: HistoryEntry): void {
    this.db
      .prepare("INSERT INTO history (date, idea_id, pillar, track) VALUES (?,?,?,?) ON CONFLICT(date) DO UPDATE SET idea_id=excluded.idea_id, pillar=excluded.pillar, track=excluded.track")
      .run(e.date, e.ideaId, e.pillar, e.track ?? null);
  }
  /** One-time import of the Phase 1 data/history.json, if it is still around. */
  importJson(file: string): number {
    if (!existsSync(file) || this.all().length) return 0;
    const rows = JSON.parse(readFileSync(file, "utf8")) as HistoryEntry[];
    for (const r of rows) this.add(r);
    return rows.length;
  }
}
