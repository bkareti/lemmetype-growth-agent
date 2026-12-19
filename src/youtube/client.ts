/**
 * YouTube Data API v3: resumable upload of a local file (no public link needed) and channel info.
 * Docs: https://developers.google.com/youtube/v3/docs/videos/insert
 * Uploads use their own quota bucket: 100 uploads/day per project.
 */
import { readFileSync, statSync } from "node:fs";

const API = "https://youtube.googleapis.com/youtube/v3";
const UPLOAD = "https://youtube.googleapis.com/upload/youtube/v3/videos";

export class YouTubeError extends Error {
  constructor(message: string, readonly status?: number, readonly reason?: string) {
    super(message);
  }
}

export interface VideoMeta {
  title: string;
  description: string;
  tags?: string[];
  categoryId?: string;
  privacyStatus: "public" | "unlisted" | "private";
  containsSyntheticMedia: boolean;
  defaultLanguage?: string;
}

export class YouTubeClient {
  private f: typeof fetch;
  constructor(private token: () => Promise<string>, fetchImpl?: typeof fetch) {
    this.f = fetchImpl ?? fetch;
  }

  private async call(url: string, init: RequestInit = {}) {
    const res = await this.f(url, { ...init, headers: { ...(init.headers as any), authorization: `Bearer ${await this.token()}` } });
    return res;
  }

  private async fail(res: Response): Promise<never> {
    const json: any = await res.json().catch(() => ({}));
    const e = json.error ?? {};
    const reason = e.errors?.[0]?.reason;
    throw new YouTubeError(`YouTube ${res.status}: ${e.message ?? res.statusText}${reason ? ` (${reason})` : ""}`, res.status, reason);
  }

  async myChannel() {
    const res = await this.call(`${API}/channels?part=snippet,status,statistics&mine=true`);
    if (!res.ok) await this.fail(res);
    const json: any = await res.json();
    return json.items?.[0] ?? null;
  }

  /** Resumable upload in two steps: start a session with the metadata, then PUT the bytes. */
  async upload(file: string, meta: VideoMeta): Promise<{ id: string; privacyStatus: string }> {
    const size = statSync(file).size;
    const body = {
      snippet: {
        title: meta.title,
        description: meta.description,
        tags: meta.tags,
        categoryId: meta.categoryId ?? "28", // Science & Technology
        defaultLanguage: meta.defaultLanguage ?? "en",
      },
      status: { privacyStatus: meta.privacyStatus, selfDeclaredMadeForKids: false, containsSyntheticMedia: meta.containsSyntheticMedia },
    };
    const start = await this.call(`${UPLOAD}?uploadType=resumable&part=snippet,status&notifySubscribers=true`, {
      method: "POST",
      headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(size) },
      body: JSON.stringify(body),
    });
    if (!start.ok) await this.fail(start);
    const session = start.headers.get("location");
    if (!session) throw new YouTubeError("YouTube didn't return an upload session");
    const put = await this.call(session, { method: "PUT", headers: { "content-type": "video/mp4", "content-length": String(size) }, body: readFileSync(file) });
    if (!put.ok) await this.fail(put);
    const video: any = await put.json();
    return { id: video.id, privacyStatus: video.status?.privacyStatus ?? meta.privacyStatus };
  }
}

/** Splits the approved YouTube text: first line = title, rest = description. Enforces YouTube's limits. */
export function splitYoutubeText(text: string) {
  const [first, ...rest] = text.trim().split("\n");
  const title = first.trim();
  const description = rest.join("\n").trim();
  const errors: string[] = [];
  if (!title) errors.push("YouTube title is empty");
  if (title.length > 100) errors.push(`YouTube title is ${title.length} characters (max 100)`);
  if (description.length > 5000) errors.push(`YouTube description is ${description.length} characters (max 5,000)`);
  if (/[<>]/.test(title + description)) errors.push("YouTube doesn't allow < or > in titles or descriptions");
  return { title, description, errors };
}
