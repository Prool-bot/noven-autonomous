const ORIGIN = "https://noven-digital.oleh-protasoff.workers.dev";
const REDIRECT_URI = `${ORIGIN}/oauth/x/callback`;
const AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const TOKEN_KEY = "x:account:tokens";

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
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized), c => c.charCodeAt(0));
}
async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function encrypt(value, secret) {
  const keyBytes = fromBase64(secret);
  if (keyBytes.length !== 32) throw new Error("Encryption key must decode to 32 bytes.");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ v: 1, iv: b64url(iv), data: b64url(new Uint8Array(ciphertext)) });
}
function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}
const clearStateCookie = "nov_state=; Path=/oauth/x/callback; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
const safePage = (title, message) => html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title} — NOVEN</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;background:#101a19;color:#eef4e8"><p style="color:#b8f36a;letter-spacing:.15em">NOVEN — THE DIGITAL EXPERIMENT</p><h1>${title}</h1><p>${message}</p><p><a style="color:#b8f36a" href="/">Return to NOVEN</a></p></body></html>`);

async function handleStart(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, { Allow: "POST" });
  if (!env.NOVEN_OAUTH_ADMIN_KEY || !env.X_CLIENT_ID || !env.X_CLIENT_SECRET || !env.OAUTH_ENCRYPTION_KEY || !env.OAUTH_KV) {
    return json({ error: "OAuth is not configured. Required Worker secrets and KV binding are missing." }, 503);
  }
  const form = await request.formData();
  if (String(form.get("admin_key") || "") !== env.NOVEN_OAUTH_ADMIN_KEY) {
    return safePage("Access denied", "The access key was not accepted."), response("Access denied.", 403);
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
  if (url.searchParams.has("error")) return safePage("Authorization not completed", "X did not complete the authorization request." , 400);
  if (!state || !code || cookieValue(request, "nov_state") !== state) {
    return html("<h1>Authorization could not be verified.</h1>", 400, clear);
  }
  if (!env.OAUTH_KV || !env.X_CLIENT_ID || !env.X_CLIENT_SECRET || !env.OAUTH_ENCRYPTION_KEY) {
    return html("<h1>OAuth service is not configured.</h1>", 503, clear);
  }
  const stateKey = `oauth:state:${state}`;
  const saved = await env.OAUTH_KV.get(stateKey);
  await env.OAUTH_KV.delete(stateKey);
  if (!saved) return html("<h1>This authorization request expired or was already used.</h1>", 400, clear);
  let verifier;
  try { verifier = JSON.parse(saved).verifier; } catch { return html("<h1>Invalid authorization state.</h1>", 400, clear); }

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
      headers: {
        "Authorization": `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body,
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    return html("<h1>Token exchange failed.</h1><p>Please restart authorization. No credentials were displayed.</p>", 502, clear);
  }
  if (!tokenResponse.ok) {
    return html("<h1>X authorization could not be completed.</h1><p>The token exchange was rejected. No token details were logged or displayed.</p>", 502, clear);
  }
  let tokens;
  try { tokens = await tokenResponse.json(); } catch { return html("<h1>Invalid token response.</h1>", 502, clear); }
  if (!tokens.access_token || !tokens.refresh_token) {
    return html("<h1>Offline access was not granted.</h1><p>Restart authorization and ensure offline.access is included.</p>", 502, clear);
  }
  const record = {
    tokens,
    savedAt: new Date().toISOString(),
    expiresAt: Date.now() + Number(tokens.expires_in || 7200) * 1000
  };
  try {
    const encrypted = await encrypt(record, env.OAUTH_ENCRYPTION_KEY);
    await env.OAUTH_KV.put(TOKEN_KEY, encrypted);
  } catch {
    return html("<h1>Secure token storage failed.</h1><p>Authorization was not saved. Please contact the site administrator.</p>", 500, clear);
  }
  return html("<h1>X authorization completed.</h1><p>The OAuth tokens have been encrypted and stored. No test post has been published. You can close this page.</p>", 200, clear);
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
    if (url.pathname === "/oauth/x/health") {
      return json({ service: "NOVEN X OAuth", configured: Boolean(env.X_CLIENT_ID && env.X_CLIENT_SECRET && env.OAUTH_ENCRYPTION_KEY && env.NOVEN_OAUTH_ADMIN_KEY && env.OAUTH_KV), redirect_uri: REDIRECT_URI });
    }
    return env.ASSETS.fetch(request);
  }
};
