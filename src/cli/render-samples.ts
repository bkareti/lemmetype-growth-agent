/**
 * npm run samples — renders the new promo poster (and reel) samples into outbox/_samples/
 * for review. Nothing is queued for approval or posted.
 */
import "../env.js";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { parseArgs } from "node:util";
import { existsSync } from "node:fs";
import { SAMPLE_POSTERS, SAMPLE_REELS } from "../remotion/samples/promo.js";
import { makeVoiceover, sayable, voiceLang } from "../voice.js";

const { values } = parseArgs({ options: { only: { type: "string" }, "no-reel": { type: "boolean", default: false } } });
const out = resolve("outbox/_samples");
mkdirSync(out, { recursive: true });
const browserExecutable = process.env.REMOTION_BROWSER || null;
// The mascot's voice for each sample reel, made before bundling (the bundle copies public/).
const voices = Object.fromEntries(
  Object.entries(SAMPLE_REELS).map(([name, r]) => {
    const rec = existsSync(resolve("public", `screens/${r.screen}.mp4`));
    return [name, values["no-reel"] ? null : { shout: makeVoiceover(r.shout, "en", `sample-${name}-shout`), demo: rec ? null : makeVoiceover(sayable(r.spoken), voiceLang(r.spoken), `sample-${name}-demo`) }];
  }),
);
const serveUrl = await bundle({ entryPoint: resolve("src/remotion/index.ts"), publicDir: resolve("public") });

for (const [name, props] of Object.entries(SAMPLE_POSTERS)) {
  if (values.only && values.only !== name) continue;
  const composition = await selectComposition({ serveUrl, id: "PromoPoster", inputProps: props, browserExecutable });
  const png = `${out}/poster-${name}.png`;
  await renderStill({ composition, serveUrl, output: png, inputProps: props, browserExecutable });
  await sharp(png).jpeg({ quality: 92, mozjpeg: true }).toFile(png.replace(/\.png$/, ".jpg"));
  console.log(`poster: ${png.replace(/\.png$/, ".jpg")}`);
}

if (!values["no-reel"]) {
  for (const [name, sample] of Object.entries(SAMPLE_REELS)) {
    if (values.only && values.only !== `reel-${name}` && values.only !== "reel") continue;
    const { screen, ...props } = sample;
    // Use Babu's screen recording when it's there; otherwise the drawn demo.
    const rec = `screens/${screen}.mp4`;
    const inputProps = { ...props, recording: existsSync(resolve("public", rec)) ? rec : null, voice: voices[name] };
    const composition = await selectComposition({ serveUrl, id: "PromoReel", inputProps, browserExecutable });
    const file = `${out}/reel-${name}.mp4`;
    await renderMedia({ composition, serveUrl, codec: "h264", pixelFormat: "yuv420p", outputLocation: file, inputProps, browserExecutable, concurrency: Number(process.env.RENDER_CONCURRENCY || 2) });
    console.log(`reel: ${file}${inputProps.recording ? ` (with ${rec})` : " (drawn demo; add " + rec + " to use your recording)"}`);
  }
}
