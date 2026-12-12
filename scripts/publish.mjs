import { readFile } from "node:fs/promises";

const token = process.env.TELEGRAM_BOT_TOKEN;
const channel = process.env.TELEGRAM_CHANNEL_ID;
let message = process.env.MESSAGE_TEXT?.trim();

if (!token || !channel) {
  throw new Error("Missing required Telegram configuration.");
}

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

function normalizeText(value) {
  return value
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en");
}

if (!message) {
  const raw = await readFile(new URL("../content/posts.json", import.meta.url), "utf8");
  const queue = JSON.parse(raw);
  if (!Array.isArray(queue.posts) || queue.posts.length === 0) {
    throw new Error("The editorial queue is empty.");
  }

  // Select by the configured editorial timezone, not the runner's UTC date.
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: queue.timezone || "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const part = Object.fromEntries(dateParts.map(item => [item.type, item.value]));
  const dayNumber = Math.floor(Date.UTC(Number(part.year), Number(part.month) - 1, Number(part.day)) / 86400000);
  const index = ((dayNumber % queue.posts.length) + queue.posts.length) % queue.posts.length;
  message = String(queue.posts[index]).trim();
  console.log(`Selected scheduled editorial post ${index + 1}/${queue.posts.length} for ${part.year}-${part.month}-${part.day} (${queue.timezone || "Europe/Istanbul"}).`);
}

if (!message || message.length > 4096) {
  throw new Error("Message is empty or exceeds Telegram's 4096-character limit.");
}

// Avoid duplicate publication when a manual test, retry or delayed cron request
// overlaps with a message already visible in the public channel archive.
const username = channel.replace(/^@/, "");
const archiveResponse = await fetchWithRetry(`https://t.me/s/${encodeURIComponent(username)}`, {
  headers: { "user-agent": "NOVEN-Publisher/1.1" }
}, "Telegram public archive");
if (!archiveResponse.ok) {
  throw new Error(`Could not verify recent channel history (HTTP ${archiveResponse.status}); refusing to risk a duplicate post.`);
}
const archiveHtml = await archiveResponse.text();
const messageMatches = [...archiveHtml.matchAll(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)];
const dateMatches = [...archiveHtml.matchAll(/class="tgme_widget_message_date"[^>]*>\s*<time[^>]*datetime="([^"]+)"/g)]
  .map(match => ({ index: match.index, date: new Date(match[1]) }));
if (messageMatches.length === 0 && /tgme_widget_message_wrap/.test(archiveHtml)) {
  throw new Error("Channel archive contains posts but their text could not be inspected; refusing to risk a duplicate post.");
}
if (messageMatches.length > 0 && dateMatches.length === 0) {
  throw new Error("Channel archive timestamps could not be inspected; refusing to risk a duplicate post.");
}
const cutoff = Date.now() - 36 * 60 * 60 * 1000;
const recentMessages = messageMatches.map(match => {
  const timestamp = dateMatches.find(item => item.index > match.index)?.date;
  return { text: normalizeText(match[1]), timestamp };
}).filter(item => item.timestamp && item.timestamp.getTime() >= cutoff && item.timestamp.getTime() <= Date.now() + 5 * 60 * 1000);
const normalizedMessage = normalizeText(message);
if (normalizedMessage && recentMessages.some(item => item.text === normalizedMessage)) {
  console.log("SKIPPED: identical message was published within the last 36 hours.");
  process.exit(0);
}
if (process.env.DRY_RUN === "true") {
  console.log("DRY_RUN_READY: archive was inspected; no matching duplicate was found; no Telegram message was sent.");
  process.exit(0);
}

const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    chat_id: channel,
    text: message,
    disable_web_page_preview: true
  })
});

const result = await response.json();
if (!response.ok || !result.ok) {
  throw new Error(`Telegram API request failed (HTTP ${response.status}).`);
}

console.log(`Telegram message delivered successfully (message_id=${result.result.message_id}).`);
