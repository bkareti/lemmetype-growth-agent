import { log } from "../log.js";
import type { MediaHost } from "../media/tunnel.js";
import type { PublishRequest, PublishResult, Publisher } from "../publish/publishers.js";
import { InstagramClient, InstagramError } from "./client.js";

export interface PollOptions {
  intervalMs: number;
  timeoutMs: number;
  sleep?: (ms: number) => Promise<void>;
}

/** Posts an approved poster/carousel or reel to Instagram. Only ever called by publishItem. */
export class InstagramPublisher implements Publisher {
  readonly mode = "live" as const;
  constructor(
    private ig: InstagramClient,
    private media: MediaHost,
    private poll: PollOptions = { intervalMs: 15_000, timeoutMs: 5 * 60_000 },
  ) {}

  async publish({ item, dir, pkg }: PublishRequest): Promise<PublishResult> {
    const ai = pkg.labels?.instagramIsAiGenerated ? true : undefined;
    let creationId: string;
    if (item.kind === "poster") {
      const files: string[] = pkg.items.poster.files;
      if (!files.length || files.length > 10) throw new InstagramError(`A post needs 1-10 images, got ${files.length}`);
      const alt = (i: number) => pkg.copy?.poster?.slides?.[i]?.headline as string | undefined;
      if (files.length === 1) {
        creationId = (await this.ig.post(`${this.ig.userId}/media`, { image_url: this.media.url(`${dir}/${files[0]}`), caption: item.caption, alt_text: alt(0), is_ai_generated: ai })).id;
      } else {
        const children: string[] = [];
        for (const [i, f] of files.entries()) {
          children.push((await this.ig.post(`${this.ig.userId}/media`, { image_url: this.media.url(`${dir}/${f}`), is_carousel_item: true, alt_text: alt(i) })).id);
        }
        for (const c of children) await this.waitReady(c);
        creationId = (await this.ig.post(`${this.ig.userId}/media`, { media_type: "CAROUSEL", children: children.join(","), caption: item.caption, is_ai_generated: ai })).id;
      }
    } else if (item.kind === "reel" || item.kind === "story") {
      const video = item.kind === "story" ? pkg.items.story : pkg.items.reel;
      if (!video?.file) throw new InstagramError(`This ${item.kind} was never rendered`);
      creationId = (
        await this.ig.post(`${this.ig.userId}/media`, {
          media_type: "REELS",
          video_url: this.media.url(`${dir}/${video.file}`),
          caption: item.caption,
          share_to_feed: true,
          // A proper cover instead of whatever frame Instagram picks.
          ...(video.cover ? { cover_url: this.media.url(`${dir}/${video.cover}`) } : { thumb_offset: "2000" }),
          // Story videos show realistic AI-generated people: Meta's "AI info" label is required.
          is_ai_generated: item.kind === "story" ? true : ai,
        })
      ).id;
    } else {
      throw new InstagramError(`${item.kind} can't be posted to Instagram`);
    }
    await this.waitReady(creationId);
    const { id } = await this.ig.post(`${this.ig.userId}/media_publish`, { creation_id: creationId });
    let url: string | null = null;
    try {
      url = (await this.ig.get(id, "permalink")).permalink ?? null;
    } catch (e) {
      log.warn("posted, but couldn't read the permalink", { id, error: (e as Error).message });
    }
    return { platformPostId: id, url };
  }

  /** Polls a container until FINISHED. Images are usually ready at once; reels take a minute or two. */
  private async waitReady(containerId: string) {
    const sleep = this.poll.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
    const deadline = Date.now() + this.poll.timeoutMs;
    for (let first = true; ; first = false) {
      if (!first) await sleep(this.poll.intervalMs);
      const { status_code, status } = await this.ig.get(containerId, "status_code,status");
      if (status_code === "FINISHED") return;
      if (status_code === "ERROR" || status_code === "EXPIRED") throw new InstagramError(`Instagram couldn't process the media: ${status ?? status_code}`);
      if (Date.now() > deadline) throw new InstagramError(`Media still ${status_code} after ${Math.round(this.poll.timeoutMs / 60000)} min`);
      log.info("waiting for Instagram to process media", { container: containerId, status: status_code });
    }
  }
}

export const mediaFilesFor = (dir: string, pkg: any, kinds: string[]) => [
  ...(kinds.includes("poster") ? pkg.items.poster.files.map((f: string) => `${dir}/${f}`) : []),
  ...(kinds.includes("reel") && pkg.items.reel.file ? [`${dir}/${pkg.items.reel.file}`] : []),
  ...(kinds.includes("reel") && pkg.items.reel.cover ? [`${dir}/${pkg.items.reel.cover}`] : []),
  ...(kinds.includes("story") && pkg.items.story?.file ? [`${dir}/${pkg.items.story.file}`, `${dir}/${pkg.items.story.cover}`] : []),
];
