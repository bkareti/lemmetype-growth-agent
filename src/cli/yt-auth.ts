/**
 * npm run yt:auth — one-time Google sign-in for your YouTube channel.
 * Opens your browser, you pick the LemmeType channel and allow access, and the terminal prints a
 * refresh token. Paste it into .env as YOUTUBE_REFRESH_TOKEN. Nothing is saved by this script.
 */
import "../env.js";
import { exec } from "node:child_process";
import { googleCredsFromEnv, signInOnce } from "../youtube/oauth.js";

const creds = googleCredsFromEnv(false);
const token = await signInOnce(creds, (url) => {
  console.log(`\nOpening Google sign-in. If no browser opens, paste this link into one:\n\n${url}\n`);
  const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  exec(`${opener} "${url}"`, () => {});
});
console.log("\nSigned in. Put this in .env as YOUTUBE_REFRESH_TOKEN:\n");
process.stdout.write(token + "\n");
