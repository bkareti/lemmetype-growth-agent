import { describe, expect, it, vi } from "vitest";
import { approvalOfRecord, approve, DecisionError, editCaption, expireItems, getItem, itemsForDate, reject } from "../src/approval/store";
import { NotApprovedError, publishDay, publishItem } from "../src/publish/publish";
import { DryRunPublisher, LiveNotBuiltError, publisherFor, type Publisher } from "../src/publish/publishers";
import { afterExpiry, beforeExpiry, setupDay } from "./helpers";

/** A publisher that records every call; it stands in for Instagram/YouTube. */
const spyPublisher = (): Publisher & { calls: string[] } => {
  const calls: string[] = [];
  return {
    mode: "dry-run",
    calls,
    publish: vi.fn(async (req) => {
      calls.push(`${req.item.id}->${req.platform}@r${req.item.revision}`);
      return { platformPostId: `fake-${calls.length}`, url: null };
    }),
  };
};

describe("nothing reaches Instagram or YouTube without a recorded approval", () => {
  it("imports a day as three pending items", async () => {
    const { db, date } = await setupDay();
    expect(itemsForDate(db, date).map((i) => [i.kind, i.status, i.targets])).toEqual([
      ["poster", "pending", ["instagram"]],
      ["reel", "pending", ["instagram", "youtube"]],
      ["article", "pending", []],
    ]);
  });

  it("refuses a pending item, and the publisher is never called", async () => {
    const { db, date } = await setupDay();
    const pub = spyPublisher();
    await expect(publishItem(db, `${date}:poster`, "instagram", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(NotApprovedError);
    await expect(publishItem(db, `${date}:reel`, "youtube", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(NotApprovedError);
    expect(pub.calls).toEqual([]);
  });

  it("refuses a rejected item", async () => {
    const { db, date } = await setupDay();
    const pub = spyPublisher();
    reject(db, `${date}:poster`, "test", "off-brand", beforeExpiry(date));
    await expect(publishItem(db, `${date}:poster`, "instagram", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(/no recorded approval/);
    expect(pub.calls).toEqual([]);
  });

  it("refuses an item whose status was flipped to approved without a decision row", async () => {
    const { db, date } = await setupDay();
    const pub = spyPublisher();
    db.prepare("UPDATE items SET status='approved' WHERE id=?").run(`${date}:poster`);
    await expect(publishItem(db, `${date}:poster`, "instagram", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(NotApprovedError);
    expect(pub.calls).toEqual([]);
  });

  it("an edit after approval needs a fresh approval, and the approved text is what goes out", async () => {
    const { db, date } = await setupDay();
    const pub = spyPublisher();
    const id = `${date}:reel`;
    approve(db, id, "test", beforeExpiry(date));
    const before = getItem(db, id)!;
    editCaption(db, id, { caption: "New caption", youtube: before.youtube! }, "test", beforeExpiry(date));
    expect(getItem(db, id)!.status).toBe("pending");
    expect(approvalOfRecord(db, id)).toBeNull();
    await expect(publishItem(db, id, "instagram", { now: beforeExpiry(date), publisher: pub })).rejects.toThrow(/revision 2/);
    approve(db, id, "test", beforeExpiry(date));
    const r = await publishItem(db, id, "instagram", { now: beforeExpiry(date), publisher: pub });
    expect(r.result).toBe("published");
    expect(pub.calls).toEqual([`${id}->instagram@r2`]);
    expect((pub.publish as any).mock.calls[0][0].item.caption).toBe("New caption");
  });

  it("refuses after the day ends, and expiry marks leftovers expired", async () => {
    const { db, date } = await setupDay();
    const pub = spyPublisher();
    approve(db, `${date}:poster`, "test", beforeExpiry(date));
    await expect(publishItem(db, `${date}:poster`, "instagram", { now: afterExpiry(date), publisher: pub })).rejects.toThrow(/expired/);
    expect(() => approve(db, `${date}:reel`, "test", afterExpiry(date))).toThrow(DecisionError);
    expect(expireItems(db, afterExpiry(date)).sort()).toEqual([`${date}:article`, `${date}:poster`, `${date}:reel`]);
    expect(itemsForDate(db, date).every((i) => i.status === "expired")).toBe(true);
    expect(() => approve(db, `${date}:poster`, "test", beforeExpiry(date))).toThrow(/expired/);
    expect(pub.calls).toEqual([]);
  });

  it("does not expire anything before the day ends", async () => {
    const { db, date } = await setupDay();
    expect(expireItems(db, beforeExpiry(date))).toEqual([]);
  });

  it("publishDay sends only approved items, once each (idempotent), and logs the post ids", async () => {
    const { db, date } = await setupDay();
    const pub = spyPublisher();
    approve(db, `${date}:reel`, "test", beforeExpiry(date));
    const first = await publishDay(db, date, { now: beforeExpiry(date), publisherFor: () => pub });
    expect(first.map((r) => `${r.itemId.slice(11)}:${r.platform}:${r.result}`)).toEqual([
      "poster:instagram:skipped",
      "reel:instagram:published",
      "reel:youtube:published",
    ]);
    const again = await publishDay(db, date, { now: beforeExpiry(date), publisherFor: () => pub });
    expect(again.filter((r) => r.result === "already")).toHaveLength(2);
    expect(pub.calls).toHaveLength(2);
    const posts: any[] = db.prepare("SELECT * FROM posts ORDER BY id").all();
    expect(posts.map((p) => [p.platform, p.platform_post_id, p.decision_id > 0])).toEqual([
      ["instagram", "fake-1", true],
      ["youtube", "fake-2", true],
    ]);
  });

  it("the article is never sent to a platform", async () => {
    const { db, date } = await setupDay();
    approve(db, `${date}:article`, "test", beforeExpiry(date));
    await expect(publishItem(db, `${date}:article`, "instagram", { now: beforeExpiry(date), publisher: spyPublisher() })).rejects.toThrow(/not meant for/);
  });

  it("the dry-run publisher checks media and sends nothing over the network", async () => {
    const { db, date } = await setupDay();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    approve(db, `${date}:poster`, "test", beforeExpiry(date));
    const r = await publishItem(db, `${date}:poster`, "instagram", { now: beforeExpiry(date), publisher: new DryRunPublisher() });
    expect(r.postId).toBe(`dry-run:instagram:${date}:poster:r1`);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("live publishers are only built by the publish command", () => {
    expect(() => publisherFor("instagram", "live")).toThrow(LiveNotBuiltError);
    expect(() => publisherFor("youtube", "live")).toThrow(LiveNotBuiltError);
    expect(publisherFor("instagram", "dry-run").mode).toBe("dry-run");
    expect(publisherFor("youtube", undefined).mode).toBe("dry-run");
  });
});
