import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { resolve } from "node:path";
import sharp from "sharp";
import { stageAllTracks } from "../music/music.js";
import type { PosterProps } from "../remotion/Poster.js";
import type { ReelProps } from "../remotion/Reel.js";

/**
 * Renders posters and reels from the Remotion templates. The bundle is built once per
 * process. REMOTION_BROWSER can point at a local Chrome/Chromium headless shell;
 * otherwise Remotion downloads its own on first use.
 */
let bundled: Promise<string> | null = null;
function serveUrl(): Promise<string> {
  if (!bundled) stageAllTracks();
  bundled ??= bundle({
    entryPoint: resolve(process.cwd(), "src/remotion/index.ts"),
    publicDir: resolve(process.cwd(), "public"),
  });
  return bundled;
}

const browserExecutable = () => process.env.REMOTION_BROWSER || null;

/** Renders one 1080x1350 slide to JPEG (Instagram accepts JPEG only). */
export async function renderPoster(props: PosterProps, outJpg: string): Promise<void> {
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: "Poster", inputProps: props, browserExecutable: browserExecutable() });
  const png = outJpg.replace(/\.jpe?g$/, ".png");
  await renderStill({ composition, serveUrl: url, output: png, inputProps: props, browserExecutable: browserExecutable() });
  await sharp(png).jpeg({ quality: 92, mozjpeg: true }).toFile(outJpg);
  const { unlinkSync } = await import("node:fs");
  unlinkSync(png);
}

/** Renders the 1080x1920 H.264/AAC reel. */
export async function renderReel(props: ReelProps, outMp4: string): Promise<void> {
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: "Reel", inputProps: props, browserExecutable: browserExecutable() });
  await renderMedia({
    composition,
    serveUrl: url,
    codec: "h264",
    audioCodec: "aac",
    pixelFormat: "yuv420p",
    outputLocation: outMp4,
    inputProps: props,
    browserExecutable: browserExecutable(),
    concurrency: Number(process.env.RENDER_CONCURRENCY || 2),
  });
}

/** Renders any 1080x1350 still composition (PromoPoster, PromoSlide) to JPEG. */
export async function renderStillJpg(id: string, props: Record<string, unknown>, outJpg: string, frame = 0): Promise<void> {
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id, inputProps: props, browserExecutable: browserExecutable() });
  const png = outJpg.replace(/\.jpe?g$/, ".png");
  await renderStill({ composition, serveUrl: url, output: png, inputProps: props, frame, browserExecutable: browserExecutable() });
  await sharp(png).jpeg({ quality: 92, mozjpeg: true }).toFile(outJpg);
  const { unlinkSync } = await import("node:fs");
  unlinkSync(png);
}

/** Renders the animated PromoReel (1080x1920 H.264/AAC). Returns its length in seconds. */
export async function renderPromoReel(props: Record<string, unknown>, outMp4: string): Promise<number> {
  const url = await serveUrl();
  const composition = await selectComposition({ serveUrl: url, id: "PromoReel", inputProps: props, browserExecutable: browserExecutable() });
  await renderMedia({
    composition,
    serveUrl: url,
    codec: "h264",
    audioCodec: "aac",
    pixelFormat: "yuv420p",
    outputLocation: outMp4,
    inputProps: props,
    browserExecutable: browserExecutable(),
    concurrency: Number(process.env.RENDER_CONCURRENCY || 2),
  });
  return composition.durationInFrames / composition.fps;
}

/**
 * Renders the joined story video and its cover. Built with a fresh bundle, because the clips
 * were just copied into public/ and the shared bundle may predate them.
 */
export async function renderStoryVideo(props: Record<string, unknown>, outMp4: string, outCoverJpg: string): Promise<number> {
  const url = await bundle({ entryPoint: resolve(process.cwd(), "src/remotion/index.ts"), publicDir: resolve(process.cwd(), "public") });
  const composition = await selectComposition({ serveUrl: url, id: "StoryVideo", inputProps: props, browserExecutable: browserExecutable() });
  await renderMedia({ composition, serveUrl: url, codec: "h264", audioCodec: "aac", pixelFormat: "yuv420p", outputLocation: outMp4, inputProps: props, browserExecutable: browserExecutable(), concurrency: Number(process.env.RENDER_CONCURRENCY || 2) });
  const png = outCoverJpg.replace(/\.jpe?g$/, ".png");
  // Cover: the first clip with the hook on screen.
  await renderStill({ composition, serveUrl: url, output: png, inputProps: props, frame: 24, browserExecutable: browserExecutable() });
  await sharp(png).jpeg({ quality: 90, mozjpeg: true }).toFile(outCoverJpg);
  const { unlinkSync } = await import("node:fs");
  unlinkSync(png);
  return composition.durationInFrames / composition.fps;
}
