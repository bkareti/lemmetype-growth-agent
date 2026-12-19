import { afterEach, describe, expect, it, vi } from "vitest";
import { log, redact, secretValues } from "../src/log";

describe("log redaction", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("masks every secret-looking env value wherever it appears", () => {
    vi.stubEnv("META_ACCESS_TOKEN", "EAAGsecretvalue123");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-abcdef");
    vi.stubEnv("TZ_NAME", "Asia/Kolkata");
    expect(secretValues()).not.toContain("Asia/Kolkata");
    expect(redact("token=EAAGsecretvalue123 key=sk-ant-test-abcdef")).toBe("token=[REDACTED] key=[REDACTED]");
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    log.info("calling graph", { url: "https://graph.instagram.com/me?access_token=EAAGsecretvalue123" });
    expect(spy.mock.calls[0][0]).not.toContain("EAAGsecretvalue123");
    spy.mockRestore();
  });
});
