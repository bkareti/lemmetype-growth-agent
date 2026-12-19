import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importPackage } from "../src/approval/store";
import { FixtureProvider } from "../src/copy/providers";
import { runDaily } from "../src/daily";
import { openDb } from "../src/db/db";

/**
 * A fresh DB with a fixture package imported. Rendering is skipped for speed, so stand-in
 * poster/reel files are written and the package is marked as rendered.
 */
export async function setupDay(date = "2026-12-05") {
  const root = mkdtempSync(join(tmpdir(), "lt-"));
  const db = openDb(join(root, "agent.db"));
  await runDaily({ date, provider: new FixtureProvider(), outboxDir: join(root, "outbox"), db, render: false });
  const dir = join(root, "outbox", date);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  // Cover + the extra carousel slides (the 2026-12-05 fixture has 2 extras: a 3-slide carousel).
  pkg.items.poster.files = ["poster-1.jpg", ...pkg.copy.poster.slides.map((_: unknown, i: number) => `poster-${i + 2}.jpg`)];
  pkg.items.reel.file = "reel.mp4";
  for (const f of pkg.items.poster.files) writeFileSync(join(dir, f), "jpeg");
  writeFileSync(join(dir, "reel.mp4"), "mp4");
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg));
  importPackage(db, dir);
  return { db, root, dir, date, pkg };
}

export const beforeExpiry = (date: string) => new Date(`${date}T12:00:00+05:30`);
export const afterExpiry = (date: string) => new Date(`${date}T23:59:59.500+05:30`);
