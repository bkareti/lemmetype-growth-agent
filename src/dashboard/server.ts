/**
 * Local approval page. Listens on 127.0.0.1 only; no login because nothing outside this laptop
 * can reach it. Every POST needs the per-run CSRF token and a localhost Host/Origin.
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { join, resolve } from "node:path";
import { approve, DecisionError, editCaption, itemsForDate, latestDates, packageFor, reject, type Item } from "../approval/store.js";
import { recordRun, type DB } from "../db/db.js";
import { log } from "../log.js";
import { publishDay } from "../publish/publish.js";
import { DryRunPublisher } from "../publish/publishers.js";
import { liveLinks, livePlatforms, pendingLiveTargets, platformName, postApprovedNow, postingEnabled, type PostNow } from "../publish/live.js";
import { todayIst } from "../time.js";
import { scenePrompts } from "../story/scene-prompts.js";
import { findClips, stitchStory } from "../story/story.js";
import { Story } from "../story/schema.js";
import { exec } from "node:child_process";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MEDIA = /^(poster-\d{1,2}\.jpg|reel\.mp4|story\.mp4|(reel|story)-cover\.jpg)$/;
const ITEM = /^(\d{4}-\d{2}-\d{2}):(poster|reel|article)$/;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function createDashboard(db: DB, opts: { port: number; now?: () => Date; postNow?: PostNow; stitch?: (db: DB, date: string) => Promise<void> }) {
  const csrf = randomBytes(24).toString("hex");
  const now = opts.now ?? (() => new Date());
  const postNow = opts.postNow ?? postApprovedNow;
  const stitch = opts.stitch ?? ((d: DB, date: string) => stitchStory(d, date).then(() => undefined));
  // Joining story clips runs in the background too (it renders a video).
  const stitching = new Map<string, Promise<void>>();
  const stitchResult = new Map<string, string>();
  // Live posts run in the background so the page answers at once; it refreshes until they finish.
  const posting = new Map<string, Promise<void>>();
  const postResult = new Map<string, string>();
  const names = (ps: string[]) => ps.map((x) => platformName(x as never)).join(" and ");

  function startPosting(id: string): string {
    const targets = pendingLiveTargets(db, id);
    if (!targets.length) return "";
    if (posting.has(id)) return `Already posting ${id.slice(11)}.`;
    postResult.delete(id);
    const job = postNow(db, id)
      .then((rs) => {
        const bad = rs.filter((r) => r.result === "failed");
        postResult.set(id, bad.length ? `Couldn't post to ${names(bad.map((r) => r.platform))}: ${bad.map((r) => r.detail).join("; ")}` : `Posted to ${names(rs.map((r) => r.platform))}.`);
      })
      .catch((e) => void postResult.set(id, `Couldn't post: ${(e as Error).message}`))
      .finally(() => posting.delete(id));
    posting.set(id, job);
    return `Posting ${id.slice(11)} to ${names(targets)}… this page refreshes until it's done.`;
  }
  const allowedHosts = new Set([`127.0.0.1:${opts.port}`, `localhost:${opts.port}`]);

  const server: Server = createServer(async (req, res) => {
    try {
      if (!allowedHosts.has(req.headers.host ?? "")) return send(res, 421, "Wrong host");
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
      if (req.method === "GET") return handleGet(url, req, res);
      if (req.method === "POST") {
        const origin = req.headers.origin;
        if (origin && !allowedHosts.has(origin.replace(/^https?:\/\//, ""))) return send(res, 403, "Bad origin");
        const form = new URLSearchParams(await readBody(req));
        const token = Buffer.from(form.get("csrf") ?? "");
        if (token.length !== csrf.length || !timingSafeEqual(token, Buffer.from(csrf))) return send(res, 403, "Bad form token. Reload the page.");
        return handlePost(url, form, res);
      }
      send(res, 405, "Method not allowed");
    } catch (e) {
      log.error("dashboard error", { error: (e as Error).message });
      send(res, 500, "Something went wrong; see the terminal.");
    }
  });

  function handleGet(url: URL, req: IncomingMessage, res: ServerResponse) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length === 0) {
      const dates = latestDates(db, 14);
      const date = dates.includes(todayIst(now())) ? todayIst(now()) : dates[0];
      if (!date) return html(res, page("Nothing to review", `<main class="wrap"><div class="card"><h2>Nothing to review yet</h2><p>Run <code>npm run daily</code> to make today's package.</p></div></main>`));
      res.writeHead(302, { location: `/day/${date}` }).end();
      return;
    }
    if (parts[0] === "day" && DATE.test(parts[1] ?? "")) return html(res, dayPage(parts[1], url.searchParams.get("msg")));
    if (url.pathname === "/static/logo.png") return serveFile(resolve("public/logo.png"), req, res);
    if (parts[0] === "media" && DATE.test(parts[1] ?? "") && MEDIA.test(parts[2] ?? "")) {
      const pkg = packageFor(db, parts[1]);
      const file = pkg && join(pkg.dir, parts[2]);
      if (!file || !existsSync(file)) return send(res, 404, "Not found");
      return serveFile(file, req, res);
    }
    send(res, 404, "Not found");
  }

  async function handlePost(url: URL, form: URLSearchParams, res: ServerResponse) {
    const parts = url.pathname.split("/").filter(Boolean);
    let date: string | undefined;
    let msg = "";
    try {
      if (parts[0] === "item" && ITEM.test(parts[1] ?? "")) {
        const id = parts[1];
        date = id.slice(0, 10);
        const action = parts[2];
        if (action === "approve") {
          approve(db, id, "dashboard", now());
          msg = startPosting(id);
        } else if (action === "post") {
          msg = startPosting(id) || "Nothing left to post for this item.";
        } else if (action === "reject") reject(db, id, "dashboard", form.get("reason") || undefined, now());
        else if (action === "edit") {
          editCaption(db, id, { caption: form.get("caption") ?? "", youtube: form.get("youtube") }, "dashboard", now());
          msg = "Saved. Edited items need approving again.";
        } else return send(res, 404, "Not found");
        msg ||= `${action === "approve" ? "Approved" : "Rejected"} ${id.slice(11)}.`;
      } else if (parts[0] === "day" && DATE.test(parts[1] ?? "") && parts[2] === "story" && (parts[3] === "join" || parts[3] === "open")) {
        date = parts[1];
        const pkg = packageFor(db, date);
        const folder = pkg && join(pkg.dir, "story", "clips");
        if (!pkg || !folder || !existsSync(folder)) msg = "No story for this day.";
        else if (parts[3] === "open") {
          // Opens the clips folder in Finder so the downloaded clips can be dropped in.
          if (process.platform === "darwin") exec(`open ${JSON.stringify(folder)}`, () => {});
          msg = `Clips folder: ${folder}`;
        } else if (stitching.has(date)) msg = "Already joining the clips…";
        else {
          stitchResult.delete(date);
          const job = stitch(db, date)
            .then(() => void stitchResult.set(date!, "Story video is ready. Review it above and approve to post."))
            .catch((e) => void stitchResult.set(date!, `Couldn't join the clips: ${(e as Error).message}`))
            .finally(() => stitching.delete(date!));
          stitching.set(date, job);
          msg = "Joining the clips… this page refreshes until it's done (about a minute).";
        }
      } else if (parts[0] === "day" && DATE.test(parts[1] ?? "") && parts[2] === "publish") {
        date = parts[1];
        // The page only ever test-runs. Real posting happens only from `npm run publish` with PUBLISH_MODE=live and a typed "yes".
        const results = await recordRun(db, "test-run(dashboard)", () => publishDay(db, date!, { now: now(), publisherFor: () => new DryRunPublisher() }));
        const label = (r: string) => (r === "published" || r === "already" ? "ready (test only)" : r);
        const lines = results.map((r) => `${r.itemId.slice(11)} → ${r.platform}: ${label(r.result)}${r.detail ? ` (${r.detail})` : ""}`).join(" · ");
        msg = `TEST RUN ONLY: nothing was posted to Instagram or YouTube. ${lines || "Nothing approved yet."}`;
      } else return send(res, 404, "Not found");
    } catch (e) {
      if (!(e instanceof DecisionError) && (e as Error).name !== "LiveNotBuiltError") throw e;
      msg = (e as Error).message;
    }
    // Come back to the card that was clicked, not the top of the page.
    const anchor = parts[0] === "item" ? `#${parts[1].replace(/[^a-z0-9-]/gi, "-")}` : parts[2] === "story" ? "#story-kit" : "#top";
    res.writeHead(303, { location: `/day/${date}?msg=${encodeURIComponent(msg)}${anchor}` }).end();
  }

  function dayPage(date: string, msg: string | null) {
    const pkg = packageFor(db, date);
    if (!pkg) return page("Not found", `<main class="wrap"><p>No package for ${esc(date)}.</p></main>`);
    const p = pkg.json;
    const items = itemsForDate(db, date);
    const expired = now() > new Date(pkg.expires_at);
    const posts: any[] = db.prepare("SELECT p.* FROM posts p JOIN items i ON i.id=p.item_id WHERE i.date=? ORDER BY p.id").all(date);
    const count = (s: string) => items.filter((i) => i.status === s).length;
    const live = livePlatforms();
    const busy = items.some((i) => posting.has(i.id));
    const days = latestDates(db, 14)
      .slice()
      .reverse()
      .map((d) => `<a class="day${d === date ? " on" : ""}" href="/day/${d}"><span>${new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</span><b>${d.slice(8)}</b></a>`)
      .join("");
    const expiry = new Date(pkg.expires_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
    return page(
      `LemmeType · ${date}`,
      `<header class="top"><div class="wrap bar">
        <div class="brand"><img src="/static/logo.png" alt=""><span>LemmeType <em>Growth</em></span></div>
        <span class="mode ${live.length ? "live" : ""}">${live.length ? `Live: approving posts to ${names(live)}` : "Test mode: nothing is posted"}</span>
      </div><nav class="wrap days">${days}</nav></header>
      <main class="wrap">
      ${msg ? `<div class="toast">${esc(msg)}</div>` : ""}
      <section class="hero">
        <div>
          <p class="eyebrow">${esc(p.idea.pillarLabel)}${p.idea.language ? ` · ${esc(p.idea.language)} opener` : ""}</p>
          <h1>${new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}</h1>
          <p class="muted">${esc(p.idea.brief)}</p>
        </div>
        <div class="stats">
          <div><b>${count("approved") + count("published")}</b><span>approved</span></div>
          <div><b>${count("pending")}</b><span>to review</span></div>
          <div><b>${count("rejected")}</b><span>rejected</span></div>
        </div>
      </section>
      <p class="note">${expired ? "This day has ended. Its items can no longer be approved or published." : `Unapproved items expire ${esc(expiry)} IST · copy by ${esc(p.generatedBy)}`}</p>
      ${items.map((i) => itemCard(i, p, expired)).join("")}
      ${storyKit(date, pkg.dir, items.some((i) => i.kind === "story"), expired)}
      <section class="card">
        <details><summary><h2>Claims and the facts behind them</h2><span class="muted">${p.claims.length}</span></summary>
        <ul class="claims">${p.claims
          .map((c: any) => `<li><p>${esc(c.text)}</p>${c.factIds.map((f: string, k: number) => `<p class="fact"><code>${esc(f)}</code> ${esc(c.facts[k])}</p>`).join("")}</li>`)
          .join("")}</ul></details>
      </section>
      <section class="card publish">
        <div class="head"><h2>Posting</h2><span class="muted">${live.length ? `On for ${names(live)}` : "Off"}</span></div>
        ${
          live.length
            ? `<p class="muted">Approving a poster or reel posts it to ${names(live)} straight away. Each item goes out once. ${live.includes("youtube") ? "" : "YouTube isn't switched on, so reels go to Instagram only."}</p>`
            : `<p class="muted">Approving only records your decision. To post on approval, put <code>PUBLISH_MODE=live</code> and <code>LIVE_PLATFORMS=instagram</code> in <code>.env</code> and restart the page.</p>`
        }
        <form method="post" action="/day/${date}/publish">${tok()}<button class="secondary" ${expired ? "disabled" : ""}>Test run (checks files, posts nothing)</button></form>
        ${posts.length ? `<table><thead><tr><th>Item</th><th>Platform</th><th>Mode</th><th>Result</th><th>When (IST)</th></tr></thead><tbody>${posts
          .map(
            (x) =>
              `<tr><td>${esc(x.item_id.slice(11))}</td><td>${esc(x.platform)}</td><td>${x.mode === "live" ? "<b>Live</b>" : "Test only"}</td><td>${x.error ? `<span class="bad">${esc(x.error)}</span>` : x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">View post</a>` : x.mode === "live" ? `<code>${esc(x.platform_post_id)}</code>` : `<span class="muted">Not posted</span>`}</td><td>${esc(new Date(x.at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short" }))}</td></tr>`,
          )
          .join("")}</tbody></table>` : ""}
      </section>
      </main>`,
      busy || stitching.has(date) ? `/day/${date}${stitching.has(date) ? "#story-kit" : ""}` : undefined,
    );
  }

  /** The day's AI-character story: one prompt per clip with a Copy button, and the join step. */
  function storyKit(date: string, dir: string, hasItem: boolean, expired: boolean) {
    const file = join(dir, "story", "story.json");
    if (!existsSync(file)) return "";
    let story: Story;
    try {
      story = Story.parse(JSON.parse(readFileSync(file, "utf8")).story);
    } catch {
      return "";
    }
    const prompts = scenePrompts(story);
    const { missing } = findClips(dir, prompts.length);
    const have = prompts.length - missing.length;
    const busy = stitching.has(date);
    const result = stitchResult.get(date);
    const clipsDir = join(dir, "story", "clips");
    const cards = prompts
      .map(
        (pr, k) => `<div class="clip"><div class="head"><h3>Clip ${k + 1} of ${prompts.length}</h3>
          <span class="pill ${missing.includes(k + 1) ? "pending" : "approved"}">${missing.includes(k + 1) ? "not saved yet" : "saved"}</span>
          <button type="button" class="ghost copy" data-for="p${k}">Copy prompt</button></div>
          <p class="small">${esc(story.scenes[k].action)}${story.scenes[k].lines.map((l) => ` <b>${esc(story.characters.find((c) => c.id === l.who)?.name ?? l.who)}:</b> “${esc(l.line)}”`).join("")}</p>
          ${k > 0 ? `<p class="muted small">In Gemini, also attach a screenshot of the last frame of clip ${k} as the starting image.</p>` : ""}
          <textarea id="p${k}" rows="8" readonly>${esc(pr)}</textarea></div>`,
      )
      .join("");
    return `<section class="card story" id="story-kit">
      <details ${hasItem ? "" : "open"}><summary><h2>Story video · ${esc(story.title)}</h2><span class="muted">${have}/${prompts.length} clips</span></summary>
      <p class="muted">Make each clip in the Gemini app, in order: copy the prompt, generate, download it, and save it as <code>clip-1.mp4</code>, <code>clip-2.mp4</code>, … in <code>${esc(clipsDir)}</code>. Then press Join.</p>
      ${result ? `<p class="note">${esc(result)}</p>` : ""}
      ${cards}
      <div class="actions">
        <form method="post" action="/day/${date}/story/open">${tok()}<button class="ghost">Open clips folder</button></form>
        ${busy ? `<span class="pill posting">Joining clips…</span>` : `<form method="post" action="/day/${date}/story/join">${tok()}<button class="primary" ${missing.length || expired ? "disabled" : ""}>${hasItem ? "Join again" : "Join clips & add for approval"}</button></form>`}
      </div></details>
      <script>document.querySelectorAll("button.copy").forEach(b=>b.onclick=async()=>{const t=document.getElementById(b.dataset.for);try{await navigator.clipboard.writeText(t.value)}catch{t.select();document.execCommand("copy")}b.textContent="Copied ✓";setTimeout(()=>b.textContent="Copy prompt",1500)})</script>
    </section>`;
  }

  function itemCard(i: Item, p: any, expired: boolean) {
    const date = i.date;
    const links = liveLinks(db, i.id);
    const isPosting = posting.has(i.id);
    // Once anything went out live, the item can't be edited or rejected any more.
    const locked = expired || isPosting || links.some((l) => !l.error) || !["pending", "approved", "rejected"].includes(i.status);
    const liveTargets = (i.targets as string[]).filter((t) => livePlatforms().includes(t as never));
    const toPost = pendingLiveTargets(db, i.id);
    const title = i.kind === "poster" ? (p.items.poster.kind === "carousel" ? `Carousel · ${p.items.poster.files.length} slides` : "Poster") : i.kind === "reel" ? `Reel · ${p.items.reel.seconds}s` : i.kind === "story" ? `Story video · ${p.items.story?.seconds ?? "?"}s · AI characters` : "Blog article";
    const where = i.targets.length ? i.targets.map((t) => (t === "instagram" ? "Instagram" : "YouTube Shorts")).join(" + ") : "lemmetype.com (copy by hand)";
    let media = "";
    if (i.kind === "poster") media = `<div class="strip">${p.items.poster.files.map((f: string) => `<img src="/media/${date}/${esc(f)}" alt="${esc(f)}" loading="lazy">`).join("")}</div>`;
    if (i.kind === "reel")
      media = p.items.reel.file
        ? `<div class="phone"><video src="/media/${date}/reel.mp4#t=1" controls playsinline preload="metadata"></video></div><p class="muted small">${p.items.reel.music ? `♪ ${esc(p.items.reel.music.title)} · ${esc(p.items.reel.music.artist)}` : "No music yet"}</p>`
        : `<p class="muted">Reel not rendered (generated with --no-render).</p>`;
    if (i.kind === "story")
      media = `<div class="phone"><video src="/media/${date}/story.mp4#t=1" controls playsinline preload="metadata"></video></div><p class="muted small">Posted with the AI-generated label on Instagram and YouTube.</p>`;
    let body = "";
    if (i.kind === "article") {
      const file = join(packageFor(db, date)!.dir, "article.md");
      const md = existsSync(file) ? readFileSync(file, "utf8").replace(/^---[\s\S]*?---\s*/, "") : "";
      body = `<h3 class="article-title">${esc(p.copy.article.title)}</h3><p class="muted small">${p.items.article.words} words · approving marks it ready to copy to the website</p><details><summary class="link">Read the article ›</summary><div class="article-body">${esc(md)}</div></details>`;
    } else {
      body = `<form method="post" action="/item/${i.id}/edit" class="edit">${tok()}
          <label>Instagram caption<textarea name="caption" rows="9" maxlength="2200" ${locked ? "disabled" : ""}>${esc(i.caption)}</textarea></label>
          ${i.youtube !== null ? `<label>YouTube title (first line) and description<textarea name="youtube" rows="7" ${locked ? "disabled" : ""}>${esc(i.youtube)}</textarea></label>` : ""}
          ${locked ? "" : `<button class="ghost">Save edit</button><span class="muted small">Saving an edit sends it back for approval.</span>`}</form>`;
    }
    const approveLabel = liveTargets.length ? `Approve & post to ${names(liveTargets)}` : "Approve";
    const canRetry = !expired && !isPosting && ["approved", "published"].includes(i.status) && toPost.length > 0;
    const actions = isPosting
      ? `<div class="actions"><span class="pill posting">Posting to ${esc(names(toPost))}…</span></div>`
      : `<div class="actions">
        ${canRetry ? `<form method="post" action="/item/${i.id}/post">${tok()}<button class="primary">Post to ${esc(names(toPost))} now</button></form>` : ""}
        ${
          locked || canRetry
            ? ""
            : `<form method="post" action="/item/${i.id}/approve">${tok()}<button class="primary" ${i.status === "approved" ? "disabled" : ""}>${i.status === "approved" ? "✓ Approved" : esc(approveLabel)}</button></form>`
        }
        ${locked ? "" : `<form method="post" action="/item/${i.id}/reject" class="reject">${tok()}<input name="reason" placeholder="Reason (optional)" aria-label="Reason"><button class="danger" ${i.status === "rejected" ? "disabled" : ""}>Reject</button></form>`}
      </div>`;
    const result = postResult.get(i.id);
    const linkRow = links.length
      ? `<p class="small">${links.map((l) => (l.error ? `<span class="bad">${esc(platformName(l.platform))}: not posted (${esc(l.error)})</span>` : l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">View on ${esc(platformName(l.platform))} ›</a>` : `Posted to ${esc(platformName(l.platform))}`)).join(" · ")}</p>`
      : "";
    return `<section class="card item ${i.kind}" id="${i.id.replace(/[^a-z0-9-]/gi, "-")}">
      <div class="head"><h2>${esc(title)}</h2><span class="pill ${isPosting ? "posting" : i.status}">${isPosting ? "posting…" : esc(i.status)}</span></div>
      <p class="muted small">${esc(where)}${i.revision > 1 ? ` · edited (revision ${i.revision})` : ""}</p>
      ${result ? `<p class="note">${esc(result)}</p>` : ""}${linkRow}
      <div class="cols${i.kind === "article" ? " one" : ""}">${media ? `<div class="media">${media}</div>` : ""}<div class="text">${body}</div></div>
      ${actions.replace(/<div class="actions">\s*<\/div>/, "")}
    </section>`;
  }

  const tok = () => `<input type="hidden" name="csrf" value="${csrf}">`;
  /** Resolves when every background post has finished (used by tests and on shutdown). */
  const settled = async () => {
    while (posting.size) await Promise.all([...posting.values()]);
  };
  return { server, csrf, settled };
}

function page(title: string, body: string, refreshTo?: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${refreshTo ? `<meta http-equiv="refresh" content="4;url=${esc(refreshTo)}">` : ""}<title>${esc(title)}</title><link rel="icon" href="/static/logo.png"><style>
:root{--teal:#03A58D;--deep:#02705F;--ink:#0A1A17;--mint:#EEF5F3;--muted:#5E6E6A;--line:#E1EAE7;--card:#fff;--bg:#F6F9F8;--red:#C0392B}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:15px/1.55 -apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg)}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.88);backdrop-filter:saturate(1.6) blur(12px);border-bottom:1px solid var(--line)}
.bar{display:flex;align-items:center;justify-content:space-between;height:56px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;letter-spacing:-.01em}.brand img{width:28px;height:28px;border-radius:7px}.brand em{font-style:normal;color:var(--teal);font-weight:600}
.mode{font-size:12px;font-weight:600;padding:4px 10px;border-radius:99px;background:var(--mint);color:var(--deep)}.mode.live{background:#FDECEA;color:var(--red)}
.days{display:flex;gap:6px;overflow-x:auto;padding-bottom:10px;scrollbar-width:none}
.day{display:flex;flex-direction:column;align-items:center;min-width:48px;padding:6px 8px;border-radius:10px;text-decoration:none;color:var(--muted);font-size:11px;line-height:1.2}
.day b{font-size:16px;color:var(--ink)}.day:hover{background:var(--mint)}.day.on{background:var(--ink);color:#cfe}.day.on b{color:#fff}
main.wrap{padding-top:28px;padding-bottom:60px}
.toast{background:var(--ink);color:#fff;padding:10px 14px;border-radius:10px;margin-bottom:18px;font-size:14px}
.hero{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;margin-bottom:6px}
.eyebrow{margin:0;color:var(--teal);font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.06em}
h1{font-size:30px;line-height:1.15;margin:4px 0 6px;letter-spacing:-.02em}h2{font-size:17px;margin:0;letter-spacing:-.01em}h3{margin:0 0 4px}
.stats{display:flex;gap:8px}.stats div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 14px;text-align:center;min-width:84px}
.stats b{display:block;font-size:22px}.stats span{font-size:12px;color:var(--muted)}
.note{color:var(--muted);font-size:13px;margin:8px 0 18px}
.story .clip{border-top:1px solid var(--line);padding:14px 0}.story .clip .head{display:flex;align-items:center;gap:10px}.story .clip h3{font-size:15px;flex:1}.story textarea{width:100%;font:12px/1.5 ui-monospace,Menlo,monospace;background:var(--mint);border:1px solid var(--line);border-radius:10px;padding:10px}
.muted{color:var(--muted)}.small{font-size:13px;margin:4px 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin:0 0 16px}
.head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.pill{font-size:12px;font-weight:600;padding:3px 10px;border-radius:99px;background:#FFF4D6;color:#8A6100;text-transform:capitalize}
.pill::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;margin-right:6px;vertical-align:middle}
.approved,.published{background:#DDF4EE!important;color:var(--deep)!important}.rejected,.failed{background:#FDECEA!important;color:var(--red)!important}.expired{background:#EEE!important;color:#777!important}
.cols{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:20px;margin-top:14px}.cols.one{grid-template-columns:1fr}
.reel .cols{grid-template-columns:260px minmax(0,1fr)}
.strip{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:4px}.strip img{height:300px;border-radius:10px;scroll-snap-align:start;border:1px solid var(--line)}
.phone{background:#000;border-radius:18px;padding:6px;width:100%;max-width:250px}.phone video{width:100%;border-radius:13px;display:block}
label{display:block;font-size:12px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:12px}
textarea,input{display:block;width:100%;font:15px/1.5 inherit;font-family:inherit;color:var(--ink);padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#FBFDFC;margin-top:6px;text-transform:none;letter-spacing:0;font-weight:400;resize:vertical}
textarea:focus,input:focus{outline:2px solid var(--teal);outline-offset:-1px;background:#fff}
textarea:disabled{color:var(--muted)}
button{font:inherit;font-weight:600;font-size:14px;border:0;border-radius:10px;padding:10px 18px;cursor:pointer;white-space:nowrap}
.primary{background:var(--teal);color:#fff}.primary:hover{background:var(--deep)}
.pill.posting{background:#FFF4D6!important;color:#8A5A00!important}
.secondary{background:#fff;color:var(--deep);border:1px solid var(--line)}.secondary:hover{background:var(--mint)}
pre.cmd{background:#0A1A17;color:#E6FFF8;padding:12px 14px;border-radius:10px;font-size:13px;white-space:pre-wrap;word-break:break-all;margin:12px 0}
.ghost{background:transparent;color:var(--deep);border:1px solid var(--line);margin-right:10px}.ghost:hover{background:var(--mint)}
.danger{background:transparent;color:var(--red);border:1px solid #F3C9C4}.danger:hover{background:#FDECEA}
button:disabled{opacity:.45;cursor:default}
.actions{display:flex;gap:10px;align-items:center;justify-content:flex-end;border-top:1px solid var(--line);margin-top:18px;padding-top:16px;flex-wrap:wrap}
.reject{display:flex;gap:8px;align-items:center}.reject input{margin:0;width:200px;padding:9px 12px}
summary{cursor:pointer;display:flex;align-items:center;gap:10px;list-style:none}summary::-webkit-details-marker{display:none}
summary h2::after{content:" ›";color:var(--muted)}details[open] summary h2::after{content:" ⌄"}
.claims{list-style:none;padding:0;margin:14px 0 0}.claims li{padding:12px 0;border-top:1px solid var(--line)}.claims p{margin:0}
.fact{color:var(--muted);font-size:13px;margin-top:4px!important}code{font:12px ui-monospace,Menlo,monospace;background:var(--mint);color:var(--deep);padding:2px 6px;border-radius:6px}
.article-body{white-space:pre-wrap;background:var(--bg);padding:16px;border-radius:10px;margin-top:10px;max-height:420px;overflow:auto}
.article-title{font-size:18px}.link{color:var(--deep);font-weight:600;margin-top:6px}
.publish table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px}th{text-align:left;color:var(--muted);font-weight:600}td,th{padding:8px 6px;border-top:1px solid var(--line)}
.bad{color:var(--red)}a{color:var(--deep)}
@media (max-width:760px){.cols,.reel .cols{grid-template-columns:1fr}.strip img{height:240px}h1{font-size:24px}.actions{justify-content:stretch}.reject{flex:1}.reject input{width:100%}}
</style></head><body>${body}</body></html>`;
}

const html = (res: ServerResponse, body: string) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": "default-src 'self'; style-src 'unsafe-inline'; img-src 'self'; media-src 'self'" });
  res.end(body);
};
const send = (res: ServerResponse, code: number, text: string) => res.writeHead(code, { "content-type": "text/plain; charset=utf-8" }).end(text);

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    let s = "";
    req.on("data", (c) => {
      s += c;
      if (s.length > 100_000) req.destroy(new Error("Body too large"));
    });
    req.on("end", () => ok(s));
    req.on("error", fail);
  });
}

/** Serves a file with Range support (Safari won't play video without it). */
function serveFile(file: string, req: IncomingMessage, res: ServerResponse) {
  const size = statSync(file).size;
  const type = file.endsWith(".mp4") ? "video/mp4" : file.endsWith(".png") ? "image/png" : "image/jpeg";
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : size - Number(m[2]);
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start < 0) return res.writeHead(416, { "content-range": `bytes */${size}` }).end();
    res.writeHead(206, { "content-type": type, "content-length": end - start + 1, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes" });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "content-type": type, "content-length": size, "accept-ranges": "bytes" });
  createReadStream(file).pipe(res);
}
