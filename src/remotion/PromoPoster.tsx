import React, { useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender } from "remotion";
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
import { FONT } from "./theme";

export type Feature = { icon: "sparkles" | "eraser" | "undo" | "translate" | "tone" | "lock" | "noads" | "bolt" | "mic" | "trial"; title: string; text: string };

export type PromoPosterProps = {
  /** phone: text left, tilted phone right. beforeAfter: big before/after card in the middle. */
  layout: "phone" | "beforeAfter";
  badge: string;
  headline: string;
  /** Part of the headline drawn in the accent gradient. */
  accent: string;
  sub: string;
  /** What was said. Words in [brackets] are dropped by LemmeType, e.g. "[um] can we meet at [5,] [no] [wait,] 6?" */
  spoken: string;
  written: string;
  features: Feature[];
  /** One line in an Indian language, shown above the headline. */
  nativeLine?: string | null;
  /** Short trust line, top right (e.g. "No account · No ads"). */
  topNote?: string | null;
  officialBadge?: boolean;
};

loadFonts();

/** Font size that shrinks as text gets longer. */
const fit = (n: number, steps: Array<[number, number]>) => steps.find(([max]) => n <= max)?.[1] ?? steps[steps.length - 1][1];

/**
 * Measures its content once fonts are loaded and scales it down to fit maxHeight, so long copy
 * never runs into the badges or out of the phone.
 */
const FitBox: React.FC<{ maxHeight: number; origin?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ maxHeight, origin = "top left", children, style }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [handle] = useState(() => delayRender("fit text"));
  useLayoutEffect(() => {
    const measure = () => {
      const h = ref.current?.scrollHeight ?? 0;
      setScale(h > maxHeight ? maxHeight / h : 1);
      continueRender(handle);
    };
    if (typeof document !== "undefined" && document.fonts) document.fonts.ready.then(() => requestAnimationFrame(measure));
    else measure();
  }, [handle, maxHeight]);
  return (
    <div style={style}>
      <div ref={ref} style={{ transform: `scale(${scale})`, transformOrigin: origin }}>
        {children}
      </div>
    </div>
  );
};

const Headline: React.FC<{ text: string; accent: string; size: number; align?: "left" | "center" }> = ({ text, accent, size, align = "left" }) => {
  const i = accent ? text.indexOf(accent) : -1;
  const parts = i < 0 ? [text, "", ""] : [text.slice(0, i), accent, text.slice(i + accent.length)];
  return (
    <div style={{ fontSize: size, fontWeight: 800, lineHeight: 1.04, letterSpacing: -size * 0.035, color: P.ink, textAlign: align }}>
      {parts[0]}
      {parts[1] ? (
        <span style={{ position: "relative", display: "inline-block" }}>
          <GradientText>{parts[1]}</GradientText>
          <svg viewBox="0 0 300 20" preserveAspectRatio="none" style={{ position: "absolute", left: "4%", bottom: -size * 0.16, width: "88%", height: size * 0.16 }}>
            <path d="M4 14 Q150 2 296 10" stroke="url(#ul)" strokeWidth="7" fill="none" strokeLinecap="round" />
            <defs>
              <linearGradient id="ul" x1="0" x2="1">
                <stop offset="0" stopColor="#03A58D" />
                <stop offset="1" stopColor="#6C5CE7" />
              </linearGradient>
            </defs>
          </svg>
        </span>
      ) : null}
      {parts[2]}
    </div>
  );
};

const Footer: React.FC<{ official?: boolean }> = ({ official = true }) => (
  <div style={{ position: "absolute", left: 0, right: 0, bottom: 44, display: "flex", justifyContent: "center", alignItems: "center", gap: 28 }}>
    <AppStoreBadge height={96} official={official} />
    <AndroidSoon height={96} />
    <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 28, fontWeight: 800, color: P.deepTeal }}>
      Link in bio <span style={{ fontSize: 34 }}>↗</span>
    </div>
  </div>
);

const PhoneScreen: React.FC<{ spoken: string; written: string }> = ({ spoken, written }) => (
  <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
    <FitBox maxHeight={590} origin="top center">
    <AppHeader size={0.95} />
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <Waveform bars={26} height={36} phase={1.3} color={P.violet} />
    </div>
    <SaidBubble tokens={tokenize(spoken)} size={fit(spoken.length, [[50, 25], [80, 22], [120, 20], [999, 18]])} />
    <div style={{ display: "flex", justifyContent: "center", margin: "12px 0" }}>
      <Icon name="arrowDown" size={44} color={P.violet} stroke={2.6} />
    </div>
    <WrittenBubble text={written} size={fit(written.length, [[40, 29], [70, 25], [100, 22], [999, 20]])} />
    </FitBox>
    <div style={{ flex: 1 }} />
    <div style={{ display: "flex", justifyContent: "center", paddingBottom: 6 }}>
      <MicButton size={96} pulse={0.4} />
    </div>
  </div>
);

export const PromoPoster: React.FC<PromoPosterProps> = (p) => (
  <AbsoluteFill style={{ fontFamily: FONT, color: P.ink }}>
    <Backdrop width={1080} height={1350} />
    {p.layout === "phone" ? <PhoneLayout {...p} /> : <BeforeAfterLayout {...p} />}
    <Footer official={p.officialBadge} />
  </AbsoluteFill>
);

const PhoneLayout: React.FC<PromoPosterProps> = (p) => (
  <>
    <div style={{ position: "absolute", left: 64, top: 60, right: 64, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      <BrandRow size={0.9} />
      {p.topNote ? (
        <Pill style={{ fontSize: 21, letterSpacing: 0.5, marginTop: 14 }}>
          <Icon name="lock" size={24} color={P.deepTeal} stroke={2.4} />
          {p.topNote}
        </Pill>
      ) : null}
    </div>
    <FitBox maxHeight={1350 - 230 - 190} style={{ position: "absolute", left: 64, top: 230, width: 560 }}>
      <Pill tone="light">
        <Icon name="sparkles" size={26} color={P.violet} stroke={2.4} />
        {p.badge.toUpperCase()}
      </Pill>
      {p.nativeLine ? <div style={{ fontSize: 34, fontWeight: 700, color: P.deepTeal, marginTop: 26, lineHeight: 1.3 }}>{p.nativeLine}</div> : null}
      <div style={{ marginTop: p.nativeLine ? 14 : 34 }}>
        <Headline text={p.headline} accent={p.accent} size={fit(p.headline.length, [[24, 88], [32, 78], [999, 68]])} />
      </div>
      <div style={{ fontSize: 31, lineHeight: 1.4, color: "#33403D", marginTop: 34 }}>{p.sub}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 26, marginTop: 40 }}>
        {p.features.slice(0, 3).map((f) => (
          <FeatureRow key={f.title} {...f} />
        ))}
      </div>
    </FitBox>
    <Phone width={410} tilt={-16} style={{ position: "absolute", right: 40, top: 200 }}>
      <PhoneScreen spoken={p.spoken} written={p.written} />
    </Phone>
    <Mascot size={190} wave={28} mood="happy" style={{ position: "absolute", right: 360, top: 905 }} />
  </>
);

const BeforeAfterLayout: React.FC<PromoPosterProps> = (p) => (
  <FitBox maxHeight={1350 - 56 - 175} origin="top center" style={{ position: "absolute", left: 0, right: 0, top: 56 }}>
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <BrandRow size={0.85} />
      {p.nativeLine ? <div style={{ fontSize: 40, fontWeight: 700, color: P.deepTeal, marginTop: 34 }}>{p.nativeLine}</div> : null}
      <div style={{ marginTop: p.nativeLine ? 16 : 40, padding: "0 70px" }}>
        <Headline text={p.headline} accent={p.accent} size={fit(p.headline.length, [[30, 84], [999, 72]])} align="center" />
      </div>
      <div style={{ fontSize: 31, lineHeight: 1.4, color: "#33403D", marginTop: 30, textAlign: "center", padding: "0 110px" }}>{p.sub}</div>
    </div>
    <div
      style={{
        margin: "44px 64px 0",
        background: "rgba(255,255,255,0.78)",
        borderRadius: 40,
        padding: 34,
        boxShadow: "0 30px 70px rgba(10,26,23,0.12)",
        border: "2px solid rgba(255,255,255,0.9)",
        display: "flex",
        gap: 26,
        alignItems: "stretch",
      }}
    >
      <div style={{ flex: 1 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: P.redBg, color: P.red, fontWeight: 800, fontSize: 24, padding: "8px 18px", borderRadius: 999, marginBottom: 16 }}>✕ Before</div>
        <SaidBubble tokens={tokenize(p.spoken)} size={fit(p.spoken.length, [[60, 30], [100, 26], [999, 23]])} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: 120 }}>
        <Mascot size={118} wave={30} mood="wow" />
        <div style={{ marginTop: 6, width: 56, height: 56, borderRadius: 999, background: "#EEF0FF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, color: P.violet, fontWeight: 800 }}>→</div>
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: P.greenBg, color: P.green, fontWeight: 800, fontSize: 24, padding: "8px 18px", borderRadius: 999, marginBottom: 16 }}>✓ After</div>
        <WrittenBubble text={p.written} size={fit(p.written.length, [[50, 34], [90, 29], [999, 25]])} />
      </div>
    </div>
    <div style={{ margin: "48px 64px 0", display: "flex", justifyContent: "space-between" }}>
      {p.features.slice(0, 3).map((f) => (
        <div key={f.title} style={{ width: 300, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12 }}>
          <div style={{ width: 76, height: 76, borderRadius: 24, background: "linear-gradient(145deg,#fff,#E8F6F2)", boxShadow: "0 10px 22px rgba(2,112,95,0.14)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name={f.icon} size={40} color={P.teal} stroke={2.1} />
          </div>
          <div style={{ fontSize: 27, fontWeight: 800 }}>{f.title}</div>
          <div style={{ fontSize: 22, color: P.muted, lineHeight: 1.3 }}>{f.text}</div>
        </div>
      ))}
    </div>
  </FitBox>
);

export type PromoSlideProps = {
  headline: string;
  body: string;
  index: number; // 1-based, counting the cover
  count: number;
  officialBadge?: boolean;
};

/** Carousel slide after the cover: big headline, body, mascot; the last slide carries the store badges. */
export const PromoSlide: React.FC<PromoSlideProps> = ({ headline, body, index, count }) => {
  const last = index === count;
  const words = headline.trim().split(/\s+/);
  const tail = words.length > 2 ? words.slice(-2).join(" ") : words.at(-1)!;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: P.ink }}>
      <Backdrop width={1080} height={1350} drift={index * 0.7} />
      <div style={{ position: "absolute", left: 72, right: 72, top: 64, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <BrandRow size={0.75} />
        <Pill tone="teal" style={{ letterSpacing: 1 }}>
          {index} / {count}
        </Pill>
      </div>
      <div style={{ position: "absolute", left: 72, right: 72, top: 300 }}>
        <div style={{ fontSize: 60, fontWeight: 800, color: "rgba(3,165,141,0.35)", lineHeight: 1 }}>{String(index - 1).padStart(2, "0")}</div>
        <div style={{ marginTop: 18 }}>
          <Headline text={headline} accent={tail} size={headline.length > 30 ? 92 : 108} />
        </div>
        <div style={{ marginTop: 48, fontSize: 42, lineHeight: 1.45, color: "#33403D", maxWidth: 820 }}>{body}</div>
      </div>
      <Mascot size={210} wave={last ? 34 : 18} mood={last ? "happy" : "wow"} style={{ position: "absolute", right: 70, top: last ? 840 : 960 }} />
      {last ? (
        <Footer />
      ) : (
        <div style={{ position: "absolute", left: 72, bottom: 80, fontSize: 34, fontWeight: 800, color: P.deepTeal }}>Swipe →</div>
      )}
    </AbsoluteFill>
  );
};
