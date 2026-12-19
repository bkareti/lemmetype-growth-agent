import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadTracks, pickTrack } from "../src/music/music";

const tracks = ["a.mp3", "b.mp3", "c.mp3"].map((file) => ({ file, title: file, artist: "x", source: "test", license: "test" }));
afterEach(() => delete process.env.MUSIC_DIR);

describe("music", () => {
  it("picks deterministically and never repeats the last track", () => {
    for (const date of ["2026-12-05", "2026-12-06", "2026-12-07", "2027-01-01"]) {
      expect(pickTrack(date, tracks, "a.mp3")).toEqual(pickTrack(date, tracks, "a.mp3"));
      expect(pickTrack(date, tracks, "a.mp3")!.file).not.toBe("a.mp3");
    }
    expect(pickTrack("2026-12-05", [], null)).toBeNull();
  });

  it("loads only listed tracks whose files exist", () => {
    const dir = mkdtempSync(join(tmpdir(), "music-"));
    writeFileSync(join(dir, "a.mp3"), "x");
    writeFileSync(join(dir, "unlisted.mp3"), "x");
    writeFileSync(join(dir, "tracks.json"), JSON.stringify([tracks[0], tracks[1]]));
    process.env.MUSIC_DIR = dir;
    expect(loadTracks().map((t) => t.file)).toEqual(["a.mp3"]);
  });

  it("rejects a track entry without a license", () => {
    const dir = mkdtempSync(join(tmpdir(), "music-"));
    writeFileSync(join(dir, "a.mp3"), "x");
    writeFileSync(join(dir, "tracks.json"), JSON.stringify([{ file: "a.mp3", title: "t", artist: "x", source: "s" }]));
    process.env.MUSIC_DIR = dir;
    expect(() => loadTracks()).toThrow();
  });
});
