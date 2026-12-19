import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { getItem } from "../src/approval/store";
import { createDashboard } from "../src/dashboard/server";
import { pendingLiveTargets, type PostNow } from "../src/publish/live";
import { publishItem } from "../src/publish/publish";
import type { Publisher } from "../src/publish/publishers";
import { beforeExpiry, setupDay } from "./helpers";

let close: (() => void) | undefined;
afterEach(() => close?.());

async function start(postNow?: PostNow) {
  const day = await setupDay();
  // Port must be known before createDashboard (it's part of the Host allow-list), so pick one.
  const port = 40000 + Math.floor(Math.random() * 20000);
  const { server, csrf, settled } = createDashboard(day.db, { port, now: () => beforeExpiry(day.date), postNow });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  close = () => server.close();
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, form: Record<string, string>, headers: Record<string, string> = {}) =>
    fetch(base + path, { method: "POST", body: new URLSearchParams(form), headers, redirect: "manual" });
  return { ...day, base, csrf, post, settled };
}

describe("approval page", () => {
  it("shows the day with media and the three items", async () => {
    const { base, date } = await start();
    const html = await (await fetch(`${base}/day/${date}`)).text();
    expect(html).toContain(`/media/${date}/poster-1.jpg`);
    expect(html).toContain(`/media/${date}/reel.mp4`);
    expect(html.match(/class="pill pending"/g)).toHaveLength(3);
    expect(html).toContain("Claims and the facts behind them");
  });

  it("approves, edits and rejects through the forms", async () => {
    const { db, date, csrf, post } = await start();
    const res = await post(`/item/${date}:poster/approve`, { csrf });
    expect(res.status).toBe(303);
    expect(getItem(db, `${date}:poster`)!.status).toBe("approved");
    await post(`/item/${date}:poster/edit`, { csrf, caption: "Edited" });
    expect(getItem(db, `${date}:poster`)).toMatchObject({ status: "pending", caption: "Edited", revision: 2 });
    await post(`/item/${date}:reel/reject`, { csrf, reason: "music too loud" });
    expect(getItem(db, `${date}:reel`)!.status).toBe("rejected");
  });

  it("refuses a POST without the form token, and from another origin", async () => {
    const { db, date, csrf, post } = await start();
    expect((await post(`/item/${date}:poster/approve`, {})).status).toBe(403);
    expect((await post(`/item/${date}:poster/approve`, { csrf: "x".repeat(48) })).status).toBe(403);
    expect((await post(`/item/${date}:poster/approve`, { csrf }, { origin: "https://evil.example" })).status).toBe(403);
    expect(getItem(db, `${date}:poster`)!.status).toBe("pending");
  });

  it("refuses other Host headers (DNS rebinding) and odd media paths", async () => {
    const { base, date } = await start();
    const http = await import("node:http");
    const status = await new Promise<number>((ok) =>
      http.get(`${base}/day/${date}`, { headers: { host: "evil.example" } }, (r) => ok(r.statusCode!)),
    );
    expect(status).toBe(421);
    expect((await fetch(`${base}/media/${date}/package.json`)).status).toBe(404);
    expect((await fetch(`${base}/media/${date}/..%2F..%2Fagent.db`)).status).toBe(404);
  });

  it("serves video with byte ranges", async () => {
    const { base, date } = await start();
    const r = await fetch(`${base}/media/${date}/reel.mp4`, { headers: { range: "bytes=0-1" } });
    expect(r.status).toBe(206);
    expect(await r.text()).toBe("mp");
  });

  it("the publish button sends only approved items (dry run)", async () => {
    const { db, date, csrf, post } = await start();
    await post(`/item/${date}:poster/approve`, { csrf });
    const res = await post(`/day/${date}/publish`, { csrf });
    const loc = decodeURIComponent(res.headers.get("location")!);
    expect(loc).toContain("TEST RUN ONLY: nothing was posted");
    expect(loc).toContain("poster → instagram: ready (test only)");
    const rows: any[] = db.prepare("SELECT platform, mode FROM posts").all();
    expect(rows).toEqual([{ platform: "instagram", mode: "dry-run" }]);
  });

  describe("posting on approval", () => {
    const fakeIg: Publisher = { mode: "live", publish: async (r) => ({ platformPostId: `ig-${r.item.id}`, url: "https://www.instagram.com/p/abc/" }) };
    // Same path as the real one: publishItem, with a fake Instagram publisher.
    // Posts as if it were the morning of that day, so the test never depends on today's date.
    const fakePostNow: PostNow = async (db, id) => Promise.all(pendingLiveTargets(db, id).map((p) => publishItem(db, id, p, { publisher: fakeIg, now: new Date(`${id.slice(0, 10)}T06:00:00Z`) })));
    const withEnv = async (env: Record<string, string>, fn: () => Promise<void>) => {
      Object.assign(process.env, env);
      try {
        await fn();
      } finally {
        for (const k of Object.keys(env)) delete process.env[k];
      }
    };

    it("approving posts right away to the platforms that are switched on", () =>
      withEnv({ PUBLISH_MODE: "live", LIVE_PLATFORMS: "instagram" }, async () => {
        const calls: string[] = [];
        const { db, date, csrf, post, settled, base } = await start(async (d, id) => (calls.push(id), fakePostNow(d, id)));
        const html = await (await fetch(`${base}/day/${date}`)).text();
        expect(html).toMatch(/Approve &(amp|#38); post to Instagram/);
        await post(`/item/${date}:poster/approve`, { csrf });
        await post(`/item/${date}:article/approve`, { csrf });
        await settled();
        expect(calls).toEqual([`${date}:poster`]);
        const rows: any[] = db.prepare("SELECT item_id, platform, mode FROM posts").all();
        expect(rows).toEqual([{ item_id: `${date}:poster`, platform: "instagram", mode: "live" }]);
        expect(getItem(db, `${date}:poster`)!.status).toBe("published");
        const after = await (await fetch(`${base}/day/${date}`)).text();
        expect(after).toContain("View on Instagram");
      }));

    it("a reel goes to Instagram only while YouTube is off, and can't be edited after", () =>
      withEnv({ PUBLISH_MODE: "live", LIVE_PLATFORMS: "instagram" }, async () => {
        const { db, date, csrf, post, settled } = await start(fakePostNow);
        await post(`/item/${date}:reel/approve`, { csrf });
        await settled();
        expect(db.prepare("SELECT platform FROM posts WHERE mode='live'").all()).toEqual([{ platform: "instagram" }]);
        await post(`/item/${date}:reel/edit`, { csrf, caption: "changed" });
        expect(getItem(db, `${date}:reel`)!.caption).not.toBe("changed");
      }));

    it("does not post anything when posting is off", async () => {
      const calls: string[] = [];
      const { db, date, csrf, post, settled } = await start(async (d, id) => (calls.push(id), fakePostNow(d, id)));
      await post(`/item/${date}:poster/approve`, { csrf });
      await settled();
      expect(calls).toEqual([]);
      expect(getItem(db, `${date}:poster`)!.status).toBe("approved");
    });

    it("the test run never posts live, even when posting is on", () =>
      withEnv({ PUBLISH_MODE: "live" }, async () => {
        const { db, date, csrf, post, settled } = await start(async () => []);
        await post(`/item/${date}:poster/approve`, { csrf });
        await settled();
        await post(`/day/${date}/publish`, { csrf });
        expect(db.prepare("SELECT mode FROM posts").all()).toEqual([{ mode: "dry-run" }]);
      }));
  });
});
