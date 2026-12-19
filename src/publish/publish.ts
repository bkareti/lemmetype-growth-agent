import { approvalOfRecord, getItem, itemsForDate, packageFor } from "../approval/store.js";
import { nowIso, type DB } from "../db/db.js";
import { log } from "../log.js";
import { LiveNotBuiltError, publisherFor, type Platform, type Publisher } from "./publishers.js";

export class NotApprovedError extends Error {}

export interface PublishOutcome {
  itemId: string;
  platform: Platform;
  result: "published" | "already" | "skipped" | "failed";
  detail?: string;
  postId?: string;
}

/**
 * Publishes one item to one platform. This is the ONLY path to a publisher, and it re-checks,
 * right before sending, that the item's current revision carries a recorded approval and that
 * its day has not ended. Already-published (item, platform, mode) is a no-op.
 */
export async function publishItem(
  db: DB,
  itemId: string,
  platform: Platform,
  opts: { now?: Date; publisher?: Publisher } = {},
): Promise<PublishOutcome> {
  const now = opts.now ?? new Date();
  const item = getItem(db, itemId);
  if (!item) throw new NotApprovedError(`No item ${itemId}`);
  if (!item.targets.includes(platform)) throw new NotApprovedError(`${itemId} is not meant for ${platform}`);
  const approval = approvalOfRecord(db, itemId);
  if (!approval || !["approved", "published"].includes(item.status)) {
    throw new NotApprovedError(`${itemId} has no recorded approval for revision ${item.revision} (status: ${item.status})`);
  }
  const pkg = packageFor(db, item.date)!;
  if (now > new Date(pkg.expires_at)) throw new NotApprovedError(`${itemId} expired at ${pkg.expires_at}`);

  const publisher = opts.publisher ?? publisherFor(platform);
  const done: any = db.prepare("SELECT * FROM posts WHERE item_id=? AND platform=? AND mode=? AND error IS NULL").get(itemId, platform, publisher.mode);
  if (done) return { itemId, platform, result: "already", postId: done.platform_post_id };

  try {
    const r = await publisher.publish({ item, platform, dir: pkg.dir, pkg: pkg.json });
    db.prepare(
      "INSERT INTO posts (item_id, platform, mode, decision_id, platform_post_id, url, error, at) VALUES (?,?,?,?,?,?,NULL,?) ON CONFLICT(item_id, platform, mode) DO UPDATE SET decision_id=excluded.decision_id, platform_post_id=excluded.platform_post_id, url=excluded.url, error=NULL, at=excluded.at",
    ).run(itemId, platform, publisher.mode, approval.id, r.platformPostId, r.url, nowIso());
    // Dry runs never change the item's status, so a real publish can still follow later.
    if (publisher.mode === "live" && item.targets.every((t) => t === platform || hasPost(db, itemId, t, "live"))) {
      db.prepare("UPDATE items SET status='published', updated_at=? WHERE id=?").run(nowIso(), itemId);
    }
    log.info("posted", { item: itemId, platform, mode: publisher.mode, postId: r.platformPostId, url: r.url });
    return { itemId, platform, result: "published", postId: r.platformPostId };
  } catch (e) {
    const msg = (e as Error).message;
    db.prepare(
      "INSERT INTO posts (item_id, platform, mode, decision_id, error, at) VALUES (?,?,?,?,?,?) ON CONFLICT(item_id, platform, mode) DO UPDATE SET error=excluded.error, at=excluded.at",
    ).run(itemId, platform, publisher.mode, approval.id, msg, nowIso());
    log.error("publish failed", { item: itemId, platform, error: msg });
    return { itemId, platform, result: "failed", detail: msg };
  }
}

const hasPost = (db: DB, itemId: string, platform: string, mode: string) =>
  !!db.prepare("SELECT 1 FROM posts WHERE item_id=? AND platform=? AND mode=? AND error IS NULL").get(itemId, platform, mode);

/** Publishes every approved item of a day. Pending, rejected and expired items are skipped. */
export async function publishDay(db: DB, date: string, opts: { now?: Date; publisherFor?: (p: Platform) => Publisher } = {}) {
  const out: PublishOutcome[] = [];
  for (const item of itemsForDate(db, date)) {
    for (const platform of item.targets as Platform[]) {
      if (item.status !== "approved" && item.status !== "published") {
        out.push({ itemId: item.id, platform, result: "skipped", detail: item.status });
        continue;
      }
      let publisher: Publisher | undefined;
      try {
        publisher = (opts.publisherFor ?? publisherFor)(platform);
      } catch (e) {
        if (!(e instanceof LiveNotBuiltError)) throw e;
        out.push({ itemId: item.id, platform, result: "skipped", detail: e.message });
        continue;
      }
      out.push(await publishItem(db, item.id, platform, { now: opts.now, publisher }));
    }
  }
  return out;
}
