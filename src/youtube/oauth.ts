/**
 * Google OAuth for a Desktop app client: refresh-token → access-token, and a one-time loopback
 * sign-in (PKCE) that prints a refresh token for you to paste into .env. Nothing is saved by us.
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload", // post Shorts
  "https://www.googleapis.com/auth/youtube.force-ssl", // read the channel now; reply to comments in Phase 5
];
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export interface GoogleCreds {
  clientId: string;
  clientSecret: string;
  refreshToken?: string;
  fetchImpl?: typeof fetch;
}

export function googleCredsFromEnv(needRefresh = true): GoogleCreds {
  const clientId = process.env.YOUTUBE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN || undefined;
  if (!clientId || !clientSecret) throw new Error("Set YOUTUBE_OAUTH_CLIENT_ID and YOUTUBE_OAUTH_CLIENT_SECRET in .env (see docs/youtube-setup.md)");
  if (needRefresh && !refreshToken) throw new Error("Set YOUTUBE_REFRESH_TOKEN in .env. Get one with: npm run yt:auth");
  return { clientId, clientSecret, refreshToken };
}

export class GoogleAuthError extends Error {}

/** Returns a cached access token, refreshing it when it's about to expire. */
export function accessTokenSource(c: GoogleCreds) {
  const f = c.fetchImpl ?? fetch;
  let token: string | null = null;
  let expires = 0;
  return async () => {
    if (token && Date.now() < expires - 60_000) return token;
    const res = await f(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken!, grant_type: "refresh_token" }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || !json.access_token) {
      const hint = json.error === "invalid_grant" ? " The refresh token expired or was revoked. If your OAuth consent screen is still in Testing, tokens die after 7 days: publish it to Production, then run npm run yt:auth again." : "";
      throw new GoogleAuthError(`Google sign-in failed: ${json.error_description || json.error || res.status}.${hint}`);
    }
    token = json.access_token as string;
    expires = Date.now() + (json.expires_in ?? 3600) * 1000;
    return token;
  };
}

/** Builds the consent URL. Exported for tests. */
export function consentUrl(clientId: string, redirectUri: string, state: string, challenge: string) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
  }).toString();
  return u.toString();
}

/** One-time sign-in: opens Google consent, catches the redirect on 127.0.0.1, returns the refresh token. */
export async function signInOnce(c: GoogleCreds, open: (url: string) => void): Promise<string> {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(16).toString("hex");
  const server = createServer();
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const code = await new Promise<string>((ok, fail) => {
      const timer = setTimeout(() => fail(new Error("No sign-in within 5 minutes")), 5 * 60_000);
      server.on("request", (req, res) => {
        const u = new URL(req.url ?? "/", redirectUri);
        if (u.pathname !== "/") return void res.writeHead(404).end();
        const done = (msg: string) => res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<p style="font:16px system-ui;padding:40px">${msg}</p>`);
        if (u.searchParams.get("state") !== state) return done("State mismatch. Close this tab and run npm run yt:auth again.");
        clearTimeout(timer);
        if (u.searchParams.get("error")) {
          done("Sign-in was cancelled. You can close this tab.");
          return fail(new Error(`Google said: ${u.searchParams.get("error")}`));
        }
        done("Signed in. You can close this tab and go back to the terminal.");
        ok(u.searchParams.get("code")!);
      });
      open(consentUrl(c.clientId, redirectUri, state, challenge));
    });
    const res = await (c.fetchImpl ?? fetch)(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
    });
    const json: any = await res.json();
    if (!json.refresh_token) throw new GoogleAuthError(`No refresh token returned: ${json.error_description || json.error || "unknown error"}`);
    return json.refresh_token;
  } finally {
    server.close();
  }
}
