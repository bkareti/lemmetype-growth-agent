import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDEAS } from "../src/pillars";
import { screenFor, screenNamesFor } from "../src/screens";

const idea = (id: string) => IDEAS.find((i) => i.id === id)!;

describe("screen recordings", () => {
  it("maps ideas to the shot-list recordings", () => {
    expect(screenNamesFor(idea("demo-clean-filler"))).toContain("clean-mode");
    expect(screenNamesFor(idea("demo-cloud-kannada"))).toContain("kannada-cloud");
    expect(screenNamesFor(idea("demo-tone"))).toContain("tone-switch");
  });

  it("uses a recording only when its caption file is next to it", () => {
    const pub = mkdtempSync(join(tmpdir(), "pub-"));
    mkdirSync(join(pub, "screens"));
    writeFileSync(join(pub, "screens", "clean-mode.mp4"), "x");
    expect(screenFor(idea("demo-clean-filler"), pub)).toBeNull();
    writeFileSync(join(pub, "screens", "clean-mode.json"), JSON.stringify({ spoken: "[um] hi", written: "Hi." }));
    expect(screenFor(idea("demo-clean-filler"), pub)).toMatchObject({ recording: "screens/clean-mode.mp4", written: "Hi." });
  });
});
