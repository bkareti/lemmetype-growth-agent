import Database from "better-sqlite3";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/db/db.js";

describe("db migration", () => {
  it("lets an older database hold story items and keeps its rows", () => {
    const file = join(mkdtempSync(join(tmpdir(), "db-")), "a.db");
    const old = new Database(file);
    old.exec(`CREATE TABLE packages (date TEXT PRIMARY KEY, post_id TEXT NOT NULL, dir TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL, json TEXT NOT NULL);
      CREATE TABLE items (id TEXT PRIMARY KEY, date TEXT NOT NULL REFERENCES packages(date), kind TEXT NOT NULL CHECK (kind IN ('poster','reel','article')), targets TEXT NOT NULL, caption TEXT NOT NULL, youtube TEXT, status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','expired','published','failed')), revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
      CREATE TABLE decisions (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id TEXT NOT NULL REFERENCES items(id), action TEXT NOT NULL, revision INTEGER NOT NULL, detail TEXT, source TEXT NOT NULL, at TEXT NOT NULL);
      INSERT INTO packages VALUES ('2026-12-05','p','d','x','x','{}');
      INSERT INTO items VALUES ('2026-12-05:poster','2026-12-05','poster','[]','c',NULL,'approved',1,'x');
      INSERT INTO decisions (item_id, action, revision, source, at) VALUES ('2026-12-05:poster','approve',1,'cli','x');`);
    old.close();
    const db = openDb(file);
    db.prepare("INSERT INTO items VALUES ('2026-12-05:story','2026-12-05','story','[]','c',NULL,'pending',1,'x')").run();
    expect(db.prepare("SELECT count(*) n FROM items").get()).toEqual({ n: 2 });
    expect((db.prepare("SELECT sql FROM sqlite_master WHERE name='decisions'").get() as any).sql).toContain("REFERENCES items(id)");
    expect(db.pragma("foreign_key_check")).toEqual([]);
    db.close();
  });
});
