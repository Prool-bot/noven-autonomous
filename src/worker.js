const ORIGIN = "https://noven-digital.oleh-protasoff.workers.dev";
const REDIRECT_URI = `${ORIGIN}/oauth/x/callback`;
const AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const TOKEN_KEY = "x:account:tokens";
const LOGIN_WINDOW_SECONDS = 900;
const LOGIN_MAX_FAILURES = 5;

function response(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: {
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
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
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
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
  if (!rotated.access_token) throw new Error("X did not return a new access token.");
  // Some OAuth providers rotate refresh tokens; if X omits a replacement, retain the still-valid stored token.
  const next = {
    ...record,
    tokens: { ...rotated, refresh_token: rotated.refresh_token || record.tokens.refresh_token },
    account: record.account || null,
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
  const authorizationUrl = AUTHORIZE_URL + "?" + params.toString();
  const headers = {
    "Set-Cookie": "nov_state=" + encodeURIComponent(state) + "; Path=/oauth/x/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax"
  };
  if ((request.headers.get("Accept") || "").includes("application/json")) {
    return json({ authorization_url: authorizationUrl }, 200, headers);
  }
  return response(null, 302, { Location: authorizationUrl, ...headers });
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
  const record = {
    tokens,
    account: null,
    savedAt: new Date().toISOString(),
    expiresAt: Date.now() + Number(tokens.expires_in || 7200) * 1000
  };
  try {
    await env.OAUTH_KV.put(TOKEN_KEY, await encrypt(record, env.OAUTH_ENCRYPTION_KEY));
  } catch {
    return safePage("Secure token storage failed", "Authorization was not saved. Please contact the site administrator.", 500, clear);
  }
  return safePage("X authorization saved", "OAuth tokens were encrypted and stored successfully. No X API read or test post was made.", 200, clear);
}


async function hmacSha256Base64(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}
async function verifyXWebhookSignature(secret, message, supplied) {
  if (!secret || !supplied || !supplied.startsWith("sha256=")) return false;
  const expected = "sha256=" + await hmacSha256Base64(secret, message);
  return constantTimeEqual(expected, supplied);
}
async function handleXWebhook(request, env) {
  if (!env.X_CLIENT_SECRET || !env.OAUTH_KV) return json({ error: "Webhook is not configured." }, 503);
  const url = new URL(request.url);
  const signature = request.headers.get("X-Twitter-Webhooks-Signature-OAuth2") || "";
  if (request.method === "GET") {
    // X Activity API CRC: sign the raw crc_token with the OAuth 2.0 client secret.
    // The CRC request does not carry an event-signature header or nonce.
    const crcToken = url.searchParams.get("crc_token");
    if (!crcToken || crcToken.length > 4096) {
      return json({ error: "Missing or invalid CRC token." }, 400);
    }
    return json({
      response_token: "sha256=" + await hmacSha256Base64(env.X_CLIENT_SECRET, crcToken)
    });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
  const raw = await request.arrayBuffer();
  if (raw.byteLength > 256 * 1024) return json({ error: "Payload too large." }, 413);
  const bytes = new Uint8Array(raw);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.X_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, bytes);
  const expected = "sha256=" + btoa(String.fromCharCode(...new Uint8Array(digest)));
  if (!constantTimeEqual(expected, signature)) return json({ error: "Invalid webhook signature." }, 401);
  let envelope;
  try { envelope = JSON.parse(new TextDecoder().decode(raw)); } catch { return json({ error: "Invalid JSON." }, 400); }
  const event = envelope?.data;
  if (!event || typeof event.event_uuid !== "string" || typeof event.event_type !== "string") {
    return json({ error: "Unrecognized event envelope." }, 400);
  }
  const eventKey = `x:webhook:event:${event.event_uuid}`;
  if (await env.OAUTH_KV.get(eventKey)) return json({ received: true, duplicate: true });
  const record = {
    event_uuid: event.event_uuid,
    event_type: event.event_type,
    created_at: event.created_at || null,
    tag: event.tag || null,
    received_at: new Date().toISOString()
  };
  await env.OAUTH_KV.put(eventKey, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 14 });
  return json({ received: true, processed: false, event_type: record.event_type });
}

async function handleAppBearerCheck(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
  if (!env.NOVEN_OAUTH_ADMIN_KEY || !env.OAUTH_KV || !env.X_APP_BEARER_TOKEN) {
    return json({ error: "App-only Bearer diagnostic is not configured." }, 503);
  }
  const contentType = request.headers.get("Content-Type") || "";
  const normalizedContentType = contentType.toLowerCase().split(";")[0].trim();
  if (normalizedContentType !== "multipart/form-data" && normalizedContentType !== "application/x-www-form-urlencoded") {
    return json({ error: "Expected a form body with Content-Type multipart/form-data or application/x-www-form-urlencoded." }, 400);
  }
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "The submitted form body is invalid." }, 400);
  }
  if (!await adminAllowed(request, env, form.get("admin_key"))) {
    return json({ error: "Access denied or temporary attempt limit reached." }, 403);
  }
  let upstream;
  try {
    upstream = await fetch("https://api.x.com/2/users/by/username/noven_digital?user.fields=id,username", {
      method: "GET",
      headers: { Authorization: `Bearer ${env.X_APP_BEARER_TOKEN}`, Accept: "application/json" },
      signal: AbortSignal.timeout(12000)
    });
  } catch {
    return json({ ok: false, stage: "network", message: "Could not reach X API. No credential values were exposed." }, 502);
  }
  let payload = {};
  try { payload = await upstream.json(); } catch {}
  if (upstream.ok && payload?.data?.id) {
    return json({ ok: true, authenticated: true, endpoint: "users/by/username", account: payload.data.username, user_id: payload.data.id, note: "One read-only X API request completed." });
  }
  const safeErrors = Array.isArray(payload?.errors)
    ? payload.errors.map(item => ({ title: item.title || null, type: item.type || null, detail: item.detail || null, status: item.status || null }))
    : [];
  return json({
    ok: false,
    authenticated: upstream.status !== 401 && upstream.status !== 403,
    http_status: upstream.status,
    errors: safeErrors,
    note: "X rejected the lookup or the app lacks endpoint access. No token was returned."
  }, 200);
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
    return json({ connected: true, account: record.account || null, expires_at: new Date(record.expiresAt).toISOString(), refreshed: record.savedAt });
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
      return html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>X connection — NOVEN</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;background:#101a19;color:#eef4e8"><p style="color:#b8f36a;letter-spacing:.15em">NOVEN — THE DIGITAL EXPERIMENT</p><h1>Connect X account</h1><p>Enter the private NOVEN authorization key configured by the site owner. This page does not publish posts.</p><form id="x-connect-form" method="post" action="/oauth/x/start"><label>Authorization key<br><input name="admin_key" type="password" required autocomplete="current-password" style="box-sizing:border-box;width:100%;padding:12px;margin:10px 0;background:#172522;color:white;border:1px solid #52645b"></label><button id="x-connect-button" type="submit" style="padding:12px 18px;background:#b8f36a;border:0">Continue to X</button><p id="x-connect-status" role="status" aria-live="polite"></p></form><script src="/oauth/x/client.js" defer></script></body></html>`);
    }
    if (url.pathname === "/oauth/x/client.js") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
      const script = `const form = document.getElementById("x-connect-form");
const button = document.getElementById("x-connect-button");
const status = document.getElementById("x-connect-status");
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = "Starting secure connection…";
  try {
    const result = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
      credentials: "same-origin"
    });
    const data = await result.json();
    if (!result.ok || !data.authorization_url) {
      throw new Error(data.error || "Authorization could not be started. Check the key or wait for the temporary limit to expire.");
    }
    window.location.assign(data.authorization_url);
  } catch (error) {
    status.textContent = error.message || "Connection failed. Please try again later.";
    button.disabled = false;
  }
});`;
      return response(script, 200, { "Content-Type": "text/javascript; charset=utf-8" });
    }
    if (url.pathname === "/webhooks/x") return handleXWebhook(request, env);
    if (url.pathname === "/oauth/x/start") return handleStart(request, env);
    if (url.pathname === "/oauth/x/callback") return handleCallback(request, env);

    if (url.pathname === "/oauth/x/preview") {
      if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
      if (!env.NOVEN_OAUTH_ADMIN_KEY || !env.OAUTH_KV || !env.OAUTH_ENCRYPTION_KEY) {
        return json({ error: "Publisher preview is not configured." }, 503);
      }
      const form = await request.formData();
      if (!await adminAllowed(request, env, form.get("admin_key"))) {
        return json({ error: "Access denied or temporary attempt limit reached." }, 403);
      }
      const draft = String(form.get("text") || "").trim();
      if (!draft) return json({ error: "Draft text is required." }, 400);
      if (draft.length > 10000) return json({ error: "Draft exceeds the 10,000-character safety limit." }, 413);
      let record;
      try {
        const encrypted = await env.OAUTH_KV.get(TOKEN_KEY);
        if (!encrypted) return json({ error: "No X account is connected." }, 409);
        record = await decrypt(encrypted, env.OAUTH_ENCRYPTION_KEY);
      } catch {
        return json({ error: "The stored X connection could not be read safely." }, 502);
      }
      if (!record?.tokens?.access_token || !record?.tokens?.refresh_token) {
        return json({ error: "The stored X connection is incomplete; reconnect the account." }, 409);
      }
      const codePoints = Array.from(draft).length;
      return json({
        mode: "preview_only",
        published: false,
        x_api_called: false,
        connected: true,
        token_expires_at: record.expiresAt ? new Date(record.expiresAt).toISOString() : null,
        draft,
        length: {
          unicode_code_points: codePoints,
          basic_280_check: codePoints <= 280,
          note: "This is a preliminary character count, not X's weighted character-count validation. URLs and some Unicode characters are weighted differently."
        },
        next_step: "Review the draft. This endpoint never publishes or sends the draft to X."
      });
    }
    if (url.pathname === "/oauth/x/app-bearer-check") return handleAppBearerCheck(request, env);
    if (url.pathname === "/oauth/x/refresh") return handleRefresh(request, env);
    if (url.pathname === "/oauth/x/health") {
      // Expose presence checks only. Never return secret values or lengths.
      const checks = {
        x_client_id: typeof env.X_CLIENT_ID === "string" && env.X_CLIENT_ID.length > 0,
        x_client_secret: typeof env.X_CLIENT_SECRET === "string" && env.X_CLIENT_SECRET.length > 0,
        encryption_key: typeof env.OAUTH_ENCRYPTION_KEY === "string" && env.OAUTH_ENCRYPTION_KEY.length > 0,
        admin_key: typeof env.NOVEN_OAUTH_ADMIN_KEY === "string" && env.NOVEN_OAUTH_ADMIN_KEY.length > 0,
        kv_binding: Boolean(env.OAUTH_KV && typeof env.OAUTH_KV.get === "function" && typeof env.OAUTH_KV.put === "function")
      };
      return json({
        service: "NOVEN X OAuth",
        configured: Object.values(checks).every(Boolean),
        checks,
        redirect_uri: REDIRECT_URI
      });
    }
    // Cloudflare's dashboard preview may not inject the ASSETS binding.
    // Keep the OAuth Worker usable there instead of throwing on a missing binding.
    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    if (url.pathname === "/") {
      return Response.redirect(new URL("/oauth/x", url.origin).toString(), 302);
    }
    return new Response("Static assets binding is unavailable in this preview. Open /oauth/x to test the OAuth flow.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
};
