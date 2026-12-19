/**
 * Dry run: generate daily packages into outbox/. Publishes nothing.
 *
 *   npm run dry-run -- --date 2026-12-05 --days 3 --provider fixture
 *   npm run dry-run                                # claude-code: your Claude Pro sign-in, no API key
 *   npm run dry-run -- --provider anthropic        # Claude API, needs ANTHROPIC_API_KEY
 */
import "../env.js";
import { parseArgs } from "node:util";
import { providerFromEnv } from "../copy/providers.js";
import { runDaily } from "../daily.js";
import { log } from "../log.js";
import { todayIst } from "../time.js";

const { values } = parseArgs({
  options: {
    date: { type: "string" },
    days: { type: "string", default: "1" },
    provider: { type: "string", default: process.env.COPY_PROVIDER || "claude-code" },
    "no-render": { type: "boolean", default: false },
  },
});


const start = values.date ?? todayIst();
const provider = providerFromEnv(values.provider);

for (let i = 0; i < Number(values.days); i++) {
  const d = new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
  const t0 = Date.now();
  await runDaily({ date: d, provider, render: !values["no-render"] });
  log.info("dry run done", { date: d, seconds: Math.round((Date.now() - t0) / 1000) });
}
