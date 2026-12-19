import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FixtureProvider } from "../src/copy/providers";
import { runDaily } from "../src/daily";
import { openDb } from "../src/db/db";
import { itemsForDate } from "../src/approval/store";

describe("daily dry run (no rendering)", () => {
  it("writes a full package for 3 days and makes no network calls", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const out = mkdtempSync(join(tmpdir(), "outbox-"));
    const db = openDb(join(out, "agent.db"));
    const ids: string[] = [];
    for (const date of ["2026-12-05", "2026-12-06", "2026-12-07"]) {
      const pkg = await runDaily({ date, provider: new FixtureProvider(), outboxDir: out, db, render: false });
      ids.push(pkg.idea.id);
      const dir = join(out, date);
      for (const f of ["package.json", "caption.txt", "youtube.txt", "article.md"]) expect(existsSync(join(dir, f)), f).toBe(true);
      const saved = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      expect(saved.status).toBe("awaiting_approval");
      expect(saved.links.instagram.tracked).toContain("ct=lt-");
      expect(saved.items.article.words).toBeGreaterThanOrEqual(300);
      expect(readFileSync(join(dir, "youtube.txt"), "utf8")).toContain(saved.links.youtube.tracked);
      const caption = readFileSync(join(dir, "caption.txt"), "utf8");
      const yt = readFileSync(join(dir, "youtube.txt"), "utf8");
      expect(caption.match(/link in bio/gi)?.length ?? 0).toBeLessThanOrEqual(1);
      expect(yt).not.toMatch(/link in bio/i);
      if (saved.copy.nativeLine) expect(yt.split(saved.copy.nativeLine).length - 1).toBe(1);
      expect(itemsForDate(db, date).map((i) => `${i.kind}:${i.status}`)).toEqual(["poster:pending", "reel:pending", "article:pending"]);
    }
    expect(new Set(ids).size).toBe(3);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
