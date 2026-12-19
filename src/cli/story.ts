/**
 * npm run story — joins today's AI-character clips (outbox/<date>/story/clips/clip-1.mp4 ...)
 * into one video and adds it to the approval page. Flags: --date YYYY-MM-DD
 *
 * npm run story -- --write   writes (or rewrites) the story script and clip prompts only.
 */
import "../env.js";
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { packageFor } from "../approval/store.js";
import { openDb, recordRun } from "../db/db.js";
import { loadFacts } from "../facts.js";
import { log } from "../log.js";
import { stitchStory, writeStoryKit } from "../story/story.js";
import { storyWriterFromEnv } from "../story/writer.js";
import { todayIst } from "../time.js";

const { values } = parseArgs({ options: { date: { type: "string" }, write: { type: "boolean", default: false }, provider: { type: "string" } } });
const date = values.date ?? todayIst();
const db = openDb();
try {
  if (values.write) {
    const pkg = packageFor(db, date);
    const dir = pkg?.dir ?? join(resolve("outbox"), date);
    rmSync(join(dir, "story", "story.json"), { force: true });
    const { story } = await writeStoryKit({ date, dir, writer: storyWriterFromEnv(values.provider), facts: loadFacts(), outbox: resolve("outbox") });
    log.info(`story "${story.title}" written: open outbox/${date}/story/prompts.md`);
  } else {
    const { seconds } = await recordRun(db, "story", () => stitchStory(db, date));
    log.info(`story video ready (${Math.round(seconds)}s). Review and approve it on the approval page: npm run dashboard`);
  }
} catch (e) {
  log.error((e as Error).message);
  process.exitCode = 1;
} finally {
  db.close();
}
