import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sayable, voiceLang, wavLevels } from "../src/voice.js";

function wav(samples: number[], rate = 22050) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
  const f = join(mkdtempSync(join(tmpdir(), "vo-")), "a.wav");
  writeFileSync(f, b);
  return f;
}

describe("voice", () => {
  it("says the dropped words too, without brackets", () => {
    expect(sayable("[Um,] [so] can we meet at [5,] [no] [wait,] 6?")).toBe("Um, so can we meet at 5, no wait, 6?");
  });

  it("speaks the language of the script the line is written in", () => {
    expect(voiceLang("రేపు meeting ని 3 కి move చేద్దామా?")).toBe("te");
    expect(voiceLang("कल मीटिंग है")).toBe("hi");
    expect(voiceLang("ನಾಳೆ ಮೀಟಿಂಗ್")).toBe("kn");
    expect(voiceLang("Can we meet at 6?")).toBe("en");
  });

  it("turns a WAV into one mouth level per video frame", () => {
    const rate = 22050;
    // 0.5 s of silence, then 0.5 s of a loud tone.
    const s = Array.from({ length: rate }, (_, i) => (i < rate / 2 ? 0 : Math.sin(i / 3) * 0.8));
    const { seconds, levels } = wavLevels(wav(s, rate), 30);
    expect(seconds).toBeCloseTo(1, 2);
    expect(levels.length).toBe(30);
    expect(levels[5]).toBe(0);
    expect(levels[25]).toBe(1);
  });
});
