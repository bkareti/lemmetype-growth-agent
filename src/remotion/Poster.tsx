import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { loadFonts } from "./fonts";
import { C, FONT, GRADIENT } from "./theme";

export type PosterProps = {
  headline: string;
  body: string;
  nativeLine: string | null;
  index: number; // 1-based
  count: number;
  footer: string;
  pillarLabel: string;
};

loadFonts();

/** 1080x1350 poster or carousel slide. */
export const Poster: React.FC<PosterProps> = ({ headline, body, nativeLine, index, count, footer, pillarLabel }) => {
  const first = index === 1;
  return (
    <AbsoluteFill style={{ background: first ? GRADIENT : C.mint, fontFamily: FONT, padding: 96, color: first ? C.white : C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <Img src={staticFile("logo.png")} style={{ width: 88, height: 88, borderRadius: 22 }} />
        <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -0.5 }}>LemmeType</div>
        <div style={{ marginLeft: "auto", fontSize: 28, fontWeight: 600, opacity: 0.8 }}>
          {count > 1 ? `${index}/${count}` : pillarLabel}
        </div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 40 }}>
        {first && nativeLine ? (
          <div style={{ fontSize: 52, fontWeight: 700, lineHeight: 1.35, opacity: 0.92 }}>{nativeLine}</div>
        ) : null}
        <div style={{ fontSize: first ? 104 : 88, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2, color: first ? C.white : C.deepTeal }}>
          {headline}
        </div>
        <div style={{ fontSize: 44, fontWeight: 400, lineHeight: 1.4, color: first ? C.white : C.ink, opacity: first ? 0.92 : 1 }}>{body}</div>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 32,
          fontWeight: 600,
          borderTop: `3px solid ${first ? "rgba(255,255,255,0.35)" : "rgba(2,112,95,0.25)"}`,
          paddingTop: 32,
        }}
      >
        <span>{footer}</span>
        <span style={{ opacity: 0.8 }}>{count > 1 && index < count ? "Swipe →" : "lemmetype.com"}</span>
      </div>
    </AbsoluteFill>
  );
};
