/**
 * Minimal Instagram publishing client. Two Meta setups are supported:
 *  - "unified" (default; the only one Meta offers new apps since late Oct 2026): Instagram API with
 *    Unified login, host graph.facebook.com, a system-user token from the App Dashboard.
 *    https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login
 *  - "instagram": Instagram API with Instagram login (older apps), host graph.instagram.com.
 * Publishing endpoints are the same on both: /<IG_ID>/media, status_code polling, /media_publish.
 * The access token always travels in the POST body or an Authorization header, never in a URL.
 */
export type IgLogin = "unified" | "instagram";
export const IG_HOSTS: Record<IgLogin, string> = { unified: "https://graph.facebook.com", instagram: "https://graph.instagram.com" };

export class InstagramError extends Error {
  constructor(message: string, readonly code?: number, readonly subcode?: number) {
    super(message);
  }
}

export interface IgConfig {
  token: string;
  userId: string;
  login?: IgLogin;
  version?: string;
  fetchImpl?: typeof fetch;
}

export function igConfigFromEnv(): IgConfig {
  const token = process.env.META_ACCESS_TOKEN;
  const userId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const login = (process.env.IG_LOGIN || "unified") as IgLogin;
  if (!(login in IG_HOSTS)) throw new InstagramError(`IG_LOGIN must be unified or instagram, not ${login}`);
  if (!token) throw new InstagramError("Set META_ACCESS_TOKEN in .env (see docs/instagram-setup.md)");
  return { token, userId: userId ?? "", login, version: process.env.IG_API_VERSION || "v26.0" };
}

export class InstagramClient {
  private base: string;
  private f: typeof fetch;
  constructor(private cfg: IgConfig) {
    this.base = `${IG_HOSTS[cfg.login ?? "unified"]}/${cfg.version ?? "v26.0"}`;
    this.f = cfg.fetchImpl ?? fetch;
  }
  get userId() {
    if (!this.cfg.userId) throw new InstagramError("Set IG_BUSINESS_ACCOUNT_ID in .env (npm run ig:check prints it)");
    return this.cfg.userId;
  }
  get login(): IgLogin {
    return this.cfg.login ?? "unified";
  }

  /** The Instagram account(s) this token can post to. */
  async accounts(): Promise<{ id: string; username: string }[]> {
    if (this.login === "unified") return (await this.get("me/assigned_instagram_accounts", "id,username")).data ?? [];
    const me = await this.get("me", "user_id,username");
    return [{ id: String(me.user_id), username: me.username }];
  }

  async get<T = any>(path: string, fields?: string): Promise<T> {
    const url = `${this.base}/${path}${fields ? `?fields=${encodeURIComponent(fields)}` : ""}`;
    return this.parse(await this.f(url, { headers: { authorization: `Bearer ${this.cfg.token}` } }));
  }

  async post<T = any>(path: string, params: Record<string, string | boolean | undefined>): Promise<T> {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v));
    body.set("access_token", this.cfg.token);
    return this.parse(await this.f(`${this.base}/${path}`, { method: "POST", body }));
  }

  private async parse(res: Response) {
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new InstagramError(`Instagram returned HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    if (!res.ok || json.error) {
      const e = json.error ?? {};
      throw new InstagramError(`${e.error_user_msg || e.message || `HTTP ${res.status}`}${e.code ? ` (code ${e.code}${e.error_subcode ? `/${e.error_subcode}` : ""})` : ""}`, e.code, e.error_subcode);
    }
    return json;
  }
}
