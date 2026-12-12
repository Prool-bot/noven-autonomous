const token = process.env.TELEGRAM_BOT_TOKEN;
const channel = process.env.TELEGRAM_CHANNEL_ID;
const message = process.env.MESSAGE_TEXT;

if (!token || !channel || !message) {
  throw new Error("Missing required configuration.");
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

console.log("Telegram message delivered successfully.");
