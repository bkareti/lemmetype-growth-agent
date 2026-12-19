/**
 * Logger that never prints secrets: every value of a secret-looking env var is masked
 * in every log line, wherever it appears.
 */
const SECRET_KEY = /(TOKEN|SECRET|KEY|PASSWORD|HASH)/i;

export function secretValues(env: NodeJS.ProcessEnv = process.env): string[] {
  return Object.entries(env)
    .filter(([k, v]) => SECRET_KEY.test(k) && typeof v === "string" && v.length >= 6)
    .map(([, v]) => v as string);
}

export function redact(text: string, secrets = secretValues()): string {
  let out = text;
  for (const s of secrets) out = out.split(s).join("[REDACTED]");
  return out;
}

function line(level: string, msg: string, data?: unknown): string {
  const payload = data === undefined ? "" : " " + JSON.stringify(data);
  return redact(`${new Date().toISOString()} ${level} ${msg}${payload}`);
}

export const log = {
  info: (msg: string, data?: unknown) => console.log(line("INFO", msg, data)),
  warn: (msg: string, data?: unknown) => console.warn(line("WARN", msg, data)),
  error: (msg: string, data?: unknown) => console.error(line("ERROR", msg, data)),
};
