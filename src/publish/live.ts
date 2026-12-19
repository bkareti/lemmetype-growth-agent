/**
 * Posting for real, right after approval. Used by the approval page ("Approve & post") and by
 * `npm run publish`. publishItem stays the only path to a publisher, so the approval of record
 * and the end-of-day expiry are re-checked right before anything is sent.
 *
 * Switches (in .env):
 *   PUBLISH_MODE=live            nothing is ever posted unless this is exactly "live"
 *   LIVE_PLATFORMS=instagram     which platforms are set up; the others are skipped
 */
import { approvalOfRecord, getItem, packageFor } from "../approval/store.js";
import { nowIso } from "../db/db.js";
import { log } from "../log.js";
import type { DB } from "../db/db.js";
import { InstagramClient, igConfigFromEnv } from "../instagram/client.js";
import { InstagramPublisher, mediaFilesFor } from "../instagram/publisher.js";
import { openMediaHost, type MediaHost } from "../media/tunnel.js";
import { YouTubeClient } from "../youtube/client.js";
import { accessTokenSource, googleCredsFromEnv } from "../youtube/oauth.js";
import { YouTubePublisher } from "../youtube/publisher.js";
import { publishItem, type PublishOutcome } from "./publish.js";
import type { Platform, Publisher } from "./publishers.js";

export const postingEnabled = () => process.env.PUBLISH_MODE === "live";

export function livePlatforms(): Platform[] {
  if (!postingEnabled()) return [];
  return (process.env.LIVE_PLATFORMS || "instagram")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is Platform => s === "instagram" || s === "youtube");
}

export const platformName = (p: Platform) => (p === "instagram" ? "Instagram" : "YouTube");

/** Platforms this item still needs a live post on, among the ones that are set up. */
export function pendingLiveTargets(db: DB, itemId: string): Platform[] {
  const item = getItem(db, itemId);
  if (!item) return [];
  const live = new Set(livePlatforms());
  return (item.targets as Platform[]).filter(
    (p) => live.has(p) && !db.prepare("SELECT 1 FROM posts WHERE item_id=? AND platform=? AND mode='live' AND error IS NULL").get(itemId, p),
  );
}

export type PostNow = (db: DB, itemId: string) => Promise<PublishOutcome[]>;

/** Posts one approved item to every set-up platform it still needs. */
export const postApprovedNow: PostNow = async (db, itemId) => {
  const item = getItem(db, itemId);
  const pkg = item && packageFor(db, item.date);
  if (!item || !pkg) throw new Error(`No item ${itemId}`);
  const out: PublishOutcome[] = [];
  let media: MediaHost | undefined;
  try {
    for (const platform of pendingLiveTargets(db, itemId)) {
      let publisher: Publisher;
      try {
        if (platform === "instagram") {
          const ig = new InstagramClient(igConfigFromEnv());
          media = await openMediaHost(mediaFilesFor(pkg.dir, pkg.json, [item.kind]));
          publisher = new InstagramPublisher(ig, media);
        } else {
          const privacy = (process.env.YOUTUBE_PRIVACY || "public") as "public" | "unlisted" | "private";
          publisher = new YouTubePublisher(new YouTubeClient(accessTokenSource(googleCredsFromEnv())), privacy);
        }
      } catch (e) {
        // Couldn't even start (settings, media link): keep the reason so the page and logs show it.
        const msg = (e as Error).message;
        const approval = approvalOfRecord(db, itemId);
        if (approval)
          db.prepare(
            "INSERT INTO posts (item_id, platform, mode, decision_id, error, at) VALUES (?,?,'live',?,?,?) ON CONFLICT(item_id, platform, mode) DO UPDATE SET error=excluded.error, at=excluded.at",
          ).run(itemId, platform, approval.id, msg, nowIso());
        log.error("couldn't start posting", { item: itemId, platform, error: msg });
        out.push({ itemId, platform, result: "failed", detail: msg });
        continue;
      }
      out.push(await publishItem(db, itemId, platform, { publisher }));
      await media?.close();
      media = undefined;
    }
  } finally {
    await media?.close();
  }
  return out;
};

/** The live post links for an item. */
export const liveLinks = (db: DB, itemId: string): { platform: Platform; url: string | null; error: string | null }[] =>
  db.prepare("SELECT platform, url, error FROM posts WHERE item_id=? AND mode='live' ORDER BY id").all(itemId) as never;
