/** npm run yt:check — read-only: does the YouTube sign-in work, and which channel will uploads go to? */
import "../env.js";
import { YouTubeClient } from "../youtube/client.js";
import { accessTokenSource, googleCredsFromEnv } from "../youtube/oauth.js";

const yt = new YouTubeClient(accessTokenSource(googleCredsFromEnv()));
const ch = await yt.myChannel();
if (!ch) {
  console.log("✗ Signed in, but this Google account has no YouTube channel. Create one at youtube.com, then run npm run yt:auth again and pick it.");
  process.exit(1);
}
console.log(`✓ Signed in. Uploads will go to "${ch.snippet.title}" (${ch.snippet.customUrl ?? ch.id})`);
console.log(`✓ ${ch.statistics?.videoCount ?? "?"} videos, ${ch.statistics?.hiddenSubscriberCount ? "hidden" : (ch.statistics?.subscriberCount ?? "?")} subscribers`);
console.log(`  Privacy for new uploads: ${process.env.YOUTUBE_PRIVACY || "public"} (YOUTUBE_PRIVACY in .env)`);
if (ch.status?.longUploadsStatus && ch.status.longUploadsStatus !== "allowed") console.log(`  Note: long uploads are "${ch.status.longUploadsStatus}". Shorts are fine either way.`);
