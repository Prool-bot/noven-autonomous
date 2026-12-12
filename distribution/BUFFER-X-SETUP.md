# Connect NOVEN X publishing through Buffer Free

This workflow uses Buffer's official API, not the X API. Buffer documents API access on its Free plan, with one API key and up to 1,000 requests per connected channel every 30 days. The Free plan lists 10 scheduled posts per channel. No paid Buffer plan or X API balance is required for this workflow.

## One-time account setup

1. Create or sign in to a Buffer account using the official site: https://buffer.com.
2. Stay on the $0 Free plan. Do not start a paid trial or select a paid plan.
3. Connect the X account @noven_digital through Buffer's official connection flow.
4. In Buffer account settings, open API and create a personal API key.
5. In GitHub, open repository Prool-bot/noven-autonomous → Settings → Secrets and variables → Actions → New repository secret.
6. Add a secret named BUFFER_API_KEY and paste the Buffer API key there. Never put the key in a commit, issue, chat message, or public file.
7. Open Actions → NOVEN — Free X publishing via Buffer → Run workflow.

The workflow will identify the connected X channel, check existing scheduled/sent posts to avoid duplicates, and schedule the future queue items at their UTC timestamps (18:30 Europe/Istanbul). It runs daily to pick up newly added queue items. Buffer handles the actual X publishing at the scheduled times.

If more than one X channel is connected and the workflow cannot identify @noven_digital, it will print the available channel IDs in the failed run log. The script does not print or expose the API key.

## Safety and limits

- This workflow only schedules posts that are in distribution/x-buffer-queue.json.
- It does not publish immediately.
- It does not call X's API directly.
- It avoids duplicate scheduling by checking existing scheduled and sent Buffer posts.
- It stops when the Free plan's 10 scheduled-post queue limit is reached.
- A failed Buffer request is reported as a failed workflow run; it is not marked as published.
- Do not add duplicate content or backdate queue entries.
