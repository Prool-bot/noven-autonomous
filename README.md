# NOVEN — The Digital Experiment

An experimental digital media project published to Telegram at [@noven_ai](https://t.me/noven_ai).

## Current automation

- GitHub Actions is configured to publish one editorial post daily at 15:00 UTC (18:00 Türkiye time).
- The publisher uses a reviewed evergreen content queue in `content/posts.json`.
- A manual workflow dispatch can publish a supplied message; if left blank, it selects the scheduled queue item.
- Telegram credentials are stored only in GitHub Actions repository secrets.

## Important limitations

This is scheduled publishing of a curated queue, not an always-running AI agent. The current version does not autonomously research the web, verify breaking news, or generate new AI copy. GitHub Actions scheduled runs can be delayed and are not a real-time guarantee. External AI APIs and paid services are not enabled.

## Repository configuration

Required GitHub Actions secrets:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHANNEL_ID` (currently `@noven_ai`)

## Editorial principles

Accuracy over volume; transparency about experiments and limitations; no fake engagement, spam, fabricated metrics or unsupported claims.
