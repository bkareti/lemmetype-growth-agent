/**
 * Temporary public links for Instagram to fetch media from, served from this laptop.
 *
 * A local server on 127.0.0.1 serves ONLY the files passed in, under a random unguessable path.
 * `cloudflared tunnel --url` (Cloudflare quick tunnel: free, no account) gives it a random
 * https://<words>.trycloudflare.com address. close() stops both. Nothing is uploaded anywhere.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, statSync } from "node:fs";
import { Resolver } from "node:dns/promises";
import { createServer, type Server } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import type { AddressInfo } from "node:net";
import { basename, resolve } from "node:path";
import { log } from "../log.js";

export interface MediaHost {
  /** Public https URL for a file that was passed to openMediaHost. */
  url(file: string): string;
  close(): Promise<void>;
}

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4" };
const typeOf = (f: string) => TYPES[f.slice(f.lastIndexOf(".")).toLowerCase()];

/** Local file server for exactly these files. Exported for tests. */
export async function serveFiles(files: string[]) {
  const token = randomBytes(16).toString("hex");
  const byName = new Map<string, string>();
  for (const f of files.map((x) => resolve(x))) {
    if (!existsSync(f)) throw new Error(`Missing media file ${f}`);
    if (!typeOf(f)) throw new Error(`Only JPEG and MP4 can be posted: ${f}`);
    byName.set(basename(f), f);
  }
  const server: Server = createServer((req, res) => {
    const m = /^\/([a-f0-9]{32})\/([\w.-]+)$/.exec(new URL(req.url ?? "/", "http://x").pathname);
    const file = m && m[1] === token ? byName.get(m[2]) : undefined;
    if (!file || (req.method !== "GET" && req.method !== "HEAD")) return void res.writeHead(404).end();
    const size = statSync(file).size;
    res.writeHead(200, { "content-type": typeOf(file), "content-length": size, "cache-control": "no-store" });
    if (req.method === "HEAD") return void res.end();
    createReadStream(file).pipe(res);
    log.info("media fetched", { file: basename(file), from: req.headers["user-agent"]?.slice(0, 60) ?? "" });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const port = (server.address() as AddressInfo).port;
  return { server, port, token, path: (f: string) => `/${token}/${basename(f)}` };
}

const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const REGISTERED = /Registered tunnel connection/i;

/**
 * Looks hostnames up through Cloudflare's and Google's public DNS. A brand-new trycloudflare name
 * often fails the laptop's first lookup, and macOS then caches that failure for a while, so
 * probing through the normal resolver can keep failing long after the link works for Instagram.
 */
const freshLookup: LookupFunction = (host, _opts, cb) => {
  const r = new Resolver({ timeout: 4000, tries: 1 });
  r.setServers(["1.1.1.1", "8.8.8.8"]);
  r.resolve4(host).then(
    (a) => cb(null, [{ address: a[0], family: 4 }] as never),
    (e) => cb(e as NodeJS.ErrnoException, "", 4),
  );
};

/** HEAD request through freshLookup. Resolves to the HTTP status, or a short error text. */
function probeOnce(url: string): Promise<number | string> {
  return new Promise((done) => {
    const req = httpsRequest(url, { method: "HEAD", lookup: freshLookup, timeout: 8000 }, (res) => {
      res.resume();
      done(res.statusCode ?? 0);
    });
    req.on("timeout", () => req.destroy(new Error("timed out")));
    req.on("error", (e) => done((e as NodeJS.ErrnoException).code ?? e.message));
    req.end();
  });
}

export async function openMediaHost(
  files: string[],
  opts: { bin?: string; timeoutMs?: number; probeMs?: number; skipProbe?: boolean } = {},
): Promise<MediaHost> {
  const local = await serveFiles(files);
  const bin = opts.bin ?? process.env.CLOUDFLARED_BIN ?? "cloudflared";
  // http2 (TCP 443) instead of the default QUIC (UDP 7844), which many home and office networks block.
  const protocol = process.env.CLOUDFLARED_PROTOCOL || "http2";
  let child: ChildProcess;
  const tail: string[] = [];
  const close = async () => {
    child?.kill("SIGTERM");
    await new Promise<void>((ok) => local.server.close(() => ok()));
    log.info("media link closed");
  };
  try {
    const base = await new Promise<string>((ok, fail) => {
      child = spawn(bin, ["tunnel", "--no-autoupdate", "--protocol", protocol, "--url", `http://127.0.0.1:${local.port}`], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      let url = "";
      let registered = false;
      const finish = () => {
        clearTimeout(timer);
        ok(url);
      };
      const timer = setTimeout(() => {
        if (url) {
          log.warn("cloudflared gave a link but never reported a connection; trying it anyway");
          return finish();
        }
        fail(new Error(`cloudflared didn't give a link within 45s. Last output:\n${tail.join("")}`));
      }, opts.timeoutMs ?? 45_000);
      const onData = (d: Buffer) => {
        const text = d.toString();
        tail.push(text);
        if (tail.length > 15) tail.shift();
        url ||= TUNNEL_URL.exec(text)?.[0] ?? "";
        registered ||= REGISTERED.test(text);
        if (url && registered) finish();
      };
      child.stdout!.on("data", onData);
      child.stderr!.on("data", onData);
      child.on("error", (e) => {
        clearTimeout(timer);
        fail(new Error(`Couldn't start cloudflared (${e.message}). Install it with: brew install cloudflared`));
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        fail(new Error(`cloudflared exited (${code}) before the link was ready. Last output:\n${tail.join("")}`));
      });
    });
    // Check from outside that a file really answers before handing the link to Instagram.
    const probe = `${base}${local.path(files[0])}`;
    const deadline = Date.now() + (opts.probeMs ?? 60_000);
    let last: number | string = "";
    while (!opts.skipProbe) {
      last = await probeOnce(probe);
      if (last === 200) break;
      if (Date.now() > deadline) {
        // Not fatal: the laptop's own network may not reach the link even when Cloudflare serves it.
        // If Instagram can't fetch it either, it says so and nothing is posted.
        log.warn("the media link didn't answer this laptop's check; continuing, Instagram does its own fetch", { base, last });
        break;
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    log.info("media link open", { base, files: files.length });
    return { url: (f: string) => `${base}${local.path(f)}`, close };
  } catch (e) {
    await close();
    throw e;
  }
}
