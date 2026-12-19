import { PILLAR_CODE, type Pillar } from "./pillars.js";

export type Platform = "instagram" | "youtube";

export interface LinkConfig {
  appStoreId: string;
  appStoreProviderToken?: string; // App Store Connect `pt`
  androidLive: boolean;
  playStorePackage?: string;
}

export function linkConfigFromEnv(env = process.env): LinkConfig {
  return {
    appStoreId: env.APP_STORE_ID || "6836193229",
    appStoreProviderToken: env.APP_STORE_PROVIDER_TOKEN || undefined,
    androidLive: env.ANDROID_LIVE === "true",
    playStorePackage: env.PLAY_STORE_PACKAGE || undefined,
  };
}

/** Post id: date + pillar code, e.g. 2026-12-05-demo. */
export function postId(date: string, pillar: Pillar): string {
  return `${date}-${PILLAR_CODE[pillar]}`;
}

/** App Store campaign token `ct` (Apple allows up to 40 characters). */
export function campaignToken(date: string, pillar: Pillar, platform: Platform): string {
  const ct = `lt-${date.replaceAll("-", "")}-${PILLAR_CODE[pillar]}-${platform === "instagram" ? "ig" : "yt"}`;
  if (ct.length > 40) throw new Error(`campaign token too long: ${ct}`);
  return ct;
}

export interface TrackedLinks {
  /**
   * What we print in YouTube descriptions and comment replies. There is no redirect server
   * (the agent runs on a laptop), so this is the App Store campaign link itself: App Store
   * Connect attributes page views and installs to its `ct` token.
   */
  tracked: string;
  appStore: string;
  /** Play Store link with an install referrer, once Android is live. */
  playStore?: string;
  utm: Record<string, string>;
  postId: string;
}

export function buildLinks(cfg: LinkConfig, date: string, pillar: Pillar, platform: Platform): TrackedLinks {
  const id = postId(date, pillar);
  const ct = campaignToken(date, pillar, platform);
  const utm = {
    utm_source: platform,
    utm_medium: "social",
    utm_campaign: `daily-${PILLAR_CODE[pillar]}`,
    utm_content: id,
  };
  const as = new URL(`https://apps.apple.com/app/apple-store/id${cfg.appStoreId}`);
  if (cfg.appStoreProviderToken) as.searchParams.set("pt", cfg.appStoreProviderToken);
  as.searchParams.set("ct", ct);
  as.searchParams.set("mt", "8");
  let playStore: string | undefined;
  if (cfg.androidLive) {
    if (!cfg.playStorePackage) throw new Error("ANDROID_LIVE=true but PLAY_STORE_PACKAGE is empty");
    const ps = new URL("https://play.google.com/store/apps/details");
    ps.searchParams.set("id", cfg.playStorePackage);
    ps.searchParams.set("referrer", new URLSearchParams(utm).toString());
    playStore = ps.toString();
  }
  return { tracked: as.toString(), appStore: as.toString(), playStore, utm, postId: id };
}
