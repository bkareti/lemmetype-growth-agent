import { describe, expect, it } from "vitest";
import { buildLinks, campaignToken } from "../src/links";

const cfg = { appStoreId: "6836193229", appStoreProviderToken: "123456", androidLive: false };

describe("tracked install links", () => {
  it("builds an App Store campaign link per post and platform", () => {
    const l = buildLinks(cfg, "2026-12-05", "tip-how-to", "instagram");
    const u = new URL(l.tracked);
    expect(u.host).toBe("apps.apple.com");
    expect(u.pathname).toBe("/app/apple-store/id6836193229");
    expect(u.searchParams.get("ct")).toBe("lt-20261205-tip-ig");
    expect(u.searchParams.get("pt")).toBe("123456");
    expect(l.utm).toMatchObject({ utm_source: "instagram", utm_medium: "social", utm_content: "2026-12-05-tip" });
    expect(l.playStore).toBeUndefined();
  });
  it("keeps every campaign token within Apple's 40 characters", () => {
    for (const p of ["feature-demo", "problem-solution", "tip-how-to", "before-after", "myth-buster", "behind-the-build", "seven-day-challenge"] as const)
      expect(campaignToken("2026-12-31", p, "youtube").length).toBeLessThanOrEqual(40);
  });
  it("adds a Play Store referrer once Android is live", () => {
    const l = buildLinks({ ...cfg, androidLive: true, playStorePackage: "com.lemmetype.app" }, "2026-12-05", "tip-how-to", "youtube");
    const u = new URL(l.playStore!);
    expect(u.searchParams.get("id")).toBe("com.lemmetype.app");
    expect(new URLSearchParams(u.searchParams.get("referrer")!).get("utm_source")).toBe("youtube");
  });
  it("refuses Android links without a package name", () => {
    expect(() => buildLinks({ ...cfg, androidLive: true }, "2026-12-05", "tip-how-to", "youtube")).toThrow(/PLAY_STORE_PACKAGE/);
  });
});
