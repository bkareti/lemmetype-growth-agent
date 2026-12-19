/**
 * Matches a day's idea to one of Babu's screen recordings (docs/screen-recordings.md).
 *
 * A recording is used only when its caption file sits next to it: public/screens/<name>.json
 * with {"spoken": "...", "written": "..."} copied from what the app really did. The reel's
 * "You say / LemmeType writes" captions then come from that file, so they always match the video.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LANG_NAMES } from "./brand.js";
import type { Idea } from "./pillars.js";

export type Screen = { recording: string; spoken: string; written: string; startSec?: number; seconds?: number };

export function screenNamesFor(idea: Idea): string[] {
  const f = new Set(idea.factIds);
  const names = [idea.id];
  if (f.has("F05") && idea.lang) names.push(`${LANG_NAMES[idea.lang].toLowerCase()}-cloud`);
  if (f.has("F03") || f.has("F04")) names.push("clean-mode");
  if (f.has("F06")) names.push("tone-switch");
  if (f.has("F02")) names.push("action-button");
  return names;
}

export function screenFor(idea: Idea, publicDir = resolve("public")): Screen | null {
  for (const name of screenNamesFor(idea)) {
    const mp4 = resolve(publicDir, "screens", `${name}.mp4`);
    const json = resolve(publicDir, "screens", `${name}.json`);
    if (!existsSync(mp4) || !existsSync(json)) continue;
    const meta = JSON.parse(readFileSync(json, "utf8"));
    if (typeof meta.spoken !== "string" || typeof meta.written !== "string") continue;
    return { recording: `screens/${name}.mp4`, spoken: meta.spoken, written: meta.written, startSec: meta.startSec, seconds: meta.seconds };
  }
  return null;
}
