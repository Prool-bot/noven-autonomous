import { readFile } from "node:fs/promises";

const token = process.env.TELEGRAM_BOT_TOKEN;
const channel = process.env.TELEGRAM_CHANNEL_ID || "@noven_ai";
const expectedUsername = channel.replace(/^@/, "").toLowerCase();

if (!token || !channel) throw new Error("Missing Telegram configuration.");

async function fetchWithRetry(url, options = {}, label = "request") {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
      if ((response.status === 429 || response.status >= 500) && attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, 700 * attempt));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 700 * attempt));
    }
  }
  throw new Error(`${label} unavailable after three attempts: ${lastError?.message || "network error"}`);
}

async function telegram(method, payload = {}) {
  const response = await fetchWithRetry(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok || !data.ok) {
    throw new Error(`Telegram ${method} failed (HTTP ${response.status}).`);
  }
  return data.result;
}

const checks = [];
const warnings = [];
const warn = (name, detail) => {
  warnings.push({ name, detail });
  console.warn(`WARN: ${name} — ${detail}`);
};
const pass = (name, detail) => {
  checks.push({ name, ok: true, detail });
  console.log(`PASS: ${name} — ${detail}`);
};
const fail = (name, detail) => {
  checks.push({ name, ok: false, detail });
  console.error(`FAIL: ${name} — ${detail}`);
};

async function verifyCronSchedule() {
  const apiKey = process.env.CRON_JOB_ORG_API_KEY;
  if (!apiKey) {
    fail("cron-job.org scheduler", "CRON_JOB_ORG_API_KEY is not configured.");
    return;
  }
  const base = "https://api.cron-job.org";
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };
  async function cronApi(path) {
    const response = await fetchWithRetry(`${base}${path}`, { headers }, "cron-job.org API");
    if (!response.ok) throw new Error(`cron-job.org API returned HTTP ${response.status}.`);
    return response.json();
  }
  const publishUrl = "https://api.github.com/repos/Prool-bot/noven-autonomous/actions/workflows/publish.yml/dispatches";
  const growthRadarUrl = "https://api.github.com/repos/Prool-bot/noven-autonomous/actions/workflows/growth-radar.yml/dispatches";
  const expected = [
    { title: "NOVEN — Publisher", url: publishUrl, body: JSON.stringify({ ref: "main", inputs: { mode: "publish" } }), hours: [18] },
    { title: "NOVEN — Monitor", url: publishUrl, body: JSON.stringify({ ref: "main", inputs: { mode: "monitor" } }), hours: [0, 6, 12, 18] },
    { title: "NOVEN — Growth Radar", url: growthRadarUrl, body: JSON.stringify({ ref: "main" }), hours: [9] }
  ];
  const listing = await cronApi("/jobs");
  if (listing.someFailed) throw new Error("cron-job.org returned an incomplete job list.");
  for (const item of expected) {
    const matches = (listing.jobs || []).filter(job => job.title === item.title);
    if (matches.length !== 1) throw new Error(`Expected exactly one "${item.title}" job; found ${matches.length}.`);
    const result = await cronApi(`/jobs/${matches[0].jobId}`);
    const job = result.jobDetails || {};
    const extended = job.extendedData || {};
    const schedule = job.schedule || {};
    const sameHours = JSON.stringify([...(schedule.hours || [])].sort((a,b) => a-b)) === JSON.stringify([...item.hours].sort((a,b) => a-b));
    const authPresent = Object.keys(extended.headers || {}).some(key => key.toLowerCase() === "authorization");
    if (!job.enabled || job.url !== item.url || job.requestMethod !== 1 ||
        (extended.body || "") !== item.body ||
        schedule.timezone !== "Europe/Istanbul" || !sameHours ||
        JSON.stringify(schedule.minutes || []) !== "[0]" ||
        JSON.stringify(schedule.mdays || []) !== "[-1]" ||
        JSON.stringify(schedule.months || []) !== "[-1]" ||
        JSON.stringify(schedule.wdays || []) !== "[-1]" || !authPresent) {
      throw new Error(`"${item.title}" is disabled or its dispatch/schedule configuration has drifted.`);
    }
  }
  pass("cron-job.org scheduler", "Publisher, Monitor and Growth Radar jobs are enabled with the expected workflow endpoints, modes and Europe/Istanbul schedules.");
}

try {
  await verifyCronSchedule();
} catch (error) {
  if (/HTTP 429/.test(error.message)) {
    warn("cron-job.org scheduler", "The scheduler API rate-limited this inspection (HTTP 429). Existing jobs were not changed; configuration could not be re-verified in this run.");
  } else {
    fail("cron-job.org scheduler", error.message);
  }
}

async function verifyWebsite() {
  const base = process.env.NOVEN_SITE_URL || "https://noven-digital.oleh-protasoff.workers.dev";
  const expectedHost = new URL(base).host;
  const routes = [
    { path: "/", type: "text/html", required: ["NOVEN — The Digital Experiment", 'rel="canonical"', "application/ld+json", "t.me/noven_ai"] },
    { path: "/style.css", type: "text/css" },
    { path: "/script.js", type: "javascript" },
    { path: "/favicon.svg", type: "image/svg+xml" },
    { path: "/og.svg", type: "image/svg+xml" },
    { path: "/robots.txt", type: "text/plain", required: ["/sitemap.xml", expectedHost] },
    { path: "/sitemap.xml", type: "xml", required: [expectedHost] },
    { path: "/feed.xml", type: "xml", required: [expectedHost, "<rss"] }
  ];
  for (const route of routes) {
    const response = await fetchWithRetry(new URL(route.path, base).toString(), {
      headers: { "user-agent": "NOVEN-Monitor/1.0" }
    }, `NOVEN website ${route.path}`);
    if (!response.ok) throw new Error(`Website route ${route.path} returned HTTP ${response.status}.`);
    const body = await response.text();
    const contentType = response.headers.get("content-type") || "";
    if (route.type === "text/html" && !contentType.includes("text/html")) throw new Error("Homepage content type is not HTML.");
    if (route.type === "text/css" && !contentType.includes("text/css")) throw new Error("Stylesheet content type is not CSS.");
    if (route.required?.some(value => !body.includes(value))) throw new Error(`Website route ${route.path} is missing required content or production-host metadata.`);
  }
  pass("NOVEN website", `Homepage, CSS, JavaScript, icons, robots, sitemap and RSS are reachable at ${expectedHost}.`);
}

try {
  await verifyWebsite();
} catch (error) {
  fail("NOVEN website", error.message);
}

// 1. Editorial queue integrity.
const raw = await readFile(new URL("../content/posts.json", import.meta.url), "utf8");
const queue = JSON.parse(raw);
if (!Array.isArray(queue.posts) || queue.posts.length < 3) {
  fail("editorial queue", "Expected at least three posts.");
} else {
  const normalized = queue.posts.map(p => String(p).trim());
  const unique = new Set(normalized.map(p => p.toLowerCase()));
  if (normalized.some(p => !p || p.length > 4096 || p.length < 100)) {
    fail("editorial queue", "A post is empty or outside the 100–4096 character range.");
  } else if (unique.size !== normalized.length) {
    fail("editorial queue", "Duplicate posts detected.");
  } else {
    pass("editorial queue", `${normalized.length} unique posts; all within Telegram limits.`);
  }
}

// 2. Ensure GitHub Actions is an executor, not the scheduler.
const workflow = await readFile(new URL("../.github/workflows/publish.yml", import.meta.url), "utf8");
if (/^\s{2}schedule:/m.test(workflow)) {
  fail("external scheduler architecture", "GitHub Actions schedule was found; cron-job.org must be the scheduler.");
} else if (!/workflow_dispatch:/m.test(workflow) || !/mode/.test(workflow)) {
  fail("external scheduler architecture", "Workflow dispatch with a mode input is missing.");
} else {
  pass("external scheduler architecture", "Workflow dispatch is enabled; no internal schedule detected.");
}

// 3. Verify Telegram bot identity and channel admin permissions.
const me = await telegram("getMe");
const chat = await telegram("getChat", { chat_id: channel });
if ((chat.username || "").toLowerCase() !== expectedUsername) {
  fail("channel identity", `Expected @${expectedUsername}; Telegram returned a different channel.`);
} else {
  pass("channel identity", `Connected to @${chat.username}.`);
}
const member = await telegram("getChatMember", { chat_id: channel, user_id: me.id });
if (!["administrator", "creator"].includes(member.status)) {
  fail("bot permissions", `Bot status is ${member.status}; administrator access is required.`);
} else if (member.status === "administrator" && member.can_post_messages === false) {
  fail("bot permissions", "Bot is an administrator but cannot post messages.");
} else {
  pass("bot permissions", "Bot has channel administrator status.");
}
const memberCount = await telegram("getChatMemberCount", { chat_id: channel });
pass("channel availability", `Telegram API reachable; subscriber count: ${memberCount}.`);

// 4. Inspect public channel archive for the latest published post.
const page = await fetchWithRetry(`https://t.me/s/${expectedUsername}`, {
  headers: { "user-agent": "NOVEN-Monitor/1.0" }
}, "Telegram public archive");
if (!page.ok) {
  fail("public channel archive", `Public archive returned HTTP ${page.status}.`);
} else {
  const html = await page.text();
  const dates = [...html.matchAll(/class="tgme_widget_message_date"[^>]*>\s*<time[^>]*datetime="([^"]+)"/g)]
    .map(m => new Date(m[1]))
    .filter(d => !Number.isNaN(d.getTime()));
  if (dates.length === 0) {
    fail("latest publication", "No public post timestamps could be read.");
  } else {
    const latest = new Date(Math.max(...dates.map(d => d.getTime())));
    const ageHours = (Date.now() - latest.getTime()) / 3600000;
    if (ageHours > 36) {
      fail("latest publication", `Latest visible post is ${ageHours.toFixed(1)} hours old (threshold: 36h).`);
    } else {
      pass("latest publication", `Latest visible post is ${ageHours.toFixed(1)} hours old.`);
    }
  }
}

const failed = checks.filter(c => !c.ok);
console.log(`NOVEN_MONITOR_RESULT=${failed.length === 0 ? "HEALTHY" : "ISSUES"}`);
console.log(`Checks: ${checks.length}; passed: ${checks.length - failed.length}; failed: ${failed.length}; warnings: ${warnings.length}.`);
if (failed.length) {
  throw new Error(`NOVEN monitor found ${failed.length} issue(s): ${failed.map(x => x.name).join(", ")}.`);
}
