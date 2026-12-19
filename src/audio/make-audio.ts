/**
 * npm run make-audio — synthesizes LemmeType's own sound kit into public/audio/:
 * UI sound effects (pop, whoosh, tick, swish, ding) and a light background beat.
 * Everything is generated from maths, so there's no licence, no attribution and no
 * copyright claim risk. Deterministic: the same files every run.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const RATE = 44100;
const OUT = resolve("public/audio");

function wav(samples: Float32Array, channels = 1): Buffer {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2 * channels, 28);
  buf.writeUInt16LE(2 * channels, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

// Seeded noise so files are identical every run.
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

const buffer = (sec: number) => new Float32Array(Math.round(sec * RATE));
const normalize = (s: Float32Array, peak = 0.9) => {
  let m = 0;
  for (const v of s) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < s.length; i++) s[i] = (s[i] / m) * peak;
  return s;
};

/** Bubbly pop: a sine with a fast downward pitch sweep. */
function pop() {
  const s = buffer(0.14);
  let ph = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    const f = 900 * Math.exp(-t * 28) + 220;
    ph += (2 * Math.PI * f) / RATE;
    s[i] = Math.sin(ph) * Math.exp(-t * 32) * Math.min(1, t * 800);
  }
  return normalize(s, 0.8);
}

/** Whoosh: band-passed noise that swells and fades, sweeping up. */
function whoosh() {
  const s = buffer(0.5);
  let lp = 0, bp = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / s.length;
    const cut = 0.02 + 0.2 * t;
    lp += cut * (rnd() - lp);
    bp += cut * (lp - bp);
    s[i] = (lp - bp) * Math.sin(Math.PI * t) ** 1.5;
  }
  return normalize(s, 0.6);
}

/** Soft key tick for typing. */
function tick() {
  const s = buffer(0.03);
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    s[i] = (rnd() * 0.5 + Math.sin(2 * Math.PI * 2400 * t)) * Math.exp(-t * 260);
  }
  return normalize(s, 0.5);
}

/** Swish for striking out filler words: short bright noise with a falling filter. */
function swish() {
  const s = buffer(0.22);
  let lp = 0;
  for (let i = 0; i < s.length; i++) {
    const t = i / s.length;
    lp += (0.5 - 0.45 * t) * (rnd() - lp);
    s[i] = (rnd() - lp) * Math.sin(Math.PI * t) * (1 - t);
  }
  return normalize(s, 0.55);
}

/** Success chime: two bell-like notes (E6 then B6). */
function ding() {
  const s = buffer(0.9);
  const bell = (f: number, start: number) => {
    for (let i = Math.round(start * RATE); i < s.length; i++) {
      const t = i / RATE - start;
      const env = Math.exp(-t * 5) * Math.min(1, t * 400);
      s[i] += env * (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.01 * t) + 0.15 * Math.sin(2 * Math.PI * f * 3.02 * t));
    }
  };
  bell(1318.5, 0);
  bell(1975.5, 0.09);
  return normalize(s, 0.7);
}

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/**
 * Background beat: 100 bpm, soft kick + off-beat hats, warm pad chords and a plucky arpeggio.
 * Progression (C major): Cmaj7, Am7, Fmaj7, G6 — 2 bars each, 16 bars ≈ 38 s, loops cleanly.
 */
function bed() {
  const bpm = 100;
  const beat = 60 / bpm;
  const bars = 16;
  const s = buffer(bars * 4 * beat);
  const chords = [
    [48, 55, 59, 64],
    [45, 52, 55, 60],
    [41, 48, 52, 57],
    [43, 50, 52, 59],
  ];
  const add = (startSec: number, len: number, fn: (t: number) => number) => {
    const a = Math.round(startSec * RATE);
    for (let i = 0; i < Math.round(len * RATE) && a + i < s.length; i++) s[a + i] += fn(i / RATE);
  };
  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[Math.floor(bar / 2) % chords.length];
    const t0 = bar * 4 * beat;
    // pad: detuned triangle-ish sines, slow attack
    if (bar % 2 === 0)
      for (const n of chord)
        add(t0, 8 * beat, (t) => {
          const env = Math.min(1, t / 0.6) * Math.min(1, (8 * beat - t) / 0.6);
          const f = midi(n + 12);
          return 0.05 * env * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 1.003 * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t));
        });
    for (let b = 0; b < 4; b++) {
      const tb = t0 + b * beat;
      // kick on 1 and 3, softer on 2 and 4
      add(tb, 0.25, (t) => (b % 2 === 0 ? 0.55 : 0.25) * Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 14));
      // hat on the off-beat
      add(tb + beat / 2, 0.05, (t) => 0.07 * rnd() * Math.exp(-t * 90));
      // clap-ish snare on 2 and 4
      if (b % 2 === 1) add(tb, 0.15, (t) => 0.12 * rnd() * Math.exp(-t * 28));
      // arpeggio: 8th notes through the chord, an octave up
      for (let e = 0; e < 2; e++) {
        const n = chord[(b * 2 + e) % chord.length] + 24;
        add(tb + (e * beat) / 2, 0.3, (t) => 0.09 * Math.sin(2 * Math.PI * midi(n) * t) * Math.exp(-t * 9) * Math.min(1, t * 300));
      }
    }
    // bass: root on each beat 1
    add(t0, 4 * beat, (t) => 0.18 * Math.sin(2 * Math.PI * midi(chord[0] - 12) * t) * Math.min(1, t * 50) * Math.exp(-t * 0.6));
  }
  // gentle fade at both ends so it loops and starts softly
  for (let i = 0; i < s.length; i++) {
    const t = i / RATE;
    s[i] *= Math.min(1, t / 0.3) * Math.min(1, (s.length / RATE - t) / 0.3);
  }
  return normalize(s, 0.85);
}

mkdirSync(OUT, { recursive: true });
const kit: Record<string, () => Float32Array> = { pop, whoosh, tick, swish, ding, bed };
for (const [name, fn] of Object.entries(kit)) {
  writeFileSync(join(OUT, `${name}.wav`), wav(fn()));
  console.log(`public/audio/${name}.wav`);
}
