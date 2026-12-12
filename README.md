# NOVEN — The Digital Experiment

An experimental digital media project published to Telegram at [@noven_ai](https://t.me/noven_ai).

## Automation architecture

**cron-job.org is the external scheduler. GitHub Actions is only the execution environment.** No GitHub Actions `schedule` trigger is used.

The workflow `.github/workflows/publish.yml` accepts a `workflow_dispatch` input named `mode`:

- `monitor` — audits the Telegram bot/channel connection, administrator permissions, public channel publication freshness, editorial queue integrity, and scheduler architecture.
- `publish` — publishes one post from `content/posts.json`, or a supplied custom message. The Publisher checks the recent public channel archive and skips an identical post, preventing duplicate delivery after retries or overlapping manual/scheduled runs.

The monitor is implemented in `scripts/monitor.mjs`. It fails the workflow when a check fails, so the failure is visible in GitHub Actions. It does not silently alter public content. A live health check also runs after updates to `main`, validating Telegram connectivity and the external cron-job.org configuration. The same health check runs the Publisher in dry-run mode: it inspects the recent public archive and verifies the selected post without sending a message.

## cron-job.org configuration

Both external jobs call the GitHub Actions workflow-dispatch endpoint:

`POST https://api.github.com/repos/Prool-bot/noven-autonomous/actions/workflows/publish.yml/dispatches`

Headers:

- `Accept: application/vnd.github+json`
- `Authorization: Bearer <GitHub token with Actions: write permission>`
- `X-GitHub-Api-Version: 2022-11-28`
- `Content-Type: application/json`

Request bodies:

Monitor:
```json
{"ref":"main","inputs":{"mode":"monitor"}}
```

Publish:
```json
{"ref":"main","inputs":{"mode":"publish"}}
```

Configured cron-job.org schedules use the `Europe/Istanbul` timezone:

- Monitor: 00:00, 06:00, 12:00 and 18:00 every day.
- Publish: 18:00 every day.

A successful dispatch request returns HTTP 204. This confirms that GitHub accepted the workflow request, not that the workflow itself passed. The workflow run must also be checked for its final conclusion.

## Required GitHub Actions secrets

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHANNEL_ID` (currently `@noven_ai`)
- `CRON_JOB_ORG_API_KEY` (cron-job.org API key; used by the Monitor to verify both external jobs)

The GitHub token used by cron-job.org must be stored in cron-job.org's secure request-header configuration, not committed to this repository.

## Current monitoring coverage and limitations

The monitor checks:

- editorial queue is valid, contains unique posts, and respects Telegram's message-size limit;
- GitHub Actions has no internal `schedule` trigger;
- Telegram bot identity and administrator/posting permissions;
- channel API availability and subscriber count;
- timestamp of the latest publicly visible channel post (36-hour freshness threshold);
- cron-job.org Publisher and Monitor jobs: existence, enabled state, workflow dispatch modes, HTTP method, authorization-header presence, timezone and exact schedule.

The monitor also runs a non-blocking RSS/Atom feed audit from `sources/feed-candidates.json`. It checks HTTPS endpoints, XML feed structure, parseable entries, publication dates, and article links. Feed outages are reported as warnings and never publish content or stop Telegram health checks. The registry is a candidate list, not an editorial queue; every item still requires primary-source verification before publication.\n\nThe monitor currently reports critical integration problems by failing the workflow and writing diagnostics to its run log. It does not yet send private alerts or autonomously rewrite editorial content. Automated repair is limited to safe, deterministic fixes; editorial decisions and changes that could publish inaccurate content require review.

## Editorial principles

Accuracy over volume; transparency about experiments and limitations; no fake engagement, spam, fabricated metrics or unsupported claims. The current editorial queue is curated evergreen content, not AI-generated news.

## Provisioning cron-job.org jobs

The manual workflow **Actions → NOVEN cron-job.org provisioning → Run workflow** creates or updates two enabled jobs through the cron-job.org REST API. It locates the existing account job titled `NGO Grants Bot` and reuses only its GitHub request headers in memory; the Authorization value is never printed or written to the repository. The cron-job.org API key is supplied through the `CRON_JOB_ORG_API_KEY` Actions secret.

The workflow is idempotent and targets only these two jobs:

- `NOVEN — Publisher`: daily at 18:00, `Europe/Istanbul`, dispatch input `mode=publish`.
- `NOVEN — Monitor`: at 00:00, 06:00, 12:00 and 18:00, `Europe/Istanbul`, dispatch input `mode=monitor`.

It verifies both configurations after creation/update. It does not modify any NGO Grants job or other unrelated cron job. The GitHub token copied from the existing job must have Actions write permission on this repository; if it does not, the next scheduled executions will fail and cron-job.org will report the HTTP error.

## cron-job.org API audit

A read-only account audit is available through **Actions → NOVEN cron-job.org audit → Run workflow**. It requires the repository Actions secret `CRON_JOB_ORG_API_KEY`. The key is used only to call the cron-job.org REST API and is never printed.

The audit lists NOVEN-related jobs, checks whether the expected `publish` and `monitor` dispatch modes are configured, and redacts Authorization header values. It does not create, update, enable, disable, or delete cron jobs. Review its run log before enabling any automated account-management workflow.

Official API documentation: https://docs.cron-job.org/rest-api.html
