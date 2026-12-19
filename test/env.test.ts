import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/env.js";

describe("parseEnv", () => {
  it("drops notes after a value and keeps quoted values", () => {
    const e = parseEnv('PUBLISH_MODE=live #dry-run\nLIVE_PLATFORMS=instagram #youtube\n# c\nA="x # y"\nB=\nURL=https://a.b/c#frag\n');
    expect(e).toEqual({ PUBLISH_MODE: "live", LIVE_PLATFORMS: "instagram", A: "x # y", B: "", URL: "https://a.b/c#frag" });
  });
});
