# NOVEN Growth Radar — MVP

The Growth Radar discovers public discussions on Hacker News and GitHub Issues from the previous seven days, scores them for editorial relevance, deduplicates URLs, and creates Markdown/JSON reports.

## Run

GitHub → Actions → **NOVEN Growth Radar** → **Run workflow**.

Download the artifact named `noven-growth-radar-<run number>`. The Markdown report contains ranked discussions and direct links, plus X search shortcuts.

## Scheduling

The workflow intentionally has no GitHub Actions `schedule` trigger. NOVEN uses cron-job.org as its external scheduler; this keeps scheduling consistent with the existing Publisher and Monitor architecture and avoids duplicate or competing schedulers. The provisioning script now defines a daily **NOVEN — Growth Radar** job at 09:00 Europe/Istanbul, alongside the existing Publisher and Monitor jobs. To create/update and verify the external jobs, run **GitHub → Actions → NOVEN cron-job.org provisioning → Run workflow**. Daily Growth Radar automation remains inactive until that provisioning workflow succeeds and the job is verified in cron-job.org. Until then, run discovery manually using **Run workflow**.

## Current scope

- Hacker News Algolia Search API and unauthenticated GitHub Issues Search API (open issues only; requires a topic-relevant title and excludes obvious digest/promo/coordination posts, bot accounts, and oversized threads). Reddit's public search endpoint returned HTTP 403 from GitHub Actions during the first live run, so it was removed rather than treated as a working source.
- No API keys, paid services, browser automation, or additional secrets are required by the discovery script.
- No automated follows, likes, replies, DMs, or public posts.
- Human review is required before participating in a discussion.
- X discovery is provided as direct search shortcuts in this MVP; this workflow does not claim access to X's private or paid search API.

## Community participation policy

The report is a research and drafting aid. Do not automatically comment on Reddit or send unsolicited replies on X. X requires prior written and explicit approval for AI-powered automated reply bots; unsolicited replies based on keyword searches are not permitted. Use human-reviewed, genuinely relevant participation unless the platform has explicitly authorized a compliant opt-in automation.

## Human-operated X engagement

Buffer Community supports X/Twitter comments and mentions in its dashboard, where a person reviews and sends each reply. This is suitable for responding to people who engage with NOVEN's own posts; it is not an automated reply bot and does not turn keyword-search discoveries into permitted automated replies. Buffer's public API does not expose reading or replying to comments, so the existing Buffer API publisher must remain limited to publishing/scheduling posts. For relevant conversations found through X search, prepare a context-specific draft and open the original thread in X for a human to review and send.

Buffer Free includes a Community inbox. For X specifically, Free accounts receive new comments from the point the channel is connected; the 30-day comment backfill is a paid-plan feature. Mentions for a connected X brand can be reviewed in Buffer Community on web and supported mobile app versions. Replies are sent by a person in the Community interface; Buffer's API does not expose comment reading or reply actions. Buffer's AI reply suggestions are not supported for X because of X API limitations, so NOVEN's drafted response must be pasted into the reply field and sent manually. The Free plan's five AI suggestions per week apply to supported networks, not X. See [Buffer pricing](https://buffer.com/pricing), [X/Twitter in Buffer](https://support.buffer.com/en-us/articles/using-xtwitter-with-buffer-nA84XnWtuU), and [Buffer API limitations](https://support.buffer.com/en-us/articles/what-is-buffers-api-GtIYIQilz5).

## Next iteration

Add private Telegram delivery only after a verified destination chat ID and an approved delivery path are available. Improve source resilience, history/deduplication, and quality scoring before enabling additional automation. The first live run found six Hacker News query responses and one ranked candidate; Reddit was blocked with HTTP 403 on all six queries. The next run replaces Reddit with GitHub Issues search and checks the source's unauthenticated search quota; GitHub search requests are deliberately spaced to stay below the unauthenticated search limit. The first GitHub-backed report produced 14 candidates; a second relevance pass now requires the topic to appear in the issue title and drops low-activity Hacker News posts.
