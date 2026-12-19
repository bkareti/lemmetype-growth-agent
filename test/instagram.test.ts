import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { approve } from "../src/approval/store";
import { InstagramClient } from "../src/instagram/client";
import { InstagramPublisher } from "../src/instagram/publisher";
import { openMediaHost, serveFiles } from "../src/media/tunnel";
import { NotApprovedError, publishDay, publishItem } from "../src/publish/publish";
import { publisherFor } from "../src/publish/publishers";
import { beforeExpiry, setupDay } from "./helpers";

const TOKEN = "IGAAtest-token-value-123";

/** A fake graph.instagram.com that records every call. */
function fakeInstagram(opts: { statuses?: string[]; failPublish?: boolean } = {}) {
  const calls: { method: string; path: string; body: Record<string, string>; auth?: string }[] = [];
  let n = 0;
  const statuses = [...(opts.statuses ?? [])];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/v26\.0\//, "");
    const body = init?.body ? Object.fromEntries(new URLSearchParams(String(init.body))) : {};
    calls.push({ method: init?.method ?? "GET", path: path + u.search, body, auth: (init?.headers as any)?.authorization });
    const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
    if (path.endsWith("/media_publish")) return opts.failPublish ? json({ error: { message: "Media ID is not available", code: 9007 } }, 400) : json({ id: "1789000" });
    if (path.endsWith("/media")) return json({ id: `c${++n}` });
    if (u.searchParams.get("fields")?.includes("status_code")) return json({ status_code: statuses.shift() ?? "FINISHED" });
    if (u.searchParams.get("fields") === "permalink") return json({ permalink: "https://www.instagram.com/p/ABC123/" });
    return json({ error: { message: "unexpected" } }, 404);
  }) as typeof fetch;
  return { calls, client: new InstagramClient({ token: TOKEN, userId: "1784", fetchImpl }) };
}
const fakeMedia = { url: (f: string) => `https://x.trycloudflare.com/t/${f.split("/").pop()}`, close: async () => {} };
const fastPoll = { intervalMs: 0, timeoutMs: 1000, sleep: async () => {} };

describe("Instagram publisher", () => {
  it("posts a carousel: child containers, carousel container, publish, permalink", async () => {
    const { db, date } = await setupDay(); // 3-slide carousel
    const ig = fakeInstagram();
    approve(db, `${date}:poster`, "test", beforeExpiry(date));
    const r = await publishItem(db, `${date}:poster`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(ig.client, fakeMedia, fastPoll) });
    expect(r).toMatchObject({ result: "published", postId: "1789000" });
    const posts = ig.calls.filter((c) => c.method === "POST");
    expect(posts.map((c) => c.path)).toEqual(["1784/media", "1784/media", "1784/media", "1784/media", "1784/media_publish"]);
    expect(posts.slice(0, 3).every((c) => c.body.is_carousel_item === "true" && c.body.image_url.endsWith(".jpg") && !c.body.caption)).toBe(true);
    expect(posts[3].body).toMatchObject({ media_type: "CAROUSEL", children: "c1,c2,c3" });
    expect(posts[3].body.caption).toContain("#");
    expect(posts[4].body.creation_id).toBe("c4");
    const row: any = db.prepare("SELECT * FROM posts WHERE item_id=?").get(`${date}:poster`);
    expect(row).toMatchObject({ mode: "live", platform_post_id: "1789000", url: "https://www.instagram.com/p/ABC123/" });
  });

  it("never puts the token in a URL", async () => {
    const { db, date } = await setupDay();
    const ig = fakeInstagram();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    await publishItem(db, `${date}:reel`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(ig.client, fakeMedia, fastPoll) });
    expect(ig.calls.every((c) => !c.path.includes(TOKEN))).toBe(true);
    expect(ig.calls.filter((c) => c.method === "GET").every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
  });

  it("posts a reel and waits until Instagram has processed it", async () => {
    const { db, date } = await setupDay();
    const ig = fakeInstagram({ statuses: ["IN_PROGRESS", "IN_PROGRESS", "FINISHED"] });
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const r = await publishItem(db, `${date}:reel`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(ig.client, fakeMedia, fastPoll) });
    expect(r.result).toBe("published");
    const create = ig.calls.find((c) => c.path === "1784/media")!;
    expect(create.body).toMatchObject({ media_type: "REELS", share_to_feed: "true" });
    expect(create.body.cover_url ?? create.body.thumb_offset).toBeTruthy();
    expect(create.body.video_url).toMatch(/reel\.mp4$/);
    expect(ig.calls.filter((c) => c.path.includes("status_code"))).toHaveLength(3);
  });

  it("gives a reel its rendered cover", async () => {
    const { db, date } = await setupDay();
    const row: any = db.prepare("SELECT json FROM packages WHERE date=?").get(date);
    const pkg = JSON.parse(row.json);
    pkg.items.reel.file = "reel.mp4";
    pkg.items.reel.cover = "reel-cover.jpg";
    db.prepare("UPDATE packages SET json=? WHERE date=?").run(JSON.stringify(pkg), date);
    const ig = fakeInstagram();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    await publishItem(db, `${date}:reel`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(ig.client, fakeMedia, fastPoll) });
    const create = ig.calls.find((c) => c.path === "1784/media")!;
    expect(create.body.cover_url).toMatch(/reel-cover\.jpg$/);
    expect(create.body.thumb_offset).toBeUndefined();
  });

  it("records a failed publish and can retry it later", async () => {
    const { db, date } = await setupDay();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const bad = fakeInstagram({ failPublish: true });
    const r = await publishItem(db, `${date}:reel`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(bad.client, fakeMedia, fastPoll) });
    expect(r).toMatchObject({ result: "failed" });
    expect(r.detail).toContain("code 9007");
    const good = fakeInstagram();
    const again = await publishItem(db, `${date}:reel`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(good.client, fakeMedia, fastPoll) });
    expect(again.result).toBe("published");
  });

  it("an unapproved item never reaches Instagram, even with a live publisher", async () => {
    const { db, date } = await setupDay();
    const ig = fakeInstagram();
    await expect(publishItem(db, `${date}:poster`, "instagram", { now: beforeExpiry(date), publisher: new InstagramPublisher(ig.client, fakeMedia, fastPoll) })).rejects.toThrow(NotApprovedError);
    expect(ig.calls).toEqual([]);
  });

  it("a platform with no live publisher is skipped, not failed", async () => {
    const { db, date } = await setupDay();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const ig = fakeInstagram();
    const pub = new InstagramPublisher(ig.client, fakeMedia, fastPoll);
    const res = await publishDay(db, date, { now: beforeExpiry(date), publisherFor: (p) => (p === "instagram" ? pub : publisherFor(p, "live")) });
    expect(res.find((r) => r.platform === "youtube")).toMatchObject({ result: "skipped", detail: expect.stringContaining("npm run publish") });
    expect(res.find((r) => r.platform === "instagram" && r.itemId.endsWith("reel"))!.result).toBe("published");
  });
});

describe("temporary media link", () => {
  it("serves only the given files, under a random path, with the right type", async () => {
    const dir = mkdtempSync(join(tmpdir(), "media-"));
    writeFileSync(join(dir, "poster-1.jpg"), "jpeg-bytes");
    writeFileSync(join(dir, "secret.txt"), "nope");
    const s = await serveFiles([join(dir, "poster-1.jpg")]);
    const base = `http://127.0.0.1:${s.port}`;
    try {
      const ok = await fetch(base + s.path(join(dir, "poster-1.jpg")));
      expect(ok.status).toBe(200);
      expect(ok.headers.get("content-type")).toBe("image/jpeg");
      expect(await ok.text()).toBe("jpeg-bytes");
      expect((await fetch(`${base}/${s.token}/secret.txt`)).status).toBe(404);
      expect((await fetch(`${base}/${"0".repeat(32)}/poster-1.jpg`)).status).toBe(404);
      expect((await fetch(`${base}/poster-1.jpg`)).status).toBe(404);
    } finally {
      s.server.close();
    }
    await expect(serveFiles([join(dir, "secret.txt")])).rejects.toThrow(/Only JPEG and MP4/);
  });

  it("reads the trycloudflare link from cloudflared and closes everything", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-"));
    writeFileSync(join(dir, "reel.mp4"), "mp4");
    const bin = join(dir, "cloudflared");
    writeFileSync(bin, `#!/bin/sh\necho "INF |  https://quiet-river-moon.trycloudflare.com  |" 1>&2\necho "INF Registered tunnel connection connIndex=0 protocol=http2" 1>&2\nsleep 30\n`);
    chmodSync(bin, 0o755);
    const host = await openMediaHost([join(dir, "reel.mp4")], { bin, skipProbe: true });
    expect(host.url(join(dir, "reel.mp4"))).toMatch(/^https:\/\/quiet-river-moon\.trycloudflare\.com\/[a-f0-9]{32}\/reel\.mp4$/);
    await host.close();
  });

  it("uses http2 and waits for cloudflared to connect before handing out the link", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-"));
    writeFileSync(join(dir, "a.jpg"), "x");
    const bin = join(dir, "cloudflared");
    const args = join(dir, "args");
    writeFileSync(bin, `#!/bin/sh\necho "$@" > ${args}\necho "INF |  https://slow-lake.trycloudflare.com  |" 1>&2\nsleep 1\necho "INF Registered tunnel connection" 1>&2\nsleep 30\n`);
    chmodSync(bin, 0o755);
    const t0 = Date.now();
    const host = await openMediaHost([join(dir, "a.jpg")], { bin, skipProbe: true });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(900);
    expect(readFileSync(args, "utf8")).toMatch(/--protocol http2/);
    await host.close();
  });

  it("still tries the link if cloudflared never reports a connection", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-"));
    writeFileSync(join(dir, "a.jpg"), "x");
    const bin = join(dir, "cloudflared");
    writeFileSync(bin, `#!/bin/sh\necho "INF |  https://quiet-lake.trycloudflare.com  |" 1>&2\nsleep 30\n`);
    chmodSync(bin, 0o755);
    const host = await openMediaHost([join(dir, "a.jpg")], { bin, skipProbe: true, timeoutMs: 300 });
    expect(host.url(join(dir, "a.jpg"))).toMatch(/^https:\/\/quiet-lake\.trycloudflare\.com\//);
    await host.close();
  });

  it("explains how to install cloudflared when it's missing", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cf-"));
    writeFileSync(join(dir, "a.jpg"), "x");
    await expect(openMediaHost([join(dir, "a.jpg")], { bin: "/nonexistent/cloudflared", skipProbe: true })).rejects.toThrow(/brew install cloudflared/);
  });
});

describe("Meta login setups", () => {
  const capture = () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      if (url.includes("assigned_instagram_accounts")) return new Response(JSON.stringify({ data: [{ id: "1784", username: "lemmetype_global" }] }));
      return new Response(JSON.stringify({ user_id: 1784, username: "lemmetype_global" }));
    }) as typeof fetch;
    return { urls, fetchImpl };
  };

  it("uses graph.facebook.com and assigned_instagram_accounts for Unified login (the default)", async () => {
    const c = capture();
    const ig = new InstagramClient({ token: TOKEN, userId: "", fetchImpl: c.fetchImpl });
    expect(await ig.accounts()).toEqual([{ id: "1784", username: "lemmetype_global" }]);
    expect(c.urls[0]).toMatch(/^https:\/\/graph\.facebook\.com\/v26\.0\/me\/assigned_instagram_accounts\?fields=id%2Cusername$/);
    expect(() => ig.userId).toThrow(/IG_BUSINESS_ACCOUNT_ID/);
  });

  it("uses graph.instagram.com for the older Instagram login", async () => {
    const c = capture();
    const ig = new InstagramClient({ token: TOKEN, userId: "1784", login: "instagram", fetchImpl: c.fetchImpl });
    expect(await ig.accounts()).toEqual([{ id: "1784", username: "lemmetype_global" }]);
    expect(c.urls[0]).toMatch(/^https:\/\/graph\.instagram\.com\/v26\.0\/me\?/);
  });
});
