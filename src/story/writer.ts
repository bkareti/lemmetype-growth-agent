import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { run } from "../copy/providers.js";
import type { Fact } from "../facts.js";
import { log } from "../log.js";
import { storySystemPrompt, storyUserPrompt } from "./prompt.js";
import { Story } from "./schema.js";
import type { Situation } from "./situations.js";

export interface StoryWriter {
  name: string;
  write(input: { situation: Situation; date: string; facts: Map<string, Fact>; feedback?: string[] }): Promise<Story>;
}

const withFeedback = (p: string, feedback?: string[]) =>
  feedback?.length ? `${p}\n\nYour previous draft failed these checks. Fix every one:\n- ${feedback.join("\n- ")}` : p;

/** Same as the daily copy: Claude Code headless on your Claude plan, no API key. */
export class ClaudeCodeStoryWriter implements StoryWriter {
  name = "claude-code";
  async write({ situation, date, facts, feedback }: Parameters<StoryWriter["write"]>[0]): Promise<Story> {
    const { $schema: _, ...schema } = z.toJSONSchema(Story) as Record<string, unknown>;
    const model = process.env.CLAUDE_CODE_MODEL || "";
    const args = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(schema), "--system-prompt", storySystemPrompt(facts), "--tools", "", "--no-session-persistence", "--strict-mcp-config", ...(model ? ["--model", model] : [])];
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    const out = await run(process.env.CLAUDE_BIN || "claude", args, withFeedback(storyUserPrompt(situation, date), feedback), env, 5 * 60_000);
    const res = JSON.parse(out);
    if (res.is_error || res.subtype !== "success") throw new Error(`claude -p failed (${res.subtype ?? "error"}): ${String(res.result ?? "").slice(0, 300)}`);
    return Story.parse(res.structured_output ?? JSON.parse(res.result));
  }
}

export class AnthropicStoryWriter implements StoryWriter {
  name = "anthropic";
  private client = new Anthropic();
  async write({ situation, date, facts, feedback }: Parameters<StoryWriter["write"]>[0]): Promise<Story> {
    const res = await this.client.beta.messages.parse({
      model: process.env.CLAUDE_MODEL || "claude-opus-5-5",
      max_tokens: 8000,
      system: storySystemPrompt(facts),
      messages: [{ role: "user", content: withFeedback(storyUserPrompt(situation, date), feedback) }],
      output_config: { format: betaZodOutputFormat(Story) },
    });
    if (!res.parsed_output) throw new Error(`No structured output (stop_reason=${res.stop_reason})`);
    log.info("claude usage (story)", { output: res.usage.output_tokens });
    return res.parsed_output;
  }
}

/** Offline: fixtures/story/<date>.json, or fixtures/story/default.json. */
export class FixtureStoryWriter implements StoryWriter {
  name = "fixture";
  constructor(private dir = resolve(process.cwd(), "fixtures/story")) {}
  async write({ date }: Parameters<StoryWriter["write"]>[0]): Promise<Story> {
    const file = [resolve(this.dir, `${date}.json`), resolve(this.dir, "default.json")].find(existsSync);
    if (!file) throw new Error(`No story fixture in ${this.dir}`);
    return Story.parse(JSON.parse(readFileSync(file, "utf8")));
  }
}

export function storyWriterFromEnv(name = process.env.COPY_PROVIDER || "claude-code"): StoryWriter {
  if (name === "anthropic") return new AnthropicStoryWriter();
  if (name === "fixture") return new FixtureStoryWriter();
  return new ClaudeCodeStoryWriter();
}
