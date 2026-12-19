import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { approve, getItem, itemsForDate } from "../src/approval/store";
import { loadFacts } from "../src/facts";
import { describeRequest } from "../src/publish/publishers";
import { scenePrompts } from "../src/story/scene-prompts";
import { Story } from "../src/story/schema";
import { pickSituation, SITUATIONS } from "../src/story/situations";
import { findClips, stitchStory, writeStoryKit } from "../src/story/story";
import { validateStory } from "../src/story/validate";
import { FixtureStoryWriter } from "../src/story/writer";
import { beforeExpiry, setupDay } from "./helpers";

const fixture = () => Story.parse(JSON.parse(readFileSync("fixtures/story/default.json", "utf8")));

describe("story video", () => {
  it("the example story passes every check", () => {
    expect(validateStory(fixture(), loadFacts())).toEqual({ ok: true, errors: [] });
  });

  it("rejects lines that can't fit in 8 seconds, cut-off sentences, fake results and a missing AI note", () => {
    const s = fixture();
    s.scenes[0].lines = [{ who: "A", line: "This app saved me two hours a day and honestly it changed my life completely, you should get it" }];
    s.scenes[1].lines = [{ who: "B", line: "So what you do is..." }];
    s.caption.text = "Link in bio.";
    const { errors } = validateStory(s, loadFacts());
    expect(errors.join("\n")).toMatch(/spoken words/);
    expect(errors.join("\n")).toMatch(/finished sentence/);
    expect(errors.join("\n")).toMatch(/result or time-saved/);
    expect(errors.join("\n")).toMatch(/AI-generated/);
  });

  it("repeats the same characters and setting in every clip prompt", () => {
    const s = fixture();
    const ps = scenePrompts(s);
    expect(ps).toHaveLength(s.scenes.length);
    for (const p of ps) {
      for (const c of s.characters) expect(p).toContain(c.look);
      expect(p).toContain(s.setting);
      expect(p).toMatch(/No subtitles/);
    }
    expect(ps[1]).toContain(s.scenes[0].endsOn);
  });

  it("never picks the same situation two days running", () => {
    for (let d = 1; d <= 28; d++) {
      const date = `2026-12-${String(d).padStart(2, "0")}`;
      const prev = pickSituation(`2026-12-${String(d - 1 || 1).padStart(2, "0")}`, null).id;
      expect(pickSituation(date, prev).id).not.toBe(prev);
    }
    expect(new Set(SITUATIONS.map((s) => s.id)).size).toBe(SITUATIONS.length);
  });

  it("writes the prompts, then stitches the clips into an AI-labelled item for approval", async () => {
    const { db, dir, date, root } = await setupDay();
    await writeStoryKit({ date, dir, writer: new FixtureStoryWriter(), facts: loadFacts(), outbox: join(root, "outbox") });
    expect(readFileSync(join(dir, "story", "prompts.md"), "utf8")).toMatch(/## Clip 4/);
    await expect(stitchStory(db, date)).rejects.toThrow(/Missing clip 1, 2, 3, 4/);

    mkdirSync(join(dir, "story", "clips"), { recursive: true });
    for (const n of [1, 2, 3, 4]) writeFileSync(join(dir, "story", "clips", n === 2 ? "Clip_2.MOV" : `clip-${n}.mp4`), "x");
    expect(findClips(dir, 4).missing).toEqual([]);
    let rendered: any;
    await stitchStory(db, date, {
      render: async (_d, clips, hook, out, cover) => {
        rendered = { clips, hook };
        writeFileSync(out, "mp4");
        writeFileSync(cover, "jpg");
        return { seconds: 32 };
      },
    });
    expect(rendered.clips[2].lines[0]).toMatch(/^Karthik: /);
    const item = getItem(db, `${date}:story`)!;
    expect(item.status).toBe("pending");
    expect(item.caption).toMatch(/Characters are AI-generated/);
    expect(itemsForDate(db, date).map((i) => i.kind)).toEqual(["poster", "reel", "story", "article"]);

    approve(db, item.id, "test", beforeExpiry(date));
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    expect(describeRequest({ item: getItem(db, item.id)!, platform: "instagram", dir, pkg })).toMatchObject({ is_ai_generated: true });
    expect(describeRequest({ item: getItem(db, item.id)!, platform: "youtube", dir, pkg })).toMatchObject({ containsSyntheticMedia: true });
    await expect(stitchStory(db, date)).rejects.toThrow(/already reviewed/);
  });
});

describe("story kit on the approval page", () => {
  it("shows each clip prompt with a copy button, and joins the clips from the page", async () => {
    const { createDashboard } = await import("../src/dashboard/server");
    const { db, dir, date, root } = await setupDay();
    await writeStoryKit({ date, dir, writer: new FixtureStoryWriter(), facts: loadFacts(), outbox: join(root, "outbox") });
    const port = 40000 + Math.floor(Math.random() * 20000);
    const joined: string[] = [];
    const { server, csrf } = createDashboard(db, { port, now: () => beforeExpiry(date), stitch: async (_db, d) => void joined.push(d) });
    await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
    const base = `http://127.0.0.1:${port}`;
    try {
      let html = await (await fetch(`${base}/day/${date}`)).text();
      expect(html.match(/class="ghost copy"/g)).toHaveLength(4);
      expect(html).toContain("not saved yet");
      expect(html).toMatch(/<button class="primary" disabled>Join clips/);

      mkdirSync(join(dir, "story", "clips"), { recursive: true });
      for (const n of [1, 2, 3, 4]) writeFileSync(join(dir, "story", "clips", `clip-${n}.mp4`), "x");
      html = await (await fetch(`${base}/day/${date}`)).text();
      expect(html).toMatch(/<button class="primary" >Join clips/);
      const r = await fetch(`${base}/day/${date}/story/join`, { method: "POST", body: new URLSearchParams({ csrf }), redirect: "manual" });
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toMatch(/#story-kit$/);
      await new Promise((ok) => setTimeout(ok, 20));
      expect(joined).toEqual([date]);
    } finally {
      server.close();
    }
  });
});
