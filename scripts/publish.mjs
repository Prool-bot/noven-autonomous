import { readFile } from "node:fs/promises";

const token = process.env.TELEGRAM_BOT_TOKEN;
const channel = process.env.TELEGRAM_CHANNEL_ID;
let message = process.env.MESSAGE_TEXT?.trim();

if (!token || !channel) {
  throw new Error("Missing required Telegram configuration.");
}

if (!message) {
  const raw = await readFile(new URL("../content/posts.json", import.meta.url), "utf8");
  const queue = JSON.parse(raw);
  if (!Array.isArray(queue.posts) || queue.posts.length === 0) {
    throw new Error("The editorial queue is empty.");
  }
  const dayNumber = Math.floor(Date.now() / 86400000);
  const post = queue.posts[dayNumber % queue.posts.length];
  message = post;
  console.log(`Selected scheduled editorial post ${(dayNumber % queue.posts.length) + 1}/${queue.posts.length}.`);
}

if (message.length > 4096) {
  throw new Error("Message exceeds Telegram's 4096-character limit.");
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
