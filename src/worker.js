const ORIGIN = "https://noven-digital.oleh-protasoff.workers.dev";
const REDIRECT_URI = `${ORIGIN}/oauth/x/callback`;
const AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const ME_URL = "https://api.x.com/2/users/me";
const TOKEN_KEY = "x:account:tokens";
const LOGIN_WINDOW_SECONDS = 900;
const LOGIN_MAX_FAILURES = 5;

function response(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: {
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    ...headers
  }});
}
function html(body, status = 200, headers = {}) {
  return response(body, status, { "Content-Type": "text/html; charset=utf-8", ...headers });
}
function json(data, status = 200, headers = {}) {
  return response(JSON.stringify(data), status, { "Content-Type": "application/json; charset=utf-8", ...headers });
}
function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}
function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
}
function fromBase64(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized), c => c.charCodeAt(0));
}
async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function encryptionCryptoKey(secret, usages) {
  const keyBytes = fromBase64(secret);
  if (keyBytes.length !== 32) throw new Error("Encryption key must decode to 32 bytes.");
  return crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, usages);
}
async function encrypt(value, secret) {
  const key = await encryptionCryptoKey(secret, ["encrypt"]);
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ v: 1, iv: b64url(iv), data: b64url(new Uint8Array(ciphertext)) });
}
async function decrypt(value, secret) {
  const envelope = JSON.parse(value);
  if (envelope.v !== 1 || !envelope.iv || !envelope.data) throw new Error("Unsupported encrypted token record.");
  const key = await encryptionCryptoKey(secret, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data));
  return JSON.parse(new TextDecoder().decode(plaintext));
}
function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function adminAllowed(request, env, suppliedKey) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = b64url(await sha256(ip));
  const key = `oauth:login-failures:${digest}`;
  const failures = Number(await env.OAUTH_KV.get(key) || 0);
  if (failures >= LOGIN_MAX_FAILURES) return false;
  if (!constantTimeEqual(String(suppliedKey || ""), env.NOVEN_OAUTH_ADMIN_KEY || "")) {
    await env.OAUTH_KV.put(key, String(failures + 1), { expirationTtl: LOGIN_WINDOW_SECONDS });
    return false;
  }
  await env.OAUTH_KV.delete(key);
  return true;
}
async function accountForAccessToken(accessToken) {
  const res = await fetch(ME_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error("X account identity could not be verified.");
  const payload = await res.json();
  if (!payload?.data?.id || !payload?.data?.username) throw new Error("X returned an incomplete account identity.");
  return { id: String(payload.data.id), username: String(payload.data.username) };
}
async function refreshRecord(record, env) {
  if (!record?.tokens?.refresh_token) throw new Error("No refresh token is stored.");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: record.tokens.refresh_token
  });
  const basic = btoa(`${env.X_CLIENT_ID}:${env.X_CLIENT_SECRET}`);
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error("X rejected the refresh-token request.");
  const rotated = await res.json();
  if (!rotated.access_token || !rotated.refresh_token) throw new Error("X did not return a complete rotated token set.");
  const account = await accountForAccessToken(rotated.access_token);
  const next = {
    ...record,
    tokens: rotated,
    account,
    savedAt: new Date().toISOString(),
    expiresAt: Date.now() + Number(rotated.expires_in || 7200) * 1000
  };
  await env.OAUTH_KV.put(TOKEN_KEY, await encrypt(next, env.OAUTH_ENCRYPTION_KEY));
  return next;
}
async function loadValidRecord(env) {
  const encrypted = await env.OAUTH_KV.get(TOKEN_KEY);
  if (!encrypted) throw new Error("No X account is connected.");
  let record = await decrypt(encrypted, env.OAUTH_ENCRYPTION_KEY);
  if (!record?.tokens?.access_token) throw new Error("Stored X token record is invalid.");
  if (Date.now() >= Number(record.expiresAt || 0) - 5 * 60 * 1000) {
    record = await refreshRecord(record, env);
  }
  return record;
}
const clearStateCookie = "nov_state=; Path=/oauth/x/callback; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
const safePage = (title, message, status = 200, headers = {}) =>
  html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} — NOVEN</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;background:#101a19;color:#eef4e8"><p style="color:#b8f36a;letter-spacing:.15em">NOVEN — THE DIGITAL EXPERIMENT</p><h1>${title}</h1><p>${message}</p><p><a style="color:#b8f36a" href="/">Return to NOVEN</a></p></body></html>`, status, headers);

async function handleStart(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
  if (!env.NOVEN_OAUTH_ADMIN_KEY || !env.X_CLIENT_ID || !env.X_CLIENT_SECRET || !env.OAUTH_ENCRYPTION_KEY || !env.OAUTH_KV) {
    return json({ error: "OAuth is not configured. Required Worker secrets and KV binding are missing." }, 503);
  }
  const form = await request.formData();
  if (!await adminAllowed(request, env, form.get("admin_key"))) {
    return safePage("Access denied", "The access key was not accepted or the temporary attempt limit was reached.", 403);
  }
  const state = b64url(randomBytes(32));
  const verifier = b64url(randomBytes(48));
  const challenge = b64url(await sha256(verifier));
  await env.OAUTH_KV.put(`oauth:state:${state}`, JSON.stringify({ verifier, createdAt: Date.now() }), { expirationTtl: 600 });
  const params = new URLSearchParams({
    response_type: "code",
    client_id: env.X_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: "tweet.read tweet.write users.read offline.access",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  });
  return response(null, 302, {
    Location: `${AUTHORIZE_URL}?${params.toString()}`,
    "Set-Cookie": `nov_state=${encodeURIComponent(state)}; Path=/oauth/x/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax`
  });
}

async function handleCallback(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const clear = { "Set-Cookie": clearStateCookie };
  if (url.searchParams.has("error")) return safePage("Authorization not completed", "X did not complete the authorization request.", 400, clear);
  if (!state || !code || cookieValue(request, "nov_state") !== state) {
    return safePage("Authorization could not be verified", "Restart the connection process from NOVEN.", 400, clear);
  }
  if (!env.OAUTH_KV || !env.X_CLIENT_ID || !env.X_CLIENT_SECRET || !env.OAUTH_ENCRYPTION_KEY) {
    return safePage("OAuth service is not configured", "Required configuration is missing.", 503, clear);
  }
  const stateKey = `oauth:state:${state}`;
  const saved = await env.OAUTH_KV.get(stateKey);
  await env.OAUTH_KV.delete(stateKey);
  if (!saved) return safePage("Authorization request expired", "Restart the connection process from NOVEN.", 400, clear);
  let verifier;
  try { verifier = JSON.parse(saved).verifier; } catch { return safePage("Invalid authorization state", "Restart the connection process from NOVEN.", 400, clear); }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier
  });
  const basic = btoa(`${env.X_CLIENT_ID}:${env.X_CLIENT_SECRET}`);
  let tokenResponse;
  try {
    tokenResponse = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    return safePage("Token exchange failed", "Please restart authorization. No credentials were displayed.", 502, clear);
  }
  if (!tokenResponse.ok) return safePage("X authorization could not be completed", "The token exchange was rejected. No token details were logged or displayed.", 502, clear);
  let tokens;
  try { tokens = await tokenResponse.json(); } catch { return safePage("Invalid token response", "X returned an unreadable response.", 502, clear); }
  if (!tokens.access_token || !tokens.refresh_token) {
    return safePage("Offline access was not granted", "Restart authorization and ensure offline.access is included.", 502, clear);
  }
  let account;
  try { account = await accountForAccessToken(tokens.access_token); }
  catch { return safePage("Account verification failed", "The X identity could not be confirmed. No account connection was saved.", 502, clear); }
  const record = {
    tokens,
    account,
    savedAt: new Date().toISOString(),
    expiresAt: Date.now() + Number(tokens.expires_in || 7200) * 1000
  };
  try {
    await env.OAUTH_KV.put(TOKEN_KEY, await encrypt(record, env.OAUTH_ENCRYPTION_KEY));
  } catch {
    return safePage("Secure token storage failed", "Authorization was not saved. Please contact the site administrator.", 500, clear);
  }
  return safePage("X account connected", `The account @${account.username} was verified and its OAuth tokens were encrypted and stored. No test post has been published.`, 200, clear);
}

async function handleRefresh(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
  if (!env.NOVEN_OAUTH_ADMIN_KEY || !env.OAUTH_KV || !env.OAUTH_ENCRYPTION_KEY || !env.X_CLIENT_ID || !env.X_CLIENT_SECRET) {
    return json({ error: "OAuth is not configured." }, 503);
  }
  const form = await request.formData();
  if (!await adminAllowed(request, env, form.get("admin_key"))) return json({ error: "Access denied or temporary attempt limit reached." }, 403);
  try {
    const record = await loadValidRecord(env);
    return json({ connected: true, account: record.account, expires_at: new Date(record.expiresAt).toISOString(), refreshed: record.savedAt });
  } catch {
    return json({ error: "The stored X connection could not be refreshed or verified. Reauthorization may be required." }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== new URL(ORIGIN).hostname) return response("Not found.", 404);
    if (url.pathname === "/oauth/x") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
      if (!env.NOVEN_OAUTH_ADMIN_KEY) return json({ error: "OAuth setup is pending." }, 503);
      return html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>X connection — NOVEN</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;background:#101a19;color:#eef4e8"><p style="color:#b8f36a;letter-spacing:.15em">NOVEN — THE DIGITAL EXPERIMENT</p><h1>Connect X account</h1><p>Enter the private NOVEN authorization key configured by the site owner. This page does not publish posts.</p><form method="post" action="/oauth/x/start"><label>Authorization key<br><input name="admin_key" type="password" required autocomplete="current-password" style="box-sizing:border-box;width:100%;padding:12px;margin:10px 0;background:#172522;color:white;border:1px solid #52645b"></label><button style="padding:12px 18px;background:#b8f36a;border:0">Continue to X</button></form></body></html>`);
    }
    if (url.pathname === "/oauth/x/start") return handleStart(request, env);
    if (url.pathname === "/oauth/x/callback") return handleCallback(request, env);
    if (url.pathname === "/oauth/x/refresh") return handleRefresh(request, env);
    if (url.pathname === "/oauth/x/health") {
      return json({
        service: "NOVEN X OAuth",
        configured: Boolean(env.X_CLIENT_ID && env.X_CLIENT_SECRET && env.OAUTH_ENCRYPTION_KEY && env.NOVEN_OAUTH_ADMIN_KEY && env.OAUTH_KV),
        redirect_uri: REDIRECT_URI
      });
    }
    return env.ASSETS.fetch(request);
  }
};
