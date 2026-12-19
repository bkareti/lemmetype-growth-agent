import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFonts } from "./fonts";
import { C, FONT, GRADIENT } from "./theme";

export type ReelScene = {
  kind: "hook" | "demo" | "text" | "cta";
  onScreen: string;
  subtitle: string;
  durationSec: number;
  spoken: string | null;
  written: string | null;
  /** Optional screen recording in public/ (e.g. "screens/clean-mode.mp4"). */
  recording?: string | null;
};

export type ReelProps = {
  scenes: ReelScene[];
  nativeLine: string | null;
  ctaFooter: string;
  /** Background track in public/ (e.g. "music/calm.mp3"), or null for a silent reel. */
  music?: string | null;
};

loadFonts();

const FPS = 30;
export const reelDurationInFrames = (scenes: ReelScene[]) => Math.round(scenes.reduce((s, x) => s + x.durationSec, 0) * FPS);

const Pop: React.FC<{ children: React.ReactNode; delay?: number }> = ({ children, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 200 } });
  return <div style={{ opacity: s, transform: `translateY(${(1 - s) * 40}px)` }}>{children}</div>;
};

/** Words appear one by one over `seconds`. */
const TypeOn: React.FC<{ text: string; seconds: number; delay?: number }> = ({ text, seconds, delay = 0 }) => {
  const frame = useCurrentFrame();
  const words = text.split(" ");
  const shown = Math.floor(interpolate(frame - delay, [0, seconds * FPS], [0, words.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return <>{words.slice(0, shown).join(" ")}</>;
};

const Subtitle: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", left: 72, right: 72, bottom: 220, display: "flex", justifyContent: "center" }}>
    <div style={{ background: "rgba(2,112,95,0.94)", color: C.white, fontSize: 46, fontWeight: 600, lineHeight: 1.3, padding: "18px 30px", borderRadius: 20, textAlign: "center" }}>
      {text}
    </div>
  </div>
);

const Brand: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <div style={{ position: "absolute", top: 110, left: 72, display: "flex", alignItems: "center", gap: 20 }}>
    <Img src={staticFile("logo.png")} style={{ width: 72, height: 72, borderRadius: 18 }} />
    <div style={{ fontSize: 40, fontWeight: 800, color: dark ? C.ink : C.white }}>LemmeType</div>
  </div>
);

const Hook: React.FC<{ scene: ReelScene; nativeLine: string | null }> = ({ scene, nativeLine }) => (
  <AbsoluteFill style={{ background: GRADIENT, padding: 72, justifyContent: "center", color: C.white }}>
    <Brand />
    {nativeLine ? (
      <Pop>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.35, marginBottom: 48 }}>{nativeLine}</div>
      </Pop>
    ) : null}
    <Pop delay={nativeLine ? 20 : 0}>
      <div style={{ fontSize: 104, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{scene.onScreen}</div>
    </Pop>
  </AbsoluteFill>
);

const TextScene: React.FC<{ scene: ReelScene }> = ({ scene }) => (
  <AbsoluteFill style={{ background: C.mint, padding: 72, justifyContent: "center" }}>
    <Brand dark />
    <Pop>
      <div style={{ fontSize: 96, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, color: C.deepTeal }}>{scene.onScreen}</div>
    </Pop>
  </AbsoluteFill>
);

/**
 * Demo scene. With a screen recording it plays the recording in a phone frame.
 * Without one it draws a labelled illustration: what you say, then what LemmeType writes.
 */
const Demo: React.FC<{ scene: ReelScene }> = ({ scene }) => {
  const half = (scene.durationSec * FPS) / 2;
  if (scene.recording) {
    return (
      <AbsoluteFill style={{ background: C.ink, alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 720, height: 1480, borderRadius: 80, overflow: "hidden", border: "14px solid #1d2b28" }}>
          <OffthreadVideo src={staticFile(scene.recording)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: C.ink, padding: 72, paddingTop: 520, color: C.white, gap: 40 }}>
      <Brand />
      <div style={{ fontSize: 56, fontWeight: 800, color: C.teal }}>{scene.onScreen}</div>
      <div style={{ background: "#1d2b28", borderRadius: 36, padding: 40 }}>
        <div style={{ fontSize: 30, fontWeight: 600, opacity: 0.6, marginBottom: 16 }}>🎙 You say</div>
        <div style={{ fontSize: 46, lineHeight: 1.35, fontStyle: "italic" }}>
          <TypeOn text={scene.spoken ?? ""} seconds={half / FPS - 0.3} />
        </div>
      </div>
      <Sequence from={Math.round(half)} layout="none">
        <Pop>
          <div style={{ background: C.white, color: C.ink, borderRadius: 36, padding: 40 }}>
            <div style={{ fontSize: 30, fontWeight: 600, color: C.deepTeal, marginBottom: 16 }}>✍️ LemmeType writes</div>
            <div style={{ fontSize: 46, lineHeight: 1.35 }}>{scene.written}</div>
          </div>
        </Pop>
      </Sequence>
      <div style={{ position: "absolute", top: 126, right: 72, fontSize: 24, opacity: 0.55 }}>Illustration</div>
    </AbsoluteFill>
  );
};

const Cta: React.FC<{ scene: ReelScene; footer: string }> = ({ scene, footer }) => (
  <AbsoluteFill style={{ background: GRADIENT, alignItems: "center", justifyContent: "center", color: C.white, padding: 72, textAlign: "center", gap: 40 }}>
    <Pop>
      <Img src={staticFile("logo.png")} style={{ width: 200, height: 200, borderRadius: 48 }} />
    </Pop>
    <Pop delay={8}>
      <div style={{ fontSize: 88, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2 }}>{scene.onScreen}</div>
    </Pop>
    <Pop delay={16}>
      <div style={{ fontSize: 44, fontWeight: 600, background: "rgba(255,255,255,0.16)", padding: "20px 40px", borderRadius: 999 }}>{footer}</div>
    </Pop>
  </AbsoluteFill>
);

/** 1080x1920 reel, 30 fps. Captions are burned in from each scene's subtitle. */
export const Reel: React.FC<ReelProps> = ({ scenes, nativeLine, ctaFooter, music }) => {
  const { durationInFrames } = useVideoConfig();
  let from = 0;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, background: C.ink }}>
      {music ? (
        <Audio
          src={staticFile(music)}
          volume={(f) =>
            0.35 *
            interpolate(f, [0, 15, durationInFrames - 30, durationInFrames - 1], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
          }
        />
      ) : null}
      {scenes.map((scene, i) => {
        const dur = Math.round(scene.durationSec * FPS);
        const el = (
          <Sequence key={i} from={from} durationInFrames={dur}>
            {scene.kind === "hook" ? <Hook scene={scene} nativeLine={nativeLine} /> : null}
            {scene.kind === "text" ? <TextScene scene={scene} /> : null}
            {scene.kind === "demo" ? <Demo scene={scene} /> : null}
            {scene.kind === "cta" ? <Cta scene={scene} footer={ctaFooter} /> : null}
            <Subtitle text={scene.subtitle} />
          </Sequence>
        );
        from += dur;
        return el;
      })}
    </AbsoluteFill>
  );
};
