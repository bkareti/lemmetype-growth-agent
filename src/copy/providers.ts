import { log } from "../log.js";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { resolve } from "node:path";
import type { Fact } from "../facts.js";
import type { Idea } from "../pillars.js";
import { systemPrompt, userPrompt } from "./prompt.js";
import { DailyCopy } from "./schema.js";

export interface CopyProvider {
  name: string;
  generate(input: { idea: Idea; date: string; facts: Map<string, Fact>; feedback?: string[] }): Promise<DailyCopy>;
}

/** Live copywriter: Claude via the Messages API with structured output. */
export class AnthropicProvider implements CopyProvider {
  name = "anthropic";
  private client = new Anthropic(); // reads ANTHROPIC_API_KEY
  constructor(
    private model = process.env.CLAUDE_MODEL || "claude-opus-5-5",
    private effort = (process.env.CLAUDE_EFFORT || "high") as "low" | "medium" | "high",
  ) {}

  async generate({ idea, date, facts, feedback }: Parameters<CopyProvider["generate"]>[0]): Promise<DailyCopy> {
    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: userPrompt(idea, date) }];
    if (feedback?.length) {
      messages.push({
        role: "user",
        content: `Your previous draft failed these checks. Fix every one:\n- ${feedback.join("\n- ")}`,
      });
    }
    const res = await this.client.beta.messages.parse({
      model: this.model,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: systemPrompt(facts), cache_control: { type: "ephemeral" } }],
      messages,
      output_config: { effort: this.effort, format: betaZodOutputFormat(DailyCopy) },
    });
    const u = res.usage;
    log.info("claude usage", {
      model: res.model,
      input: u.input_tokens,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      output: u.output_tokens,
    });
    if (res.stop_reason === "refusal") throw new Error("Claude declined to write this package");
    if (!res.parsed_output) throw new Error(`No structured output (stop_reason=${res.stop_reason})`);
    return res.parsed_output;
  }
}

/**
 * Copywriter that uses the Claude Code CLI in headless mode (`claude -p`), signed in with your
 * Claude plan (Pro/Max). No API key and no extra bill: it counts against your plan's usage limits.
 * Tools are switched off, so it can only return text that matches the DailyCopy schema.
 */
export class ClaudeCodeProvider implements CopyProvider {
  name = "claude-code";
  constructor(
    private bin = process.env.CLAUDE_BIN || "claude",
    private model = process.env.CLAUDE_CODE_MODEL || "",
    private timeoutMs = 5 * 60_000,
  ) {}

  async generate({ idea, date, facts, feedback }: Parameters<CopyProvider["generate"]>[0]): Promise<DailyCopy> {
    let prompt = userPrompt(idea, date);
    if (feedback?.length) prompt += `\n\nYour previous draft failed these checks. Fix every one:\n- ${feedback.join("\n- ")}`;
    const args = [
      "-p",
      "--output-format", "json",
      "--json-schema", JSON.stringify(cliSchema()),
      "--system-prompt", systemPrompt(facts),
      "--tools", "",
      "--no-session-persistence",
      "--strict-mcp-config", // don't load your MCP connectors; the copywriter needs none
      ...(this.model ? ["--model", this.model] : []),
    ];
    // Drop API credentials so the CLI uses your plan sign-in, never a paid API key.
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    const out = await run(this.bin, args, prompt, env, this.timeoutMs);
    let res: any;
    try {
      res = JSON.parse(out);
    } catch {
      throw new Error(`claude -p returned something that isn't JSON: ${out.slice(0, 300)}`);
    }
    if (res.is_error || res.subtype !== "success") {
      throw new Error(`claude -p failed (${res.subtype ?? "error"}): ${String(res.result ?? "").slice(0, 300)}. If it says you're not signed in, run \`claude\` once and log in with your Claude account.`);
    }
    log.info("claude-code usage", { models: Object.keys(res.modelUsage ?? {}), output: res.usage?.output_tokens, seconds: Math.round((res.duration_ms ?? 0) / 1000) });
    return DailyCopy.parse(res.structured_output ?? JSON.parse(res.result));
  }
}

/** The DailyCopy JSON Schema, minus the `$schema` dialect line the CLI's validator doesn't load. */
function cliSchema() {
  const { $schema: _, ...schema } = z.toJSONSchema(DailyCopy) as Record<string, unknown>;
  return schema;
}

export function run(bin: string, args: string[], stdin: string, env: NodeJS.ProcessEnv, timeoutMs: number): Promise<string> {
  return new Promise((ok, fail) => {
    // Run from an empty folder so no project CLAUDE.md or settings leak into the prompt.
    const child = spawn(bin, args, { env, cwd: mkdtempSync(join(tmpdir(), "lt-claude-")), stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) =>
      fail(new Error(`Couldn't start \`${bin}\` (${e.message}). Install Claude Code: npm install -g @anthropic-ai/claude-code`)),
    );
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 && !out.trim()) return fail(new Error(`claude -p exited with ${code}: ${err.slice(0, 500)}`));
      ok(out);
    });
    child.stdin.end(stdin);
  });
}

/** Picks the copywriter: COPY_PROVIDER=claude-code (default) | anthropic | fixture. */
export function providerFromEnv(name = process.env.COPY_PROVIDER || "claude-code"): CopyProvider {
  if (name === "anthropic") return new AnthropicProvider();
  if (name === "fixture") return new FixtureProvider();
  if (name === "claude-code") return new ClaudeCodeProvider();
  throw new Error(`Unknown COPY_PROVIDER ${name}`);
}

/**
 * Offline copywriter: returns a recorded package from fixtures/llm/<date>.json.
 * Used for dry runs and tests without an API key. Fixtures go through the same validator.
 */
export class FixtureProvider implements CopyProvider {
  name = "fixture";
  constructor(private dir = resolve(process.cwd(), "fixtures/llm")) {}
  async generate({ date }: Parameters<CopyProvider["generate"]>[0]): Promise<DailyCopy> {
    const file = resolve(this.dir, `${date}.json`);
    if (!existsSync(file)) throw new Error(`No fixture for ${date} at ${file}`);
    return DailyCopy.parse(JSON.parse(readFileSync(file, "utf8")));
  }
}
