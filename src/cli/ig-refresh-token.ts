import "../env.js";
/**
 * npm run ig:refresh-token — swaps your long-lived Instagram token for a fresh 60-day one.
 * Prints the new token once; paste it into .env as META_ACCESS_TOKEN and update IG_TOKEN_CREATED.
 * Nothing is saved by this script.
 */
if ((process.env.IG_LOGIN || "unified") === "unified") {
  console.log("Not needed: Unified login uses a system-user token, which lasts as long as its configuration says (default: never expires).");
  process.exit(0);
}
const token = process.env.META_ACCESS_TOKEN;
if (!token) throw new Error("META_ACCESS_TOKEN is not set");
const url = new URL("https://graph.instagram.com/refresh_access_token");
url.searchParams.set("grant_type", "ig_refresh_token");
url.searchParams.set("access_token", token);
const res = await fetch(url);
const json: any = await res.json();
if (!res.ok || json.error) throw new Error(`Refresh failed: ${json.error?.message ?? res.status}`);
const days = Math.round(json.expires_in / 86400);
console.log(`New token (valid ~${days} days). Put it in .env, then set IG_TOKEN_CREATED=${new Date().toISOString().slice(0, 10)}:\n`);
process.stdout.write(json.access_token + "\n");
