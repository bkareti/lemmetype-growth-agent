/**
 * Loads .env (if present) before anything else reads process.env. Values already set win.
 * Handles `KEY=value # note` the same on every Node version: the note is dropped
 * (older Node versions kept it as part of the value, so PUBLISH_MODE=live #dry-run wasn't "live").
 */
import { existsSync, readFileSync } from "node:fs";

export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(raw);
    if (!m) continue;
    let v = m[2].trim();
    const q = v[0];
    if ((q === '"' || q === "'") && v.indexOf(q, 1) > 0) {
      v = v.slice(1, v.indexOf(q, 1));
      if (q === '"') v = v.replace(/\\n/g, "\n");
    } else v = v.replace(/\s+#.*$/, "").trim();
    out[m[1]] = v;
  }
  return out;
}

if (existsSync(".env")) {
  for (const [k, v] of Object.entries(parseEnv(readFileSync(".env", "utf8")))) if (process.env[k] === undefined) process.env[k] = v;
}
