import { describe, expect, it } from "vitest";
import { approve, editCaption, getItem } from "../src/approval/store";
import { NotApprovedError, publishItem } from "../src/publish/publish";
import { YouTubeClient, splitYoutubeText } from "../src/youtube/client";
import { accessTokenSource, consentUrl, signInOnce, SCOPES } from "../src/youtube/oauth";
import { YouTubePublisher } from "../src/youtube/publisher";
import { beforeExpiry, setupDay } from "./helpers";

/** Fake Google: token endpoint + resumable upload. Records every call. */
function fakeGoogle(opts: { tokenError?: string; uploadStatus?: number } = {}) {
  const calls: { method: string; url: string; headers: Record<string, string>; body?: any }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const headers = Object.fromEntries(Object.entries((init.headers as any) ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    calls.push({ method: init.method ?? "GET", url, headers, body: init.body });
    const json = (x: unknown, status = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(x), { status, headers: h });
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return opts.tokenError ? json({ error: opts.tokenError, error_description: "Token has been expired or revoked." }, 400) : json({ access_token: "ya29.fake", expires_in: 3600, refresh_token: "1//fake-refresh" });
    }
    if (url.includes("/upload/youtube/v3/videos?uploadType=resumable")) {
      if (opts.uploadStatus) return json({ error: { message: "quota", errors: [{ reason: "quotaExceeded" }] } }, opts.uploadStatus);
      return json({}, 200, { location: "https://youtube.googleapis.com/upload/session/abc" });
    }
    if (url === "https://youtube.googleapis.com/upload/session/abc") return json({ id: "dQw4w9WgXcQ", status: { privacyStatus: "unlisted" } });
    if (url.includes("/channels?")) return json({ items: [{ id: "UC1", snippet: { title: "LemmeType" } }] });
    return json({ error: { message: "unexpected" } }, 404);
  }) as typeof fetch;
  const token = accessTokenSource({ clientId: "cid", clientSecret: "secret", refreshToken: "1//r", fetchImpl });
  return { calls, client: new YouTubeClient(token, fetchImpl), fetchImpl };
}

describe("YouTube Shorts publisher", () => {
  it("uploads the approved reel with the approved title/description, labels, and logs the Shorts link", async () => {
    const { db, date } = await setupDay();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const g = fakeGoogle();
    const r = await publishItem(db, `${date}:reel`, "youtube", { now: beforeExpiry(date), publisher: new YouTubePublisher(g.client, "unlisted") });
    expect(r).toMatchObject({ result: "published", postId: "dQw4w9WgXcQ" });
    const start = g.calls.find((c) => c.url.includes("uploadType=resumable"))!;
    expect(start.headers.authorization).toBe("Bearer ya29.fake");
    expect(start.headers["x-upload-content-type"]).toBe("video/mp4");
    const meta = JSON.parse(start.body);
    const approvedText = getItem(db, `${date}:reel`)!.youtube!;
    expect(meta.snippet.title).toBe(approvedText.split("\n")[0]);
    expect(meta.snippet.description).toContain("apps.apple.com");
    expect(meta.status).toEqual({ privacyStatus: "unlisted", selfDeclaredMadeForKids: false, containsSyntheticMedia: false });
    expect(g.calls.find((c) => c.method === "PUT")!.url).toBe("https://youtube.googleapis.com/upload/session/abc");
    const row: any = db.prepare("SELECT * FROM posts WHERE platform='youtube'").get();
    expect(row).toMatchObject({ mode: "live", url: "https://www.youtube.com/shorts/dQw4w9WgXcQ" });
    expect(g.calls.every((c) => !c.url.includes("1//r") && !c.url.includes("secret"))).toBe(true);
  });

  it("an unapproved or edited-after-approval reel never reaches YouTube", async () => {
    const { db, date } = await setupDay();
    const g = fakeGoogle();
    const pub = new YouTubePublisher(g.client);
    await expect(publishItem(db, `${date}:reel`, "youtube", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(NotApprovedError);
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const it = getItem(db, `${date}:reel`)!;
    editCaption(db, it.id, { caption: it.caption, youtube: "Changed title\nnew description" }, "test", beforeExpiry(date));
    await expect(publishItem(db, `${date}:reel`, "youtube", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(NotApprovedError);
    expect(g.calls).toEqual([]);
  });

  it("records upload failures (e.g. quota) so the next run can retry", async () => {
    const { db, date } = await setupDay();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const r = await publishItem(db, `${date}:reel`, "youtube", { now: beforeExpiry(date), publisher: new YouTubePublisher(fakeGoogle({ uploadStatus: 403 }).client) });
    expect(r).toMatchObject({ result: "failed" });
    expect(r.detail).toContain("quotaExceeded");
  });

  it("explains an expired refresh token (7-day Testing mode)", async () => {
    const g = fakeGoogle({ tokenError: "invalid_grant" });
    await expect(g.client.myChannel()).rejects.toThrow(/Production/);
  });

  it("enforces YouTube's title and description rules", () => {
    expect(splitYoutubeText("Title #Shorts\n\nBody").errors).toEqual([]);
    expect(splitYoutubeText("x".repeat(101) + "\nb").errors[0]).toMatch(/max 100/);
    expect(splitYoutubeText("A <b> title\nb").errors[0]).toMatch(/< or >/);
  });
});

describe("Google sign-in helper", () => {
  it("asks for offline access with PKCE and only the YouTube scopes", () => {
    const u = new URL(consentUrl("cid", "http://127.0.0.1:5555", "st", "chal"));
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("scope")!.split(" ")).toEqual(SCOPES);
    expect(SCOPES.every((s) => s.startsWith("https://www.googleapis.com/auth/youtube"))).toBe(true);
  });

  it("catches the redirect on 127.0.0.1 and returns the refresh token", async () => {
    const g = fakeGoogle();
    const token = await signInOnce({ clientId: "cid", clientSecret: "secret", fetchImpl: g.fetchImpl }, (url) => {
      const u = new URL(url);
      // Simulate the browser coming back from Google.
      setTimeout(() => fetch(`${u.searchParams.get("redirect_uri")}/?code=4/abc&state=${u.searchParams.get("state")}`), 10);
    });
    expect(token).toBe("1//fake-refresh");
    const exchange = g.calls.find((c) => c.url.startsWith("https://oauth2.googleapis.com/token"))!;
    const body = new URLSearchParams(String(exchange.body));
    expect(body.get("code")).toBe("4/abc");
    expect(body.get("code_verifier")!.length).toBeGreaterThan(40);
  });

  it("ignores a redirect with the wrong state", async () => {
    const g = fakeGoogle();
    const p = signInOnce({ clientId: "cid", clientSecret: "secret", fetchImpl: g.fetchImpl }, (url) => {
      const u = new URL(url);
      const back = u.searchParams.get("redirect_uri");
      setTimeout(async () => {
        await fetch(`${back}/?code=evil&state=wrong`);
        await fetch(`${back}/?code=good&state=${u.searchParams.get("state")}`);
      }, 10);
    });
    await p;
    expect(new URLSearchParams(String(g.calls[0].body)).get("code")).toBe("good");
  });
});
