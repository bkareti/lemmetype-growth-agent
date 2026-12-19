import React from "react";
import { AbsoluteFill, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFonts } from "./fonts";
import { AndroidSoon, AppStoreBadge, Backdrop, BrandRow, P } from "./kit";
import { FONT } from "./theme";

loadFonts();

export type StoryClip = { src: string; frames: number; lines: string[] };
export type StoryVideoProps = { clips: StoryClip[]; hook: string; ctaNote: string };

const FPS = 30;
/** Frames two clips overlap: a short dissolve that hides the seam without losing words. */
export const XFADE = 4;
const END = Math.round(2.8 * FPS);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export function storyStarts(clips: StoryClip[]) {
  const starts: number[] = [];
  let t = 0;
  for (const c of clips) {
    starts.push(t);
    t += c.frames - XFADE;
  }
  return { starts, end: t + XFADE };
}
export const storyFrames = (p: StoryVideoProps) => storyStarts(p.clips).end + END - XFADE;

/** Burned-in captions (most people watch with the sound off). Lines share the clip's middle part. */
const Captions: React.FC<{ lines: string[]; len: number }> = ({ lines, len }) => {
  const frame = useCurrentFrame();
  if (!lines.length) return null;
  const a = len * 0.06;
  const b = len * 0.94;
  const share = (b - a) / lines.length;
  const k = Math.min(lines.length - 1, Math.max(0, Math.floor((frame - a) / share)));
  const o = interpolate(frame, [a, a + 4, b - 4, b], [0, 1, 1, 0], clamp);
  return (
    <div style={{ position: "absolute", left: 70, right: 70, bottom: 360, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ background: "rgba(10,26,23,0.72)", color: "#fff", fontSize: 50, fontWeight: 700, lineHeight: 1.3, padding: "16px 28px", borderRadius: 22, textAlign: "center" }}>{lines[k]}</div>
    </div>
  );
};

const Hook: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const s = spring({ frame, fps: FPS, config: { damping: 12 } });
  const o = interpolate(frame, [0, 2, 60, 70], [1, 1, 1, 0], clamp);
  return (
    <div style={{ position: "absolute", top: 230, left: 60, right: 60, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ transform: `scale(${0.85 + 0.15 * s})`, background: "#fff", color: P.ink, fontSize: 66, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1.12, padding: "22px 34px", borderRadius: 28, textAlign: "center", boxShadow: "0 14px 40px rgba(0,0,0,0.25)" }}>
        {text}
      </div>
    </div>
  );
};

const EndCard: React.FC<{ ctaNote: string }> = ({ ctaNote }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, XFADE + 2], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <Backdrop width={1080} height={1920} drift={0} />
      <div style={{ position: "absolute", top: 520, left: 70, right: 70, display: "flex", flexDirection: "column", alignItems: "center", gap: 48, textAlign: "center" }}>
        <BrandRow size={1.25} />
        <div style={{ fontSize: 40, fontWeight: 700, color: P.deepTeal }}>{ctaNote}</div>
        <AppStoreBadge height={140} />
        <div style={{ fontSize: 52, fontWeight: 800, color: P.deepTeal }}>Link in bio ↗</div>
        <AndroidSoon height={86} />
      </div>
      <div style={{ position: "absolute", bottom: 90, left: 0, right: 0, textAlign: "center", fontSize: 28, color: P.muted }}>Characters are AI-generated</div>
    </AbsoluteFill>
  );
};

/** Joins the AI-generated clips with short dissolves, captions, a hook and an end card. */
export const StoryVideo: React.FC<StoryVideoProps> = ({ clips, hook, ctaNote }) => {
  const { durationInFrames } = useVideoConfig();
  const { starts, end } = storyStarts(clips);
  return (
    <AbsoluteFill style={{ background: "#000", fontFamily: FONT }}>
      {clips.map((c, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={c.frames}>
          <Clip clip={c} first={i === 0} last={i === clips.length - 1} />
        </Sequence>
      ))}
      <Sequence from={0} durationInFrames={75}>
        <Hook text={hook} />
      </Sequence>
      <Sequence from={end - XFADE} durationInFrames={durationInFrames - (end - XFADE)}>
        <EndCard ctaNote={ctaNote} />
      </Sequence>
    </AbsoluteFill>
  );
};

const Clip: React.FC<{ clip: StoryClip; first: boolean; last: boolean }> = ({ clip, first, last }) => {
  const frame = useCurrentFrame();
  const len = clip.frames;
  // Fade picture and sound in/out over the overlap so the join is smooth.
  const o = interpolate(frame, [0, first ? 0.01 : XFADE, len - (last ? 0.01 : XFADE), len], [first ? 1 : 0, 1, 1, last ? 1 : 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <OffthreadVideo src={staticFile(clip.src)} volume={(f) => interpolate(f, [0, XFADE, len - XFADE, len], [first ? 1 : 0, 1, 1, last ? 1 : 0], clamp)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      <Captions lines={clip.lines} len={len} />
    </AbsoluteFill>
  );
};
