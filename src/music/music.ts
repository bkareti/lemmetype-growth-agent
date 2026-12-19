import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";

export const Track = z.object({
  file: z.string().regex(/^[\w.\- ]+\.(mp3|m4a|wav|aac)$/i, "audio file name in assets/music"),
  title: z.string().min(1),
  artist: z.string().min(1),
  source: z.string().min(1),
  url: z.string().url().optional(),
  license: z.string().min(1),
  attribution: z.string().nullable().optional(),
});
export type Track = z.infer<typeof Track>;

/** Tracks listed in assets/music/tracks.json whose files exist. Unlisted files are never used. */
export const musicDir = () => resolve(process.env.MUSIC_DIR || "assets/music");

export function loadTracks(dir = musicDir()): Track[] {
  const manifest = join(dir, "tracks.json");
  if (!existsSync(manifest)) return [];
  const tracks = z.array(Track).parse(JSON.parse(readFileSync(manifest, "utf8")));
  return tracks.filter((t) => existsSync(join(dir, t.file)));
}

/** Deterministic per date; never the same track as the previous reel when there's a choice. */
export function pickTrack(date: string, tracks: Track[], lastUsed?: string | null): Track | null {
  if (tracks.length === 0) return null;
  const pool = tracks.length > 1 ? tracks.filter((t) => t.file !== lastUsed) : tracks;
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return pool[day % pool.length];
}

/** Copies the track into public/music so the Remotion bundle can play it. Returns its static path. */
export function stageTrack(track: Track, dir = musicDir(), publicDir = resolve("public")): string {
  mkdirSync(join(publicDir, "music"), { recursive: true });
  copyFileSync(join(dir, track.file), join(publicDir, "music", track.file));
  return `music/${track.file}`;
}

/** Copies every listed track into public/music before the Remotion bundle is built. */
export function stageAllTracks(): void {
  for (const t of loadTracks()) stageTrack(t);
}
