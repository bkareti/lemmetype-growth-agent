import React from "react";
import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFonts } from "./fonts";
import {
  AndroidSoon,
  AppHeader,
  AppStoreBadge,
  Backdrop,
  BrandRow,
  Burst,
  FeatureRow,
  GradientText,
  Icon,
  Mascot,
  MicButton,
  P,
  Phone,
  Pill,
  SaidBubble,
  tokenize,
  Waveform,
  WrittenBubble,
} from "./kit";
import type { Feature } from "./PromoPoster";
import type { Voiceover } from "../voice";
import { FONT } from "./theme";

export type PromoReelProps = {
  /** Two short lines that open the reel. */
  hook: [string, string];
  /** What the mascot shouts at the end of the hook. */
  shout: string;
  nativeLine?: string | null;
  badge: string;
  headline: [string, string];
  /** Words in [brackets] are dropped by LemmeType. */
  spoken: string;
  written: string;
  features: Feature[];
  ctaTitle: string;
  ctaNote: string;
  music?: string | null;
  officialBadge?: boolean;
  /** A real iPhone screen recording in public/ (e.g. "screens/clean-mode.mp4"). Without one, the demo is drawn. */
  recording?: string | null;
  /** Seconds into the recording where the demo starts, and how long the demo runs. */
  recordingStartSec?: number;
  demoSec?: number;
  /** Sound effects timed to the animation (default on). */
  sfx?: boolean;
  /** The mascot's voice: `shout` at the end of the hook, `demo` saying the spoken line while the app types it. */
  voice?: { shout?: Voiceover | null; demo?: Voiceover | null } | null;
};

type Cue = { at: number; sound: "pop" | "whoosh" | "tick" | "swish" | "ding"; volume: number };

/** Sound effects, in frames from the start of the reel, matched to what moves on screen. */
function soundCues(p: PromoReelProps, starts: number[]): Cue[] {
  const [hook, demo, features, cta] = starts;
  const cues: Cue[] = [
    { at: hook, sound: "pop", volume: 0.5 },
    { at: hook + (p.nativeLine ? 14 : 8), sound: "pop", volume: 0.5 },
    { at: hook + 10, sound: "whoosh", volume: 0.35 },
    { at: hook + SHOUT_AT, sound: "pop", volume: 0.7 },
    { at: demo, sound: "whoosh", volume: 0.45 },
  ];
  if (p.recording) {
    cues.push({ at: demo + Math.round(demoLen(p) * FPS * 0.55), sound: "ding", volume: 0.5 });
  } else {
    const { end } = typing(p);
    // With a voice, the words already have a sound; ticks would talk over it.
    if (!p.voice?.demo) {
      const words = tokenize(p.spoken).length;
      for (let k = 1; k <= words; k++) cues.push({ at: demo + Math.round(TYPING_START + ((k - 1) * (end - TYPING_START)) / words), sound: "tick", volume: 0.25 });
    }
    if (tokenize(p.spoken).some((t) => t.drop)) cues.push({ at: demo + end + 8, sound: "swish", volume: 0.5 });
    cues.push({ at: demo + end + 36, sound: "ding", volume: 0.55 });
  }
  for (let i = 0; i < Math.min(3, p.features.length); i++) cues.push({ at: features + 8 + i * 9, sound: "pop", volume: 0.45 });
  cues.push({ at: cta, sound: "pop", volume: 0.5 }, { at: cta + 6, sound: "pop", volume: 0.4 }, { at: cta + 18, sound: "ding", volume: 0.5 });
  return cues;
}

loadFonts();

const FPS = 30;
const T = { hook: 2.6, demo: 8, features: 3.4, cta: 3.6 };
const TYPING_START = 18;
const TYPING_END = 3.6 * FPS;
/** Frame in the hook where the mascot shouts. */
const SHOUT_AT = 34;
/** The frame used as the reel's cover: hook, mascot and shout all on screen. */
export const REEL_COVER_FRAME = SHOUT_AT + 26;
const voiceFrames = (v?: Voiceover | null) => (v ? Math.ceil(v.seconds * FPS) : 0);
/** When the app types the spoken line: as long as the mascot takes to say it, when it speaks. */
const typing = (p: Partial<PromoReelProps>) => {
  const v = p.recording ? null : p.voice?.demo;
  return { start: TYPING_START, end: v ? TYPING_START + Math.max(voiceFrames(v), 30) : TYPING_END };
};
const hookLen = (p: Partial<PromoReelProps>) => Math.max(T.hook, (SHOUT_AT + voiceFrames(p.voice?.shout) + 14) / FPS);
const demoLen = (p: Partial<PromoReelProps>) => {
  const base = Math.max(5, p.demoSec ?? T.demo);
  // Room for the voice, the strike-out, the clean text landing, and a beat to read it.
  const needed = p.voice?.demo && !p.recording ? (typing(p).end + 95) / FPS : 0;
  return Math.min(20, Math.max(base, needed));
};
export const promoReelFrames = (p: Partial<PromoReelProps> = {}) => Math.round((hookLen(p) + demoLen(p) + T.features + T.cta) * FPS);
/** Mouth opening (0..1) for a voice that starts at `startFrame`. */
const mouth = (v: Voiceover | null | undefined, frame: number, startFrame: number) => {
  if (!v) return null;
  const i = frame - startFrame;
  return i >= 0 && i < v.levels.length ? v.levels[i] : 0;
};
/** How many words are on screen when `progress` (0..1) of the line has been said, weighted by word length. */
const wordsAt = (tokens: { text: string }[], progress: number) => {
  const total = tokens.reduce((n, t) => n + t.text.length + 1, 0);
  let said = 0;
  for (let k = 0; k < tokens.length; k++) {
    if (said / total >= progress) return k;
    said += tokens[k].text.length + 1;
  }
  return tokens.length;
};
const plain = (spoken: string) => spoken.replace(/\[([^\]]+)\]/g, "$1");

/** Demo with a real screen recording inside the phone, captioned with what was said and written. */
const RecordedDemo: React.FC<PromoReelProps> = ({ badge, headline, spoken, written, recording, recordingStartSec = 0, ...p }) => {
  const frame = useCurrentFrame();
  const len = demoLen(p) * FPS;
  const phoneIn = useSpring(0, 14);
  const half = len * 0.55;
  const line2In = useSpring(half, 12);
  const said = interpolate(frame, [8, 16, half - 6, half], [0, 1, 1, 0], clamp);
  const got = spring({ frame: frame - half, fps: FPS, config: { damping: 11 } });
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 110, left: 80, right: 80 }}>
        <Pop>
          <Pill>
            <Icon name="sparkles" size={28} color={P.violet} stroke={2.4} />
            {badge.toUpperCase()}
          </Pill>
        </Pop>
        <div style={{ marginTop: 24, fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.04, color: P.ink }}>
          <Pop delay={4}>{headline[0]}</Pop>
          <div style={{ opacity: line2In, transform: `scale(${0.6 + 0.4 * line2In})`, transformOrigin: "left center" }}>
            <GradientText>{headline[1]}</GradientText>
          </div>
        </div>
      </div>
      <Phone bare width={560} tilt={-8} style={{ position: "absolute", left: 260, top: 470, transform: `translateY(${(1 - phoneIn) * 1300}px)` }}>
        <OffthreadVideo src={staticFile(recording!)} startFrom={Math.round(recordingStartSec * FPS)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </Phone>
      <div style={{ position: "absolute", left: 60, right: 60, bottom: 150, display: "flex", justifyContent: "center" }}>
        {frame < half ? (
          <div style={{ opacity: said, background: "#F1EEFF", color: "#2A2550", fontSize: 40, lineHeight: 1.35, padding: "22px 30px", borderRadius: 28, boxShadow: "0 14px 34px rgba(108,92,231,0.2)", textAlign: "center" }}>
            <b style={{ color: P.violet }}>🎙 You say: </b>“{plain(spoken)}”
          </div>
        ) : (
          <div style={{ opacity: Math.min(1, got * 1.5), transform: `scale(${0.8 + 0.2 * got})`, background: P.greenBg, border: "3px solid rgba(25,179,107,0.4)", fontSize: 42, fontWeight: 700, lineHeight: 1.35, padding: "22px 30px", borderRadius: 28, boxShadow: "0 14px 34px rgba(25,179,107,0.25)", textAlign: "center" }}>
            <span style={{ color: P.green }}>✓ LemmeType writes: </span>“{written}”
          </div>
        )}
      </div>
      <div style={{ position: "absolute", left: 10, top: 1330, transform: `translateX(${(1 - phoneIn) * -500}px)` }}>
        <Mascot size={200} wave={got > 0.5 ? 25 + Math.sin(frame / 3) * 25 : 10} talk={frame < half ? Math.abs(Math.sin(frame / 2.2)) : 0} blink={blinkAt(frame)} />
      </div>
    </AbsoluteFill>
  );
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const useSpring = (delay = 0, damping = 12) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass: 0.7 } });
};

/** Pops in with a little overshoot. */
const Pop: React.FC<{ delay?: number; from?: "up" | "left" | "scale"; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, from = "up", children, style }) => {
  const s = useSpring(delay);
  const t = from === "up" ? `translateY(${(1 - s) * 80}px)` : from === "left" ? `translateX(${(1 - s) * -160}px)` : `scale(${0.4 + 0.6 * s})`;
  return <div style={{ opacity: Math.min(1, s * 1.6), transform: t, ...style }}>{children}</div>;
};

const blinkAt = (frame: number) => (frame % 75 > 70 ? 1 : 0);

// ---------------- scenes ----------------

const Hook: React.FC<PromoReelProps> = ({ hook, shout, nativeLine, voice }) => {
  const frame = useCurrentFrame();
  const mascotIn = useSpring(8, 9);
  const shoutIn = useSpring(SHOUT_AT, 10);
  const shake = frame > SHOUT_AT && frame < SHOUT_AT + 12 ? Math.sin(frame * 2.2) * 8 : 0;
  const talk = mouth(voice?.shout, frame, SHOUT_AT) ?? (frame > SHOUT_AT ? Math.abs(Math.sin(frame / 2.5)) : 0);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 150, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <BrandRow size={0.9} />
      </div>
      <div style={{ position: "absolute", top: 400, left: 80, right: 80, textAlign: "center" }}>
        {nativeLine ? (
          <Pop delay={-8}>
            <div style={{ fontSize: 58, fontWeight: 700, color: P.deepTeal, marginBottom: 24 }}>{nativeLine}</div>
          </Pop>
        ) : null}
        <Pop delay={nativeLine ? -2 : -8} from="scale">
          <div style={{ fontSize: 112, fontWeight: 800, lineHeight: 1.02, letterSpacing: -4, color: P.ink }}>{hook[0]}</div>
        </Pop>
        <Pop delay={nativeLine ? 4 : -6} from="scale">
          <div style={{ fontSize: 112, fontWeight: 800, lineHeight: 1.02, letterSpacing: -4 }}>
            <GradientText>{hook[1]}</GradientText>
          </div>
        </Pop>
      </div>
      <div style={{ position: "absolute", left: "50%", top: 1060, transform: `translateX(-50%) translateY(${(1 - mascotIn) * 700}px) rotate(${shake * 0.6}deg)` }}>
        <Mascot size={330} wave={20 + Math.sin(frame / 3) * 22} talk={talk} blink={blinkAt(frame)} mood={frame < SHOUT_AT ? "wow" : "happy"} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 560,
          bottom: 1920 - 1040,
          maxWidth: 470,
          transform: `scale(${shoutIn}) rotate(-6deg)`,
          transformOrigin: "bottom left",
          background: P.ink,
          color: "#fff",
          fontSize: shout.length > 12 ? 46 : 54,
          lineHeight: 1.15,
          fontWeight: 800,
          padding: "22px 34px",
          borderRadius: 34,
          boxShadow: "0 16px 36px rgba(10,26,23,0.3)",
        }}
      >
        {shout}
      </div>
      <Burst size={150} progress={shoutIn} style={{ position: "absolute", left: 500, top: 840 }} />
    </AbsoluteFill>
  );
};

const Demo: React.FC<PromoReelProps> = (p) => {
  const { badge, headline, spoken, written, voice } = p;
  const frame = useCurrentFrame();
  const tokens = tokenize(spoken);
  const phoneIn = useSpring(0, 14);
  const { start: typingStart, end: typingEnd } = typing(p);
  const progress = interpolate(frame, [typingStart, typingEnd], [0, 1], clamp);
  // Words land as the mascot says them (a word shows once its share of the line has been spoken).
  const visible = voice?.demo ? (frame < typingStart ? 0 : Math.min(tokens.length, wordsAt(tokens, progress) + 1)) : Math.ceil(progress * tokens.length);
  const talk = mouth(voice?.demo, frame, typingStart);
  const strike = interpolate(frame, [typingEnd + 8, typingEnd + 14], [0, 1], clamp);
  const fade = interpolate(frame, [typingEnd + 20, typingEnd + 34], [0, 1], clamp);
  const writtenIn = spring({ frame: frame - (typingEnd + 36), fps: FPS, config: { damping: 10, mass: 0.6 } });
  const listening = frame >= typingStart && frame < typingEnd;
  const line2In = useSpring(typingEnd + 36, 12);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 120, left: 80, right: 80 }}>
        <Pop>
          <Pill>
            <Icon name="sparkles" size={28} color={P.violet} stroke={2.4} />
            {badge.toUpperCase()}
          </Pill>
        </Pop>
        <div style={{ marginTop: 30, fontSize: 96, fontWeight: 800, letterSpacing: -3.5, lineHeight: 1.04, color: P.ink }}>
          <Pop delay={4}>{headline[0]}</Pop>
          <div style={{ opacity: line2In, transform: `scale(${0.6 + 0.4 * line2In})`, transformOrigin: "left center" }}>
            <GradientText>{headline[1]}</GradientText>
          </div>
        </div>
      </div>
      <Phone width={620} tilt={-10} style={{ position: "absolute", left: 230, top: 560, transform: `translateY(${(1 - phoneIn) * 1300}px)` }}>
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <AppHeader size={1.3} />
          <div style={{ display: "flex", justifyContent: "center", height: 60, marginBottom: 18 }}>
            {listening ? <Waveform bars={30} height={56} phase={frame / 3} color={P.violet} /> : <div style={{ fontSize: 30, color: P.muted, fontWeight: 600 }}>{frame < typingStart ? "Tap to talk" : "Done"}</div>}
          </div>
          <SaidBubble tokens={tokens} visibleWords={visible} strike={strike} fade={fade} size={spoken.length > 110 ? 30 : spoken.length > 70 ? 34 : 38} />
          <div style={{ display: "flex", justifyContent: "center", margin: "16px 0", opacity: writtenIn }}>
            <Icon name="arrowDown" size={60} color={P.violet} stroke={2.6} />
          </div>
          <div style={{ opacity: Math.min(1, writtenIn * 1.5) }}>
            <WrittenBubble text={written} size={written.length > 90 ? 32 : written.length > 55 ? 37 : 42} scale={0.7 + 0.3 * writtenIn} />
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ display: "flex", justifyContent: "center" }}>
            <MicButton size={130} pulse={listening ? (Math.sin(frame / 4) + 1) / 2 : 0} />
          </div>
        </div>
      </Phone>
      <div style={{ position: "absolute", left: 30, top: 1430, transform: `translateX(${(1 - phoneIn) * -500}px)` }}>
        <Mascot size={240} wave={writtenIn > 0.5 ? 25 + Math.sin(frame / 3) * 25 : 10} talk={talk ?? (listening ? Math.abs(Math.sin(frame / 2.2)) : 0)} blink={blinkAt(frame)} mood={writtenIn > 0.3 && writtenIn < 0.95 ? "wow" : "happy"} />
      </div>
      <Burst size={160} progress={interpolate(frame, [typingEnd + 40, typingEnd + 52], [0, 1], clamp)} style={{ position: "absolute", right: 70, top: 1020 }} color={P.green} />
    </AbsoluteFill>
  );
};

const Features: React.FC<PromoReelProps> = ({ features }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 200, left: 80, right: 80 }}>
        <Pop>
          <div style={{ fontSize: 92, fontWeight: 800, letterSpacing: -3, lineHeight: 1.05, color: P.ink }}>
            Why you'll <GradientText>keep it.</GradientText>
          </div>
        </Pop>
      </div>
      <div style={{ position: "absolute", top: 560, left: 80, right: 80, display: "flex", flexDirection: "column", gap: 54 }}>
        {features.slice(0, 3).map((f, i) => (
          <Pop key={f.title} delay={8 + i * 9} from="left">
            <div style={{ background: "rgba(255,255,255,0.85)", borderRadius: 36, padding: "30px 34px", boxShadow: "0 16px 40px rgba(10,26,23,0.08)", transform: "scale(1.22)", transformOrigin: "left center", width: "82%" }}>
              <FeatureRow {...f} />
            </div>
          </Pop>
        ))}
      </div>
      <div style={{ position: "absolute", right: 40, top: 1380 }}>
        <Mascot size={260} wave={25 + Math.sin(frame / 3) * 25} blink={blinkAt(frame)} />
      </div>
    </AbsoluteFill>
  );
};

const Cta: React.FC<PromoReelProps> = ({ ctaTitle, ctaNote, officialBadge }) => {
  const frame = useCurrentFrame();
  const bob = Math.sin(frame / 6) * 10;
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div style={{ position: "absolute", top: 330, display: "flex", flexDirection: "column", alignItems: "center", gap: 46, left: 70, right: 70, textAlign: "center" }}>
        <Pop from="scale">
          <BrandRow size={1.25} />
        </Pop>
        <Pop delay={6}>
          <div style={{ fontSize: 104, fontWeight: 800, letterSpacing: -4, lineHeight: 1.04, color: P.ink }}>{ctaTitle}</div>
        </Pop>
        <Pop delay={12}>
          <Pill tone="teal" style={{ fontSize: 34, letterSpacing: 0.5, padding: "16px 32px" }}>
            <Icon name="trial" size={36} color={P.deepTeal} stroke={2.2} />
            {ctaNote}
          </Pill>
        </Pop>
        <Pop delay={18}>
          <div style={{ transform: `translateY(${bob}px)` }}>
            <AppStoreBadge height={140} official={officialBadge} />
          </div>
        </Pop>
        <Pop delay={24}>
          <div style={{ fontSize: 52, fontWeight: 800, color: P.deepTeal }}>Link in bio ↗</div>
        </Pop>
        <Pop delay={28}>
          <AndroidSoon height={90} />
        </Pop>
      </div>
      <div style={{ position: "absolute", left: 60, top: 1500 }}>
        <Mascot size={220} wave={25 + Math.sin(frame / 3) * 25} blink={blinkAt(frame)} />
      </div>
    </AbsoluteFill>
  );
};

/** 1080x1920 animated promo reel: hook, live demo on a phone, features, call to action. */
export const PromoReel: React.FC<PromoReelProps> = (p) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const s = (sec: number) => Math.round(sec * FPS);
  const d = demoLen(p);
  // A licensed track if one was picked; otherwise LemmeType's own generated beat. null = silent.
  const music = p.music === undefined ? "audio/bed.wav" : p.music;
  const h = hookLen(p);
  const starts = [0, s(h), s(h + d), s(h + d + T.features)];
  const lens = [s(h), s(d), s(T.features), durationInFrames - starts[3]];
  // The mascot's lines, and when they play (frames from the start of the reel).
  const lines: Array<{ v: Voiceover; at: number }> = [];
  if (p.voice?.shout) lines.push({ v: p.voice.shout, at: SHOUT_AT });
  if (p.voice?.demo && !p.recording) lines.push({ v: p.voice.demo, at: starts[1] + TYPING_START });
  // Music dips under the voice so the words are clear.
  const duck = (f: number) => (lines.some(({ v, at }) => f >= at - 4 && f < at + voiceFrames(v) + 6) ? 0.3 : 1);
  const scenes = [Hook, p.recording ? RecordedDemo : Demo, Features, Cta];
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: P.ink }}>
      <Backdrop width={1080} height={1920} drift={Math.sin(frame / 40)} />
      {music ? (
        <Audio src={staticFile(music)} volume={(f) => (p.music ? 0.5 : 0.55) * duck(f) * interpolate(f, [0, 15, durationInFrames - 30, durationInFrames - 1], [0, 1, 1, 0], clamp)} />
      ) : null}
      {p.sfx === false ? null : soundCues(p, starts).map((c, i) => (
        <Sequence key={`sfx${i}`} from={c.at} layout="none">
          <Audio src={staticFile(`audio/${c.sound}.wav`)} volume={Math.min(1, c.volume * 1.5)} />
        </Sequence>
      ))}
      {lines.map(({ v, at }, i) => (
        <Sequence key={`vo${i}`} from={at} layout="none">
          <Audio src={staticFile(v.src)} volume={1} />
        </Sequence>
      ))}
      {scenes.map((Scene, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={lens[i]}>
          <SceneFade len={lens[i]} first={i === 0}>
            <Scene {...p} />
          </SceneFade>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

const SceneFade: React.FC<{ len: number; first?: boolean; children: React.ReactNode }> = ({ len, first, children }) => {
  const frame = useCurrentFrame();
  // The first scene doesn't fade in, so frame 0 (often used as the thumbnail) is never blank.
  const o = first ? interpolate(frame, [len - 6, len], [1, 0], clamp) : interpolate(frame, [0, 6, len - 6, len], [0, 1, 1, 0], clamp);
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};
