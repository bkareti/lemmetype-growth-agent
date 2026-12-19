/**
 * npm run daily — today's run on your laptop:
 *   1. expire yesterday's leftovers  2. generate + render today's package  3. open the approval page
 * Flags: --date YYYY-MM-DD, --provider claude-code|anthropic|fixture, --no-render, --no-dashboard,
 *        --fresh (make the day again, as long as nothing in it was reviewed yet)
 */
import "../env.js";
import { exec } from "node:child_process";
import { parseArgs } from "node:util";
import { expireItems, hasDecisions } from "../approval/store.js";
import { providerFromEnv } from "../copy/providers.js";
import { runDaily } from "../daily.js";
import { openDb, recordRun } from "../db/db.js";
import { log } from "../log.js";
import { todayIst } from "../time.js";
import { startDashboard } from "./dashboard.js";
import { loadFacts } from "../facts.js";
import { writeStoryKit } from "../story/story.js";
import { storyWriterFromEnv } from "../story/writer.js";
import { join, resolve } from "node:path";
import { existsSync } from "node:fs";

const { values } = parseArgs({
  options: {
    date: { type: "string" },
    provider: { type: "string", default: process.env.COPY_PROVIDER || "claude-code" },
    "no-render": { type: "boolean", default: false },
    "no-dashboard": { type: "boolean", default: false },
    fresh: { type: "boolean", default: false },
  },
});
const date = values.date ?? todayIst();
const db = openDb();
expireItems(db);
const existing = db.prepare("SELECT json FROM packages WHERE date=?").get(date) as { json: string } | undefined;
// A package made before the current design (no poster layout) is remade, unless it was already reviewed.
const stale = !!existing && !JSON.parse(existing.json)?.items?.poster?.layout;
const reviewed = hasDecisions(db, date);
if (existing && reviewed) log.info(`package for ${date} was already reviewed; opening it`);
else if (existing && !stale && !values.fresh) log.info(`package for ${date} already exists; opening it for review (use --fresh to make it again)`);
else
  await recordRun(db, "daily", () =>
    runDaily({ date, db, provider: providerFromEnv(values.provider), render: !values["no-render"] }),
  );

// The AI-character story: script + one prompt per 8-second clip. Optional; never blocks the day.
const storyDir = join(resolve("outbox"), date);
if (process.env.STORY !== "off" && existsSync(storyDir) && !existsSync(join(storyDir, "story", "story.json"))) {
  try {
    const { story } = await writeStoryKit({ date, dir: storyDir, writer: storyWriterFromEnv(values.provider), facts: loadFacts(), outbox: resolve("outbox") });
    log.info(`story "${story.title}": make the ${story.scenes.length} clips from outbox/${date}/story/prompts.md, save them in outbox/${date}/story/clips/, then run: npm run story`);
  } catch (e) {
    log.warn("couldn't write today's story video script", { error: (e as Error).message });
  }
}
db.close();

if (!values["no-dashboard"]) {
  const port = await startDashboard(Number(process.env.DASHBOARD_PORT || 4321));
  const url = `http://127.0.0.1:${port}/day/${date}`;
  const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  exec(`${opener} ${url}`, () => {});
}
