import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS packages (
  date        TEXT PRIMARY KEY,           -- YYYY-MM-DD (IST)
  post_id     TEXT NOT NULL,
  dir         TEXT NOT NULL,              -- outbox/<date>
  expires_at  TEXT NOT NULL,              -- ISO, 23:59:59 IST of that date
  created_at  TEXT NOT NULL,
  json        TEXT NOT NULL               -- the package.json written to the outbox
);
CREATE TABLE IF NOT EXISTS items (
  id          TEXT PRIMARY KEY,           -- <date>:poster | <date>:reel | <date>:article | <date>:story
  date        TEXT NOT NULL REFERENCES packages(date),
  kind        TEXT NOT NULL CHECK (kind IN ('poster','reel','article','story')),
  targets     TEXT NOT NULL,              -- JSON array: instagram, youtube, blog
  caption     TEXT NOT NULL,              -- Instagram caption (or article title)
  youtube     TEXT,                       -- reel only: YouTube title + description
  status      TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','expired','published','failed')),
  revision    INTEGER NOT NULL DEFAULT 1, -- bumps on every caption edit; approval is per revision
  updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS decisions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id     TEXT NOT NULL REFERENCES items(id),
  action      TEXT NOT NULL CHECK (action IN ('approve','reject','edit_caption','expire')),
  revision    INTEGER NOT NULL,
  detail      TEXT,
  source      TEXT NOT NULL,              -- dashboard | cli | system
  at          TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id     TEXT NOT NULL REFERENCES items(id),
  platform    TEXT NOT NULL,
  mode        TEXT NOT NULL CHECK (mode IN ('dry-run','live')),
  decision_id INTEGER NOT NULL REFERENCES decisions(id),
  platform_post_id TEXT,
  url         TEXT,
  error       TEXT,
  at          TEXT NOT NULL,
  UNIQUE (item_id, platform, mode)
);
CREATE TABLE IF NOT EXISTS history (
  date        TEXT PRIMARY KEY,
  idea_id     TEXT NOT NULL,
  pillar      TEXT NOT NULL,
  track       TEXT
);
CREATE TABLE IF NOT EXISTS runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  job         TEXT NOT NULL,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  ok          INTEGER,
  detail      TEXT
);
`;

export function openDb(file = process.env.DB_FILE || resolve("data/agent.db")): DB {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Older databases only allowed poster/reel/article items; widen that to include story videos. */
function migrate(db: DB) {
  const items = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='items'").get() as { sql: string } | undefined;
  if (!items || items.sql.includes("'story'")) return;
  db.pragma("foreign_keys = OFF");
  db.transaction(() => {
    // SQLite's recommended way: build the new table, copy, drop the old, rename (other tables' references stay "items").
    const create = SCHEMA.slice(SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS items"), SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS decisions"));
    db.exec(create.replace("CREATE TABLE IF NOT EXISTS items", "CREATE TABLE items_new"));
    db.exec("INSERT INTO items_new SELECT * FROM items");
    db.exec("DROP TABLE items");
    db.exec("ALTER TABLE items_new RENAME TO items");
  })();
  db.pragma("foreign_keys = ON");
}

export const nowIso = () => new Date().toISOString();

/** Logs a job run (daily, publish, expire, ...) so every firing is on record. */
export function recordRun<T>(db: DB, job: string, fn: () => T): T {
  const id = db.prepare("INSERT INTO runs (job, started_at) VALUES (?, ?)").run(job, nowIso()).lastInsertRowid;
  try {
    const out = fn();
    if (out instanceof Promise) {
      return out.then(
        (v) => (db.prepare("UPDATE runs SET finished_at=?, ok=1 WHERE id=?").run(nowIso(), id), v),
        (e) => {
          db.prepare("UPDATE runs SET finished_at=?, ok=0, detail=? WHERE id=?").run(nowIso(), String(e?.message ?? e), id);
          throw e;
        },
      ) as T;
    }
    db.prepare("UPDATE runs SET finished_at=?, ok=1 WHERE id=?").run(nowIso(), id);
    return out;
  } catch (e) {
    db.prepare("UPDATE runs SET finished_at=?, ok=0, detail=? WHERE id=?").run(nowIso(), String((e as Error).message), id);
    throw e;
  }
}
