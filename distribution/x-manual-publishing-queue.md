# NOVEN — X publishing queue (free workflow)

Status: ready-to-schedule drafts; X-001 was reported published by the account owner, but its public URL has not yet been recorded.
Account: @noven_digital
Timezone: Europe/Istanbul
Cadence: Monday, Wednesday and Friday at 18:30 Istanbul time.

## Free publishing routes

### Option A — native X scheduler (no third-party service)
X's web composer supports scheduling posts for free. While signed in as @noven_digital:
1. Open https://x.com/compose/post.
2. Paste a draft from the queue and check the account, text and link.
3. Select the calendar/schedule icon, set the planned date and 18:30 Europe/Istanbul, then confirm scheduling.
4. Verify the post appears in X's scheduled-posts list.

This requires a one-time manual setup of the queue in X. Once scheduled, X publishes at the selected time without further action.

### Option B — Buffer Free (optional)
Buffer's official Free plan currently lists up to 3 connected channels and 10 scheduled posts per channel, and its supported networks include X. It is an external service, not an X-native feature. Use only the $0 Free plan; do not start a trial or enter a paid plan. Connect @noven_digital through Buffer's official OAuth flow and verify that the account is connected before scheduling.
Official plan details: https://buffer.com/pricing
X integration guide: https://support.buffer.com/articles/using-xtwitter-with-buffer-nA84XnWtuU

Do not use X API credentials from NOVEN's Cloudflare Worker for scheduling. Do not make paid X API calls, use unofficial endpoints, scrape X, or bypass access controls.

## Queue

### X-001 — Why NOVEN exists
A practical technology experiment, in public.

NOVEN tests digital tools, explores AI workflows and documents what is useful — including friction, trade-offs and failures.

No hype. No invented results. Just experiments, evidence and lessons worth sharing.

Follow: https://t.me/noven_ai

Status: Reported published by account owner; public URL not yet recorded.

### X-002 — Start with the work
AI is not a workflow.

Start with the task:
— What needs to change?
— Who makes the decision?
— What information is required?
— What should happen next?

Only then decide whether AI or automation belongs in the process.

Scheduled target: Monday, 14 December 2026, 18:30 (Europe/Istanbul).
Status: Ready to schedule.

### X-003 — Automate safely
A reliable automation needs more than a successful run.

Define its owner, expected result, failure conditions and recovery path. Log important actions. Make retries safe. Prevent duplicate side effects.

The goal is not to hide failure. It is to make failure visible and recoverable.

Scheduled target: Wednesday, 16 December 2026, 18:30 (Europe/Istanbul).
Status: Ready to schedule.

### X-004 — Test the ordinary case and the messy one
A workflow that works only with perfect input is not ready for real use.

Test missing fields, duplicate records, inconsistent dates and unexpected formats. Decide when to normalize, reject or ask a person to review.

Reliability lives at the edges.

Scheduled target: Friday, 18 December 2026, 18:30 (Europe/Istanbul).
Status: Ready to schedule.

### X-005 — Measure what remains
Automation metrics should include the work people still have to do.

Track corrections, exceptions, failed runs and time spent reviewing output — not only the number of tasks processed.

A system that moves 100 items but needs 40 fixes may not be saving much.

Scheduled target: Monday, 21 December 2026, 18:30 (Europe/Istanbul).
Status: Ready to schedule.

### X-006 — Build in public, with evidence
A progress update should separate three things:
1. what exists;
2. what has been tested;
3. what is still planned.

Show evidence where possible. State limitations. Correct mistakes openly.

Trust grows when claims can be checked.

Scheduled target: Wednesday, 23 December 2026, 18:30 (Europe/Istanbul).
Status: Ready to schedule.

## Publication log
| Draft | Status | Public X URL | Published at (Europe/Istanbul) |
|---|---|---|---|
| X-001 | Reported published; URL pending | — | Owner-reported; exact time not recorded |
| X-002 | Ready to schedule | — | Target: 2026-12-14 18:30 |
| X-003 | Ready to schedule | — | Target: 2026-12-16 18:30 |
| X-004 | Ready to schedule | — | Target: 2026-12-18 18:30 |
| X-005 | Ready to schedule | — | Target: 2026-12-21 18:30 |
| X-006 | Ready to schedule | — | Target: 2026-12-23 18:30 |

Rule: never mark a post Scheduled until it is visible in X's scheduled-posts list (or the connected scheduler's queue). Never mark Published until its public X URL has been checked and recorded.
