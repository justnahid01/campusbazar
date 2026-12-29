const ORIGIN = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");
const BASE = ORIGIN + "/api";
const KEY = "cb_token";

export const getToken = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t: string | null) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

/** Called when the server says our login is no longer valid (expired, password changed elsewhere, banned...). */
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

/** Photos come back as "/api/files/<id>"; put the API address in front (needed when the site and API are on different addresses). */
export const fileUrl = (u: string) => (/^https?:\/\//.test(u) ? u : ORIGIN + u);

function authHeaders(): Record<string, string> {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function send(path: string, opts: { method?: string; body?: unknown }): Promise<Response> {
  const headers = authHeaders();
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.body); }
  let res: Response;
  try { res = await fetch(BASE + path, { method: opts.method ?? (body ? "POST" : "GET"), headers, body }); }
  catch { throw new Error("Can't reach the server. Is the backend running?"); }
  if (res.status === 401 && getToken() && !path.startsWith("/auth/login")) onUnauthorized();
  return res;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await send(path, opts);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Error ${res.status}`);
  return json as T;
}

/** Fetch a private image (needs the login header, so a plain <img src> can't do it) and return a temporary browser URL. */
export async function apiImageUrl(path: string): Promise<string> {
  const res = await send(path, {});
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error((j as { error?: string }).error ?? `Error ${res.status}`); }
  return URL.createObjectURL(await res.blob());
}
