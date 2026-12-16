# NOVEN Growth Radar — MVP

The Growth Radar discovers public discussions on Reddit and Hacker News from the previous seven days, scores them for editorial relevance, deduplicates URLs, and creates Markdown/JSON reports.

## Run

GitHub → Actions → **NOVEN Growth Radar** → **Run workflow**.

Download the artifact named `noven-growth-radar-<run number>`. The Markdown report contains ranked discussions and direct links, plus X search shortcuts.

## Schedule

After this workflow is merged into the default branch, GitHub Actions runs it daily at 09:15 UTC (12:15 Türkiye time). Manual dispatch remains available. This is a separate discovery workflow and does not modify or duplicate the existing Publisher/Monitor jobs.

## Current scope

- Public Reddit search JSON endpoint and Hacker News Algolia Search API.
- No API keys, paid services, browser automation, or additional secrets.
- No automated follows, likes, replies, DMs, or public posts.
- Human review is required before participating in a discussion.
- X discovery is provided as direct search shortcuts in this MVP; this workflow does not claim access to X's private or paid search API.

## Community participation policy

The report is a research and drafting aid. Do not automatically comment on Reddit or send unsolicited replies on X. X requires prior written and explicit approval for AI-powered automated reply bots; unsolicited replies based on keyword searches are not permitted. Use human-reviewed, genuinely relevant participation unless the platform has explicitly authorized a compliant opt-in automation.

## Human-operated X engagement

Buffer Community supports X/Twitter comments and mentions in its dashboard, where a person reviews and sends each reply. This is suitable for responding to people who engage with NOVEN's own posts; it is not an automated reply bot and does not turn keyword-search discoveries into permitted automated replies. Buffer's public API does not expose reading or replying to comments, so the existing Buffer API publisher must remain limited to publishing/scheduling posts. For relevant conversations found through X search, prepare a context-specific draft and open the original thread in X for a human to review and send.

Buffer's Community interface is available on its plans, including the free offering according to Buffer's current help documentation. Confirm the current account's channel connection and feature availability in the Buffer dashboard before relying on it.

## Next iteration

Add private Telegram delivery only after a verified destination chat ID and an approved delivery path are available. Improve source resilience, history/deduplication, and quality scoring before enabling additional automation.
