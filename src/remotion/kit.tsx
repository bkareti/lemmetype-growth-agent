/**
 * Building blocks for the promo posters and reels: a 3D phone, the "Lemme" mic mascot,
 * line icons, speech bubbles and store badges. Everything is drawn in code (CSS + SVG):
 * no stock images, no paid APIs, no third-party app logos.
 */
import React from "react";
import { Img, staticFile } from "remotion";
import { C } from "./theme";

export const P = {
  ...C,
  bg: "#F3FBF9",
  lilac: "#EEF0FF",
  violet: "#6C5CE7",
  green: "#19B36B",
  greenBg: "#E7F8EF",
  red: "#E5484D",
  redBg: "#FDECEC",
  amberBg: "#FFF1C2",
};

/** Teal-to-violet accent used for the key word of a headline. */
export const ACCENT = "linear-gradient(95deg, #03A58D 0%, #1F8FD6 55%, #6C5CE7 100%)";

export const GradientText: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ background: ACCENT, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", ...style }}>{children}</span>
);

/** Soft gradient backdrop with blurred colour blobs and a wave at the bottom. */
export const Backdrop: React.FC<{ width: number; height: number; drift?: number }> = ({ width, height, drift = 0 }) => (
  <div style={{ position: "absolute", inset: 0, background: P.bg, overflow: "hidden" }}>
    <div style={{ position: "absolute", width: 900, height: 900, borderRadius: 999, left: -300 + drift * 40, top: -320, background: "radial-gradient(circle, rgba(3,165,141,0.22), rgba(3,165,141,0) 65%)" }} />
    <div style={{ position: "absolute", width: 1000, height: 1000, borderRadius: 999, right: -380 - drift * 30, top: height * 0.25, background: "radial-gradient(circle, rgba(108,92,231,0.18), rgba(108,92,231,0) 65%)" }} />
    <div style={{ position: "absolute", width: 800, height: 800, borderRadius: 999, left: width * 0.2, bottom: -420, background: "radial-gradient(circle, rgba(31,143,214,0.16), rgba(31,143,214,0) 65%)" }} />
    <svg width={width} height={260} viewBox={`0 0 ${width} 260`} style={{ position: "absolute", left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="wave" x1="0" x2="1">
          <stop offset="0" stopColor="#03A58D" stopOpacity="0.16" />
          <stop offset="1" stopColor="#6C5CE7" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <path d={`M0 ${150 + drift * 10} C ${width * 0.3} 60, ${width * 0.6} 240, ${width} 90 L ${width} 260 L 0 260 Z`} fill="url(#wave)" />
      <path d={`M0 210 C ${width * 0.35} 150, ${width * 0.7} 260, ${width} 170 L ${width} 260 L 0 260 Z`} fill="url(#wave)" />
    </svg>
  </div>
);

export const BrandRow: React.FC<{ tagline?: string; size?: number }> = ({ tagline = "VOICE TO TEXT FOR IPHONE", size = 1 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 22 * size }}>
    <Img src={staticFile("logo.png")} style={{ width: 92 * size, height: 92 * size, borderRadius: 24 * size, boxShadow: "0 10px 30px rgba(3,165,141,0.35)" }} />
    <div>
      <div style={{ fontSize: 50 * size, fontWeight: 800, letterSpacing: -1, color: P.ink, lineHeight: 1 }}>LemmeType</div>
      <div style={{ fontSize: 17 * size, fontWeight: 600, letterSpacing: 5 * size, color: P.muted, marginTop: 10 * size }}>{tagline}</div>
    </div>
  </div>
);

export const Pill: React.FC<{ children: React.ReactNode; tone?: "teal" | "light" | "dark"; style?: React.CSSProperties }> = ({ children, tone = "light", style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 12,
      fontSize: 24,
      fontWeight: 700,
      letterSpacing: 2.5,
      padding: "12px 24px",
      borderRadius: 999,
      color: tone === "dark" ? P.white : P.deepTeal,
      background: tone === "teal" ? "rgba(3,165,141,0.12)" : tone === "dark" ? P.ink : "rgba(255,255,255,0.8)",
      border: tone === "light" ? "2px solid rgba(3,165,141,0.35)" : "none",
      boxShadow: tone === "light" ? "0 6px 20px rgba(10,26,23,0.06)" : "none",
      ...style,
    }}
  >
    {children}
  </div>
);

// ---------- icons (simple line icons, 24-unit grid) ----------
type IconName = "sparkles" | "eraser" | "undo" | "translate" | "tone" | "lock" | "noads" | "bolt" | "mic" | "check" | "arrowDown" | "trial";
const ICON_PATHS: Record<IconName, React.ReactNode> = {
  sparkles: (
    <>
      <path d="M10 3l1.8 4.7L16.5 9.5l-4.7 1.8L10 16l-1.8-4.7L3.5 9.5l4.7-1.8z" />
      <path d="M18 14l.9 2.1 2.1.9-2.1.9L18 20l-.9-2.1-2.1-.9 2.1-.9z" />
    </>
  ),
  eraser: (
    <>
      <path d="M4 15l8.5-8.5a2 2 0 012.8 0l3.2 3.2a2 2 0 010 2.8L13 18H7z" />
      <path d="M10 9l5 5M7 18h13" />
    </>
  ),
  undo: (
    <>
      <path d="M9 7L4 12l5 5" />
      <path d="M4 12h10a6 6 0 010 12" transform="translate(0,-6)" />
    </>
  ),
  translate: (
    <>
      <path d="M3 5h10M8 3v2M5 5c1 4 3.5 6.5 7 8M11 5c-1 4-3.5 6.5-7 8" />
      <path d="M13 21l4-9 4 9M14.5 18h5" />
    </>
  ),
  tone: (
    <>
      <path d="M4 7h16M4 12h10M4 17h6" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2.5" />
      <path d="M8 10V7a4 4 0 018 0v3" />
    </>
  ),
  noads: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6l12 12" />
    </>
  ),
  bolt: <path d="M13 3L5 13h6l-1 8 8-10h-6z" />,
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  arrowDown: <path d="M12 4v15M6 13l6 6 6-6" />,
  trial: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2.5" />
      <path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4" />
    </>
  ),
};
export const Icon: React.FC<{ name: IconName; size?: number; color?: string; stroke?: number }> = ({ name, size = 40, color = P.deepTeal, stroke = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
    {ICON_PATHS[name]}
  </svg>
);

export const FeatureRow: React.FC<{ icon: IconName; title: string; text: string; style?: React.CSSProperties }> = ({ icon, title, text, style }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 26, ...style }}>
    <div
      style={{
        width: 88,
        height: 88,
        flex: "0 0 88px",
        borderRadius: 26,
        background: "linear-gradient(145deg, #FFFFFF, #E8F6F2)",
        boxShadow: "0 10px 24px rgba(2,112,95,0.14), inset 0 1px 0 #fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={icon} size={44} color={P.teal} stroke={2.1} />
    </div>
    <div>
      <div style={{ fontSize: 34, fontWeight: 800, color: P.ink, letterSpacing: -0.5 }}>{title}</div>
      <div style={{ fontSize: 26, color: P.muted, marginTop: 4, lineHeight: 1.3 }}>{text}</div>
    </div>
  </div>
);

// ---------- speech ----------
/** Words of what was said. Words in [brackets] are the ones LemmeType drops (fillers, corrected words). */
export type SpokenToken = { text: string; drop?: boolean };
export const tokenize = (spoken: string): SpokenToken[] =>
  spoken
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const m = /^\[(.+)\]([.,!?…]*)$/.exec(w);
      return m ? { text: m[1] + m[2], drop: true } : { text: w };
    });

export const Waveform: React.FC<{ bars?: number; height?: number; phase?: number; color?: string }> = ({ bars = 28, height = 44, phase = 0, color = P.teal }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 5, height }}>
    {Array.from({ length: bars }, (_, i) => {
      const h = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.9 + phase) * Math.cos(i * 0.37 + phase * 0.6));
      return <div key={i} style={{ width: 5, height: height * h, borderRadius: 3, background: color, opacity: 0.55 + 0.45 * h }} />;
    })}
  </div>
);

/** "What you say" bubble. strike (0..1) animates the line-through on dropped words. */
export const SaidBubble: React.FC<{ tokens: SpokenToken[]; strike?: number; fade?: number; visibleWords?: number; size?: number; label?: string }> = ({
  tokens,
  strike = 1,
  fade = 0,
  visibleWords,
  size = 30,
  label = "What you say",
}) => (
  <div style={{ background: "#F1EEFF", borderRadius: 28, padding: "22px 26px", boxShadow: "0 8px 24px rgba(108,92,231,0.12)" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
      <div style={{ background: P.violet, borderRadius: 999, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="mic" size={24} color="#fff" stroke={2.4} />
      </div>
      <div style={{ fontSize: size * 0.62, fontWeight: 700, color: P.violet, letterSpacing: 1 }}>{label.toUpperCase()}</div>
    </div>
    <div style={{ fontSize: size, lineHeight: 1.45, color: "#2A2550" }}>
      {tokens.slice(0, visibleWords ?? tokens.length).map((t, i) => (
        <React.Fragment key={i}>
          <span
            style={
              t.drop
                ? {
                    background: `rgba(229,72,77,${0.16 * (1 - fade)})`,
                    color: P.red,
                    borderRadius: 8,
                    padding: "0 4px",
                    textDecoration: strike > 0.5 ? "line-through" : "none",
                    textDecorationThickness: 3,
                    opacity: 1 - fade * 0.75,
                  }
                : undefined
            }
          >
            {t.text}
          </span>{" "}
        </React.Fragment>
      ))}
    </div>
  </div>
);

export const WrittenBubble: React.FC<{ text: string; size?: number; label?: string; scale?: number }> = ({ text, size = 34, label = "LemmeType writes", scale = 1 }) => (
  <div
    style={{
      position: "relative",
      background: P.greenBg,
      border: "2px solid rgba(25,179,107,0.35)",
      borderRadius: 28,
      padding: "22px 26px",
      boxShadow: "0 12px 30px rgba(25,179,107,0.18)",
      transform: `scale(${scale})`,
      transformOrigin: "top center",
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <Icon name="sparkles" size={28} color={P.green} stroke={2.2} />
      <div style={{ fontSize: size * 0.56, fontWeight: 700, color: P.green, letterSpacing: 1 }}>{label.toUpperCase()}</div>
    </div>
    <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.35, color: P.ink }}>{text}</div>
    <div style={{ position: "absolute", right: -14, top: -14, width: 48, height: 48, borderRadius: 999, background: P.green, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 6px 16px rgba(25,179,107,0.4)" }}>
      <Icon name="check" size={30} color="#fff" stroke={3} />
    </div>
  </div>
);

// ---------- phone ----------
/** A phone drawn in CSS, tilted in 3D. Children render on the screen. */
export const Phone: React.FC<{ width?: number; tilt?: number; children: React.ReactNode; style?: React.CSSProperties; bare?: boolean }> = ({ width = 440, tilt = -14, children, style, bare = false }) => {
  const h = width * 2.05;
  return (
    <div style={{ perspective: 2200, ...style }}>
      <div
        style={{
          width,
          height: h,
          borderRadius: width * 0.16,
          padding: width * 0.035,
          background: "linear-gradient(135deg, #D9DEE8 0%, #8E95A6 35%, #E9ECF2 60%, #7C8394 100%)",
          boxShadow: "0 60px 120px rgba(10,26,23,0.28), 0 20px 40px rgba(10,26,23,0.18)",
          transform: `rotateY(${tilt}deg) rotateX(4deg) rotateZ(${tilt * 0.12}deg)`,
          transformStyle: "preserve-3d",
        }}
      >
        <div style={{ width: "100%", height: "100%", borderRadius: width * 0.13, background: "#0B0F14", padding: width * 0.018 }}>
          <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: width * 0.115, overflow: "hidden", background: "linear-gradient(180deg, #FFFFFF 0%, #F2F7FF 100%)" }}>
            <div style={{ position: "absolute", top: width * 0.03, left: "50%", transform: "translateX(-50%)", width: width * 0.3, height: width * 0.075, borderRadius: 999, background: "#0B0F14", zIndex: 3 }} />
            {bare ? (
              // A real screen recording fills the whole screen (it has its own status bar).
              <div style={{ position: "absolute", inset: 0 }}>{children}</div>
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", padding: `${width * 0.04}px ${width * 0.09}px 0`, fontSize: width * 0.04, fontWeight: 700, color: P.ink }}>
                  <span>9:41</span>
                  <span style={{ letterSpacing: 2 }}>▮▮▮</span>
                </div>
                <div style={{ position: "absolute", inset: `${width * 0.15}px ${width * 0.06}px ${width * 0.06}px` }}>{children}</div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AppHeader: React.FC<{ size?: number }> = ({ size = 1 }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12 * size, marginBottom: 22 * size }}>
    <Img src={staticFile("logo.png")} style={{ width: 40 * size, height: 40 * size, borderRadius: 11 * size }} />
    <div style={{ fontSize: 28 * size, fontWeight: 800, color: P.ink }}>LemmeType</div>
  </div>
);

export const MicButton: React.FC<{ size?: number; pulse?: number }> = ({ size = 120, pulse = 0 }) => (
  <div style={{ position: "relative", width: size, height: size }}>
    <div style={{ position: "absolute", inset: -size * 0.25 * (1 + pulse * 0.3), borderRadius: 999, background: `rgba(3,165,141,${0.14 - pulse * 0.08})` }} />
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: 999,
        background: "linear-gradient(145deg, #03A58D, #1F8FD6 60%, #6C5CE7)",
        boxShadow: "0 14px 34px rgba(31,143,214,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name="mic" size={size * 0.48} color="#fff" stroke={2.2} />
    </div>
  </div>
);

// ---------- mascot ----------
/**
 * "Lemme", a friendly cartoon microphone. wave: arm angle in degrees; talk: 0..1 mouth open;
 * blink: 0..1 eyelid; mood: happy | wow.
 */
export const Mascot: React.FC<{ size?: number; wave?: number; talk?: number; blink?: number; mood?: "happy" | "wow"; style?: React.CSSProperties }> = ({
  size = 260,
  wave = 0,
  talk = 0,
  blink = 0,
  mood = "happy",
  style,
}) => (
  <svg width={size} height={size * 1.25} viewBox="0 0 200 250" style={{ overflow: "visible", ...style }}>
    <defs>
      <linearGradient id="mBody" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2CCBB0" />
        <stop offset="1" stopColor="#028C78" />
      </linearGradient>
      <linearGradient id="mGrill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#D9F3EE" />
      </linearGradient>
    </defs>
    <ellipse cx="100" cy="240" rx="58" ry="9" fill="rgba(10,26,23,0.12)" />
    {/* stand */}
    <path d="M100 190 V222 M74 226 H126" stroke="#3B4B47" strokeWidth="9" strokeLinecap="round" />
    <path d="M52 128 a48 48 0 0 0 96 0" fill="none" stroke="#3B4B47" strokeWidth="8" strokeLinecap="round" />
    {/* left arm (static) */}
    <path d="M52 132 q-26 10 -30 34" stroke="#028C78" strokeWidth="11" strokeLinecap="round" fill="none" />
    <circle cx="22" cy="168" r="10" fill="#2CCBB0" />
    {/* right arm (waves) */}
    <g transform={`rotate(${-wave} 148 120)`}>
      <path d="M148 120 q30 -8 36 -40" stroke="#028C78" strokeWidth="11" strokeLinecap="round" fill="none" />
      <circle cx="184" cy="78" r="11" fill="#2CCBB0" />
    </g>
    {/* body */}
    <rect x="52" y="20" width="96" height="160" rx="48" fill="url(#mBody)" />
    <rect x="64" y="30" width="72" height="70" rx="36" fill="url(#mGrill)" />
    {[46, 58, 70, 82].map((y) => (
      <line key={y} x1="74" x2="126" y1={y} y2={y} stroke="#BDE7DF" strokeWidth="3" strokeLinecap="round" />
    ))}
    {/* face */}
    <g>
      <ellipse cx="82" cy="124" rx="9" ry={mood === "wow" ? 12 : 11 * (1 - blink * 0.9)} fill="#0A1A17" />
      <ellipse cx="118" cy="124" rx="9" ry={mood === "wow" ? 12 : 11 * (1 - blink * 0.9)} fill="#0A1A17" />
      <circle cx="85" cy="120" r="3" fill="#fff" opacity={blink > 0.5 ? 0 : 1} />
      <circle cx="121" cy="120" r="3" fill="#fff" opacity={blink > 0.5 ? 0 : 1} />
      <ellipse cx="70" cy="144" rx="9" ry="5" fill="#FF8FA3" opacity="0.7" />
      <ellipse cx="130" cy="144" rx="9" ry="5" fill="#FF8FA3" opacity="0.7" />
      {mood === "wow" ? (
        <ellipse cx="100" cy="152" rx="9" ry="11" fill="#0A1A17" />
      ) : (
        <path d={`M86 146 Q100 ${158 + talk * 10} 114 146 ${talk > 0.05 ? `Q100 ${150 + talk * 4} 86 146` : ""}`} fill={talk > 0.05 ? "#0A1A17" : "none"} stroke="#0A1A17" strokeWidth="4" strokeLinecap="round" />
      )}
    </g>
  </svg>
);

/** Little burst lines, like a cartoon "ta-da". */
export const Burst: React.FC<{ size?: number; color?: string; progress?: number; style?: React.CSSProperties }> = ({ size = 120, color = P.violet, progress = 1, style }) => (
  <svg width={size} height={size} viewBox="-50 -50 100 100" style={{ overflow: "visible", ...style }}>
    {[-60, -20, 20].map((a, i) => {
      const r1 = 18 + 10 * progress;
      const r2 = r1 + 22 * progress;
      const rad = (a * Math.PI) / 180;
      return <line key={i} x1={Math.cos(rad) * r1} y1={Math.sin(rad) * r1} x2={Math.cos(rad) * r2} y2={Math.sin(rad) * r2} stroke={color} strokeWidth="7" strokeLinecap="round" opacity={progress} />;
    })}
  </svg>
);

// ---------- badges ----------
/**
 * Apple's official "Download on the App Store" badge (public/badges/app-store.svg, from
 * developer.apple.com), used unmodified as Apple's marketing guidelines require. Only its height
 * changes; Apple asks for clear space around it, which the layouts leave.
 */
export const AppStoreBadge: React.FC<{ height?: number; official?: boolean }> = ({ height = 96 }) => (
  <Img src={staticFile("badges/app-store.svg")} style={{ height, width: height * (119.66407 / 40) }} />
);

/**
 * Android placeholder in the same black badge shape as the App Store badge. It is not Google's
 * Play badge: that artwork may only be used for apps on Google Play (and comes from Google's
 * Partner Marketing Hub). Swap in the official badge once the Android app is listed.
 */
export const AndroidSoon: React.FC<{ height?: number }> = ({ height = 96 }) => (
  <div style={{ position: "relative" }}>
    <div
      style={{
        height,
        display: "flex",
        alignItems: "center",
        gap: height * 0.16,
        background: "#000",
        color: "#fff",
        borderRadius: height * 0.18,
        border: "2px solid #A6A6A6",
        padding: `0 ${height * 0.32}px 0 ${height * 0.24}px`,
      }}
    >
      <svg width={height * 0.46} height={height * 0.46} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
        <path d="M10.5 18.5h3" />
      </svg>
      <div style={{ lineHeight: 1.05 }}>
        <div style={{ fontSize: height * 0.19, fontWeight: 600 }}>Android app</div>
        <div style={{ fontSize: height * 0.34, fontWeight: 600, letterSpacing: -0.5 }}>Coming soon</div>
      </div>
    </div>
  </div>
);
