import { readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { nowIso, type DB } from "../db/db.js";

export type ItemKind = "poster" | "reel" | "article" | "story";
export type ItemStatus = "pending" | "approved" | "rejected" | "expired" | "published" | "failed";

export interface Item {
  id: string;
  date: string;
  kind: ItemKind;
  targets: string[];
  caption: string;
  youtube: string | null;
  status: ItemStatus;
  revision: number;
  updated_at: string;
}

const rowToItem = (r: any): Item => ({ ...r, targets: JSON.parse(r.targets) });

/** True once anyone has approved, rejected or edited an item of that day. */
export function hasDecisions(db: DB, date: string): boolean {
  return !!db.prepare("SELECT 1 FROM decisions d JOIN items i ON i.id=d.item_id WHERE i.date=? LIMIT 1").get(date);
}

/**
 * Loads outbox/<date>/package.json into the database as three pending items. Regenerating a day
 * replaces its items, but only while nobody has reviewed them yet.
 */
export function importPackage(db: DB, dir: string): string {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const caption = readFileSync(join(dir, "caption.txt"), "utf8").trim();
  const yt = readFileSync(join(dir, "youtube.txt"), "utf8").trim();
  const now = nowIso();
  const tx = db.transaction(() => {
    if (hasDecisions(db, pkg.date)) throw new DecisionError(`${pkg.date} was already reviewed; it can't be regenerated`);
    db.prepare("DELETE FROM posts WHERE item_id IN (SELECT id FROM items WHERE date=?)").run(pkg.date);
    db.prepare("DELETE FROM items WHERE date=?").run(pkg.date);
    db.prepare("DELETE FROM packages WHERE date=?").run(pkg.date);
    db.prepare(
      "INSERT INTO packages (date, post_id, dir, expires_at, created_at, json) VALUES (?,?,?,?,?,?)",
    ).run(pkg.date, pkg.postId, storedDir(dir), new Date(pkg.expiresAt).toISOString(), now, JSON.stringify(pkg));
    const ins = db.prepare(
      "INSERT INTO items (id, date, kind, targets, caption, youtube, status, revision, updated_at) VALUES (?,?,?,?,?,?, 'pending', 1, ?)",
    );
    ins.run(`${pkg.date}:poster`, pkg.date, "poster", JSON.stringify(["instagram"]), caption, null, now);
    ins.run(`${pkg.date}:reel`, pkg.date, "reel", JSON.stringify(["instagram", "youtube"]), caption, pkg.items.reel.file ? yt : null, now);
    // The article is approved here but not auto-published: the website repo is out of scope.
    ins.run(`${pkg.date}:article`, pkg.date, "article", JSON.stringify([]), pkg.copy.article.title, null, now);
  });
  tx();
  return pkg.date;
}

/** Keeps outbox paths relative to the project folder, so the folder can move. */
function storedDir(dir: string) {
  const rel = relative(process.cwd(), resolve(dir));
  return rel.startsWith("..") || isAbsolute(rel) ? resolve(dir) : rel;
}

export function getItem(db: DB, id: string): Item | undefined {
  const r = db.prepare("SELECT * FROM items WHERE id=?").get(id);
  return r ? rowToItem(r) : undefined;
}

export function itemsForDate(db: DB, date: string): Item[] {
  return db.prepare("SELECT * FROM items WHERE date=? ORDER BY CASE kind WHEN 'poster' THEN 1 WHEN 'reel' THEN 2 WHEN 'story' THEN 3 ELSE 4 END").all(date).map(rowToItem);
}

export function packageFor(db: DB, date: string): { date: string; dir: string; expires_at: string; json: any } | undefined {
  const r: any = db.prepare("SELECT * FROM packages WHERE date=?").get(date);
  return r ? { ...r, dir: resolve(r.dir), json: JSON.parse(r.json) } : undefined;
}

export function latestDates(db: DB, n = 7): string[] {
  return db.prepare("SELECT date FROM packages ORDER BY date DESC LIMIT ?").all(n).map((r: any) => r.date);
}

export class DecisionError extends Error {}

export interface CaptionEdit {
  caption: string;
  youtube?: string | null;
}

function decide(
  db: DB,
  id: string,
  action: "approve" | "reject" | "edit_caption",
  source: string,
  detail?: string,
  now = new Date(),
  edit?: CaptionEdit,
) {
  return db.transaction(() => {
    const item = getItem(db, id);
    if (!item) throw new DecisionError(`No item ${id}`);
    const pkg = packageFor(db, item.date)!;
    if (now > new Date(pkg.expires_at)) throw new DecisionError(`${id} expired at ${pkg.expires_at}`);
    if (!["pending", "approved", "rejected"].includes(item.status)) throw new DecisionError(`${id} is ${item.status}; it can't be changed`);
    let revision = item.revision;
    if (action === "edit_caption") {
      if (!edit?.caption.trim()) throw new DecisionError("Caption can't be empty");
      if (edit.caption.length > 2200) throw new DecisionError("Instagram captions are limited to 2,200 characters");
      if ((item.kind === "reel" || item.kind === "story") && item.youtube !== null && !edit.youtube?.trim()) throw new DecisionError("YouTube text can't be empty");
      revision += 1;
      // An edit always needs a fresh approval.
      db.prepare("UPDATE items SET caption=?, youtube=?, revision=?, status='pending', updated_at=? WHERE id=?").run(
        edit.caption.trim(),
        (item.kind === "reel" || item.kind === "story") && item.youtube !== null ? edit.youtube!.trim() : item.youtube,
        revision,
        nowIso(),
        id,
      );
    } else {
      db.prepare("UPDATE items SET status=?, updated_at=? WHERE id=?").run(action === "approve" ? "approved" : "rejected", nowIso(), id);
    }
    db.prepare("INSERT INTO decisions (item_id, action, revision, detail, source, at) VALUES (?,?,?,?,?,?)").run(
      id,
      action,
      revision,
      action === "edit_caption" ? JSON.stringify(edit) : (detail ?? null),
      source,
      nowIso(),
    );
    return getItem(db, id)!;
  })();
}

export const approve = (db: DB, id: string, source = "dashboard", now?: Date) => decide(db, id, "approve", source, undefined, now);
export const reject = (db: DB, id: string, source = "dashboard", reason?: string, now?: Date) => decide(db, id, "reject", source, reason, now);
export const editCaption = (db: DB, id: string, edit: CaptionEdit, source = "dashboard", now?: Date) =>
  decide(db, id, "edit_caption", source, undefined, now, edit);

/**
 * The approval of record for an item: the latest decision, only if it is an `approve` of the
 * item's current revision. Anything else (no decision, a reject, an edit after approving) = none.
 */
export function approvalOfRecord(db: DB, id: string): { id: number; revision: number; at: string } | null {
  const item = getItem(db, id);
  if (!item) return null;
  const last: any = db.prepare("SELECT * FROM decisions WHERE item_id=? ORDER BY id DESC LIMIT 1").get(id);
  if (!last || last.action !== "approve" || last.revision !== item.revision) return null;
  return { id: last.id, revision: last.revision, at: last.at };
}

/** Marks every pending or approved-but-unpublished item whose day has ended as expired. */
export function expireItems(db: DB, now = new Date()): string[] {
  return db.transaction(() => {
    const rows: any[] = db
      .prepare(
        "SELECT i.id, i.revision FROM items i JOIN packages p ON p.date = i.date WHERE i.status IN ('pending','approved') AND p.expires_at < ?",
      )
      .all(now.toISOString());
    for (const r of rows) {
      db.prepare("UPDATE items SET status='expired', updated_at=? WHERE id=?").run(nowIso(), r.id);
      db.prepare("INSERT INTO decisions (item_id, action, revision, source, at) VALUES (?, 'expire', ?, 'system', ?)").run(r.id, r.revision, nowIso());
    }
    return rows.map((r) => r.id);
  })();
}
