/**
 * Free voiceover for reels, made on this computer — no API, no cost.
 *
 * macOS: the built-in `say` voices. It prefers Indian voices: an en_IN voice (e.g. "Rishi") for
 * English, and hi_IN / te_IN / kn_IN voices for language days when they're installed
 * (System Settings → Accessibility → Read & Speak (older macOS: Spoken Content) → System voice → Manage Voices).
 * Linux (tests only): espeak-ng.
 *
 * Returns the WAV (written under public/vo/ so the reel can play it), its length, and a loudness
 * value per video frame that drives the mascot's mouth.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { LANG_SCRIPT, type Lang } from "./brand.js";
import { log } from "./log.js";

export type Voiceover = { src: string; seconds: number; levels: number[] };

const LOCALES: Record<Lang | "en", string[]> = { en: ["en_IN", "en-IN"], hi: ["hi_IN", "hi-IN"], te: ["te_IN", "te-IN"], kn: ["kn_IN", "kn-IN"] };

let sayVoices: Array<{ name: string; locale: string }> | null = null;
function macVoices() {
  if (sayVoices) return sayVoices;
  const out = spawnSync("say", ["-v", "?"], { encoding: "utf8" }).stdout ?? "";
  // "Rishi               en_IN    # Hello! My name is Rishi."
  sayVoices = out
    .split("\n")
    .map((l) => /^(.+?)\s+([a-z]{2}[_-][A-Z]{2})\s+#/.exec(l))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ name: m[1].trim(), locale: m[2] }));
  return sayVoices;
}

/** The voice to use for this language, or null when none is installed. */
export function pickVoice(lang: Lang | "en"): string | null {
  const env = process.env[`VO_VOICE_${lang.toUpperCase()}`];
  if (env) return env;
  if (process.platform !== "darwin") return null;
  const v = macVoices().find((x) => LOCALES[lang].includes(x.locale));
  if (v) return v.name;
  if (lang === "en") return macVoices().find((x) => x.locale.startsWith("en_"))?.name ?? null;
  return null;
}

/** The language to speak `text` in: the script it's written in, else English. */
export function voiceLang(text: string): Lang | "en" {
  for (const [lang, re] of Object.entries(LANG_SCRIPT) as Array<[Lang, RegExp]>) if (re.test(text)) return lang;
  return "en";
}

/** What the mascot says: the spoken line without the [brackets] (the dropped words are still said). */
export const sayable = (spoken: string) => spoken.replace(/\[([^\]]+)\]/g, "$1").replace(/\s+/g, " ").trim();

/** Reads a 16-bit PCM WAV and returns per-frame loudness (0..1) at `fps`, plus its length. */
export function wavLevels(file: string, fps = 30): { seconds: number; levels: number[] } {
  const b = readFileSync(file);
  let off = 12;
  let rate = 22050;
  let channels = 1;
  let data: Buffer | null = null;
  while (off + 8 <= b.length) {
    const id = b.toString("ascii", off, off + 4);
    const size = b.readUInt32LE(off + 4);
    if (id === "fmt ") {
      channels = b.readUInt16LE(off + 10);
      rate = b.readUInt32LE(off + 12);
    } else if (id === "data") {
      data = b.subarray(off + 8, Math.min(b.length, off + 8 + size));
      break;
    }
    off += 8 + size + (size % 2);
  }
  if (!data) throw new Error(`No audio data in ${file}`);
  const samples = Math.floor(data.length / 2 / channels);
  const per = Math.max(1, Math.floor(rate / fps));
  const raw: number[] = [];
  for (let start = 0; start < samples; start += per) {
    let sum = 0;
    const end = Math.min(samples, start + per);
    for (let i = start; i < end; i++) {
      const v = data.readInt16LE(i * 2 * channels) / 32768;
      sum += v * v;
    }
    raw.push(Math.sqrt(sum / (end - start)));
  }
  const peak = Math.max(1e-6, ...raw);
  return { seconds: samples / rate, levels: raw.map((r) => Math.round(Math.min(1, (r / peak) * 1.4) * 100) / 100) };
}

/**
 * Speaks `text` into public/vo/<name>.wav. Returns null (and the reel stays silent apart from
 * music and effects) when voiceover is off or no suitable voice is installed.
 */
export function makeVoiceover(text: string, lang: Lang | "en", name: string, publicDir = resolve("public")): Voiceover | null {
  if (process.env.VOICEOVER === "off" || !text.trim()) return null;
  const out = resolve(publicDir, "vo", `${name}.wav`);
  mkdirSync(dirname(out), { recursive: true });
  try {
    if (process.platform === "darwin") {
      const voice = pickVoice(lang);
      if (!voice) {
        log.warn(`no ${lang} voice installed; reel has no voiceover. Add one in System Settings → Accessibility → Read & Speak → System voice → Manage Voices`);
        return null;
      }
      const rate = process.env.VO_RATE || "185";
      execFileSync("say", ["-v", voice, "-r", rate, "--file-format=WAVE", "--data-format=LEI16@22050", "-o", out, text]);
    } else if (spawnSync("espeak-ng", ["--version"]).status === 0) {
      const v = lang === "en" ? "en-us" : lang;
      execFileSync("espeak-ng", ["-v", v, "-s", "160", "-w", out, text]);
    } else return null;
  } catch (e) {
    log.warn("voiceover failed; reel has no voiceover", { error: (e as Error).message });
    return null;
  }
  const { seconds, levels } = wavLevels(out);
  return { src: relative(publicDir, out).split("\\").join("/"), seconds, levels };
}
