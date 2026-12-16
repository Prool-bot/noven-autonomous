# NOVEN Growth Radar — MVP

The Growth Radar discovers public discussions on Reddit and Hacker News from the previous seven days, scores them for editorial relevance, deduplicates URLs, and creates Markdown/JSON reports.

## Run

GitHub → Actions → **NOVEN Growth Radar** → **Run workflow**.

Download the artifact named `noven-growth-radar-<run number>`. The Markdown report contains ranked discussions and direct links, plus X search shortcuts.

## Current scope

- Public Reddit search JSON endpoint and Hacker News Algolia Search API.
- No API keys, paid services, browser automation, or additional secrets.
- No automated follows, likes, replies, DMs, or public posts.
- Human review is required before participating in a discussion.
- X discovery is provided as direct search shortcuts in this MVP; this workflow does not claim access to X's private or paid search API.

## Scheduling

GitHub Actions schedules are intentionally not used because cron-job.org is the project's external scheduler. After the first manual test, add a dedicated cron-job.org job to dispatch this workflow daily. Do not reuse or modify the existing NOVEN Publisher/Monitor jobs.

## Next iteration

Add Telegram delivery only after a verified private chat ID is available, and consider an AI reply-drafting stage only with a configured, cost-controlled model endpoint. Keep public engagement manual.
