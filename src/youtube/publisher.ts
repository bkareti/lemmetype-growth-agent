import { join } from "node:path";
import type { PublishRequest, PublishResult, Publisher } from "../publish/publishers.js";
import { YouTubeClient, YouTubeError, splitYoutubeText } from "./client.js";

/** Uploads an approved reel as a YouTube Short (vertical, under 3 minutes = Short). */
export class YouTubePublisher implements Publisher {
  readonly mode = "live" as const;
  constructor(
    private yt: YouTubeClient,
    private privacy: "public" | "unlisted" | "private" = "public",
  ) {}

  async publish({ item, dir, pkg }: PublishRequest): Promise<PublishResult> {
    const video = item.kind === "story" ? pkg.items.story : item.kind === "reel" ? pkg.items.reel : null;
    if (!video?.file) throw new YouTubeError("Only a rendered reel or story video can go to YouTube");
    if (!item.youtube) throw new YouTubeError("This reel has no YouTube text");
    const { title, description, errors } = splitYoutubeText(item.youtube);
    if (errors.length) throw new YouTubeError(errors.join("; "));
    const tags = (pkg.copy?.hashtags ?? []).map((h: string) => h.replace(/^#/, "")).filter((t: string) => t.length <= 30).slice(0, 10);
    const v = await this.yt.upload(join(dir, video.file), {
      title,
      description,
      tags,
      privacyStatus: this.privacy,
      // Story videos show realistic AI-generated people: YouTube requires this disclosure.
      containsSyntheticMedia: item.kind === "story" || !!pkg.labels?.youtubeContainsSyntheticMedia,
    });
    return { platformPostId: v.id, url: `https://www.youtube.com/shorts/${v.id}` };
  }
}
