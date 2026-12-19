import { existsSync } from "node:fs";
import { join } from "node:path";
import { log } from "../log.js";
import type { Item } from "../approval/store.js";

export type Platform = "instagram" | "youtube";

export interface PublishRequest {
  item: Item;
  platform: Platform;
  dir: string; // outbox/<date>
  pkg: any; // package.json contents
}

export interface PublishResult {
  platformPostId: string;
  url: string | null;
}

export interface Publisher {
  readonly mode: "dry-run" | "live";
  publish(req: PublishRequest): Promise<PublishResult>;
}

/** What a request would send. Shared by the dry-run publisher and (Phase 3/4) the live ones. */
export function describeRequest({ item, platform, dir, pkg }: PublishRequest) {
  if (platform === "instagram" && item.kind === "poster") {
    const files: string[] = pkg.items.poster.files;
    return {
      api: files.length > 1 ? "IG carousel: N item containers → CAROUSEL container → media_publish" : "IG image container → media_publish",
      media: files.map((f) => join(dir, f)),
      caption: item.caption,
      is_ai_generated: pkg.labels.instagramIsAiGenerated,
    };
  }
  if (platform === "instagram" && item.kind === "reel") {
    return { api: "IG REELS container (share_to_feed) → poll status → media_publish", media: [join(dir, pkg.items.reel.file)], caption: item.caption, is_ai_generated: pkg.labels.instagramIsAiGenerated };
  }
  if (platform === "instagram" && item.kind === "story") {
    if (!pkg.items.story?.file) throw new Error("The story video hasn't been stitched yet (npm run story)");
    return { api: "IG REELS container (share_to_feed, cover_url) → poll status → media_publish", media: [join(dir, pkg.items.story.file)], caption: item.caption, is_ai_generated: true };
  }
  if (platform === "youtube" && (item.kind === "reel" || item.kind === "story")) {
    const [title, ...rest] = (item.youtube ?? "").split("\n");
    const file = item.kind === "story" ? pkg.items.story?.file : pkg.items.reel.file;
    if (!file) throw new Error(`The ${item.kind} video hasn't been rendered yet`);
    return {
      api: "YouTube videos.insert (resumable), privacyStatus=public, #Shorts",
      media: [join(dir, file)],
      title: title.trim(),
      description: rest.join("\n").trim(),
      containsSyntheticMedia: item.kind === "story" || pkg.labels.youtubeContainsSyntheticMedia,
    };
  }
  throw new Error(`${item.kind} can't go to ${platform}`);
}

/** Validates the request and logs it. Sends nothing anywhere. */
export class DryRunPublisher implements Publisher {
  readonly mode = "dry-run" as const;
  async publish(req: PublishRequest): Promise<PublishResult> {
    const d = describeRequest(req);
    for (const m of d.media) if (!existsSync(m)) throw new Error(`Missing media file ${m}`);
    log.info("DRY RUN: would publish", { item: req.item.id, platform: req.platform, ...d, caption: `${d.caption?.length ?? 0} chars` });
    return { platformPostId: `dry-run:${req.platform}:${req.item.id}:r${req.item.revision}`, url: null };
  }
}

export class LiveNotBuiltError extends Error {}

/**
 * The default publisher for a platform. Live publishers need credentials (and Instagram a media
 * link), so only the publish CLI builds them (src/cli/publish.ts); here live mode is refused.
 */
export function publisherFor(platform: Platform, mode = process.env.PUBLISH_MODE ?? "dry-run"): Publisher {
  if (mode === "live") {
    throw new LiveNotBuiltError(`Live ${platform === "youtube" ? "YouTube" : "Instagram"} publishing runs only from \`npm run publish\``);
  }
  return new DryRunPublisher();
}
