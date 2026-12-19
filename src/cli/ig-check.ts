/**
 * npm run ig:check          — read-only: does the token work, which Instagram account(s) can it post to,
 *                             how many API posts are left today
 * npm run ig:check -- --media
 *     also opens the temporary media link and asks Instagram to fetch one sample poster into an
 *     UNPUBLISHED container. Nothing is posted; the container expires on its own after 24 hours.
 */
import "../env.js";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { InstagramClient, igConfigFromEnv } from "../instagram/client.js";
import { openMediaHost } from "../media/tunnel.js";

const { values } = parseArgs({ options: { media: { type: "boolean", default: false } } });
const cfg = igConfigFromEnv();
const ig = new InstagramClient(cfg);
const ok = (s: string) => console.log(`✓ ${s}`);

const accounts = await ig.accounts();
if (!accounts.length) {
  console.log("✗ The token works, but no Instagram account is assigned to it. Regenerate it and pick @Lemmetype_Global in the login (docs/instagram-setup.md).");
  process.exit(1);
}
ok(`Token works (${ig.login} login). It can post to: ${accounts.map((a) => `@${a.username} (id ${a.id})`).join(", ")}`);
const mine = accounts.find((a) => a.id === cfg.userId);
if (!mine) {
  console.log(`✗ Put the account id in .env: IG_BUSINESS_ACCOUNT_ID=${accounts[0].id}`);
  process.exit(1);
}
ok(`IG_BUSINESS_ACCOUNT_ID points to @${mine.username}`);
try {
  const lim = await ig.get(`${cfg.userId}/content_publishing_limit`, "quota_usage,config");
  const d = lim.data?.[0];
  ok(`API posts used in the last 24h: ${d?.quota_usage ?? "?"} of ${d?.config?.quota_total ?? "?"}`);
} catch (e) {
  console.log(`! Couldn't read the publishing limit (is instagram_content_publish in the configuration?): ${(e as Error).message}`);
}
if (ig.login === "instagram") {
  const created = process.env.IG_TOKEN_CREATED;
  if (created) {
    const left = 60 - Math.floor((Date.now() - Date.parse(created)) / 86_400_000);
    console.log(`${left > 10 ? "✓" : "!"} Token has ${left} of 60 days left.${left <= 10 ? " Run npm run ig:refresh-token soon." : ""}`);
  } else console.log("! Set IG_TOKEN_CREATED=YYYY-MM-DD in .env so I can warn you before the token expires.");
} else ok("System-user token: it lasts as long as the configuration says (default: never expires)");

if (values.media) {
  const dir = readdirSync("outbox").sort().reverse().map((d) => join("outbox", d)).find((d) => readdirSync(d).includes("poster-1.jpg"));
  if (!dir) throw new Error("No rendered poster in outbox/ to test with");
  const file = join(dir, "poster-1.jpg");
  const host = await openMediaHost([file]);
  try {
    ok(`Media link open: ${host.url(file).replace(/\/[a-f0-9]{32}\//, "/…/")}`);
    const { id } = await ig.post(`${cfg.userId}/media`, { image_url: host.url(file) });
    let done = false;
    for (let i = 0; i < 12 && !done; i++) {
      const { status_code, status } = await ig.get(id, "status_code,status");
      if (status_code === "FINISHED") {
        ok("Instagram fetched the poster through the media link. Nothing was posted.");
        done = true;
      } else if (status_code === "ERROR") throw new Error(`Instagram couldn't fetch it: ${status}`);
      else await new Promise((r) => setTimeout(r, 5000));
    }
    if (!done) console.log("! Instagram was still processing after a minute. Try again.");
  } finally {
    await host.close();
  }
}
