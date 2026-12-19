import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ClaudeCodeProvider, providerFromEnv } from "../src/copy/providers";
import { loadFacts } from "../src/facts";
import { IDEAS } from "../src/pillars";

/** A stand-in `claude` binary that records its args/env/stdin and prints a canned result. */
function fakeClaude(result: object) {
  const dir = mkdtempSync(join(tmpdir(), "fake-claude-"));
  const bin = join(dir, "claude");
  writeFileSync(
    bin,
    `#!/usr/bin/env node
const fs = require("fs");
let stdin = ""; process.stdin.on("data", d => stdin += d).on("end", () => {
  fs.writeFileSync(${JSON.stringify(join(dir, "call.json"))}, JSON.stringify({ args: process.argv.slice(2), key: process.env.ANTHROPIC_API_KEY ?? null, stdin }));
  process.stdout.write(${JSON.stringify(JSON.stringify(result))});
});`,
  );
  chmodSync(bin, 0o755);
  return { bin, call: () => JSON.parse(readFileSync(join(dir, "call.json"), "utf8")) };
}

const copy = JSON.parse(readFileSync("fixtures/llm/2026-12-05.json", "utf8"));
afterEach(() => delete process.env.ANTHROPIC_API_KEY);

describe("claude-code provider (Claude Pro plan via claude -p)", () => {
  it("runs claude -p with tools off and the schema, without any API key", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-should-not-be-passed";
    const fake = fakeClaude({ type: "result", subtype: "success", is_error: false, structured_output: copy, modelUsage: {} });
    const out = await new ClaudeCodeProvider(fake.bin).generate({ idea: IDEAS[0], date: "2026-12-05", facts: loadFacts(), feedback: ["fix x"] });
    expect(out.caption.text).toBe(copy.caption.text);
    const call = fake.call();
    expect(call.key).toBeNull();
    expect(call.args).toContain("-p");
    expect(call.args[call.args.indexOf("--tools") + 1]).toBe("");
    expect(JSON.parse(call.args[call.args.indexOf("--json-schema") + 1]).properties.hashtags).toBeTruthy();
    expect(call.args[call.args.indexOf("--system-prompt") + 1]).toContain("F01");
    expect(call.stdin).toContain("fix x");
  });

  it("surfaces a not-signed-in error clearly", async () => {
    const fake = fakeClaude({ type: "result", subtype: "error_during_execution", is_error: true, result: "Not logged in" });
    await expect(new ClaudeCodeProvider(fake.bin).generate({ idea: IDEAS[0], date: "2026-12-05", facts: loadFacts() })).rejects.toThrow(/log in with your Claude account/);
  });

  it("is the default provider", () => {
    expect(providerFromEnv(undefined).name).toBe("claude-code");
    expect(providerFromEnv("fixture").name).toBe("fixture");
  });
});
