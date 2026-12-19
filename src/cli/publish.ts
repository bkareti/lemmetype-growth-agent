/**
 * npm run publish                       — posts today's approved items that haven't gone out yet
 * npm run publish -- --date 2026-12-05
 *
 * Normally you don't need this: approving on the approval page posts straight away. Use it to
 * retry from the terminal. Nothing is scheduled; it runs once, now.
 *
 * PUBLISH_MODE=live posts for real to LIVE_PLATFORMS (it lists what will go out and asks you to
 * type "yes"; skip with --yes). Any other PUBLISH_MODE is a test run that checks files and sends nothing.
 */
import "../env.js";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { approvalOfRecord, expireItems, itemsForDate } from "../approval/store.js";
import { openDb, recordRun } from "../db/db.js";
import { liveLinks, pendingLiveTargets, platformName, postApprovedNow, postingEnabled } from "../publish/live.js";
import { publishDay } from "../publish/publish.js";
import { DryRunPublisher } from "../publish/publishers.js";
import { todayIst } from "../time.js";

const { values } = parseArgs({ options: { date: { type: "string" }, yes: { type: "boolean", default: false } } });
const date = values.date ?? todayIst();
const db = openDb();
expireItems(db);

if (!postingEnabled()) {
  const results = await recordRun(db, "test-run", () => publishDay(db, date, { publisherFor: () => new DryRunPublisher() }));
  console.log("TEST RUN (PUBLISH_MODE is not live): nothing was posted.");
  for (const r of results) console.log(`  ${r.itemId.padEnd(18)} ${r.platform.padEnd(10)} ${r.result === "published" || r.result === "already" ? "ready" : r.result}${r.detail ? `  (${r.detail})` : ""}`);
  process.exit(0);
}

const due = itemsForDate(db, date).filter((i) => ["approved", "published"].includes(i.status) && approvalOfRecord(db, i.id) && pendingLiveTargets(db, i.id).length);
if (!due.length) {
  console.log(`Nothing approved and still waiting to be posted for ${date}.`);
  process.exit(0);
}
console.log(`\nLIVE: about to post for ${date}:`);
for (const i of due) console.log(`  • ${i.kind} → ${pendingLiveTargets(db, i.id).map(platformName).join(" + ")}: ${i.caption.split("\n")[0].slice(0, 80)}…`);
if (!values.yes) {
  if (!process.stdin.isTTY) throw new Error("Live posting needs you to confirm: run it in a terminal, or pass --yes");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('Type "yes" to post: ')).trim().toLowerCase();
  rl.close();
  if (answer !== "yes") {
    console.log("Not posted.");
    process.exit(0);
  }
}
await recordRun(db, "publish(live)", async () => {
  for (const i of due) {
    for (const r of await postApprovedNow(db, i.id)) console.log(`${r.itemId.padEnd(18)} ${r.platform.padEnd(10)} ${r.result}${r.detail ? `  (${r.detail})` : ""}`);
    for (const l of liveLinks(db, i.id)) if (l.url) console.log(`  ${platformName(l.platform)}: ${l.url}`);
  }
});
