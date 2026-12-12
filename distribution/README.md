# NOVEN External Distribution

**Purpose:** build discovery outside Telegram and convert interested readers into recurring NOVEN readers.

## Funnel

1. **Discovery:** search, social conversations, useful replies, and references from other publications.
2. **Trust:** a useful article, transparent sourcing, reproducible instructions, and clear disclosure of what has or has not been tested.
3. **Return:** a consistent editorial cadence and a clear Telegram invitation.
4. **Learning:** measure meaningful engagement, not vanity impressions alone.

## Channel sequence

### Phase 1 — foundation
- Publish the NOVEN static site through the connected Cloudflare Worker and verify its canonical URL, metadata, sitemap, robots directives, mobile usability, RSS feed, and Telegram links.
- Create official X and LinkedIn profiles only after an account owner completes sign-in and any platform verification.
- Use one consistent brand name, description, avatar, and destination URL.
- Do not create fake accounts, buy followers, automate unsolicited DMs, mass-follow, or post repetitive links.

### Phase 2 — organic distribution
- X: short original observations, compact explainers, and threads that point to a deeper resource only when useful.
- LinkedIn: practical, professional posts about responsible AI adoption, workflows, and digital operations for small teams.
- Reddit: participate in relevant discussions first; follow each community's self-promotion rules. Never use generic promotional comments.
- Telegram: publish the full concise editorial item and use website links when they add depth.

### Phase 3 — search and compounding assets
- Publish durable guides and experiment write-ups on the website.
- Give each article a descriptive title, summary, author/project attribution, publication date, sources, and relevant internal links.
- Maintain an XML sitemap and submit it to search engines only after the public site is live.
- Consider video only after repeatable article formats and production capacity exist.

## Editorial repurposing

One researched source package can become:
- Website: the canonical, complete guide or experiment.
- Telegram: concise summary and one clear takeaway.
- X: one insight or a short thread; no copy-paste flood.
- LinkedIn: practical implications for teams and organisations.
- Reddit: a context-specific answer that stands on its own, with a link only when genuinely helpful.

Every derivative must preserve caveats, source attribution, and the distinction between verified facts, interpretation, and NOVEN's own testing.

## Metrics

Track weekly:
- website sessions and top landing pages;
- Telegram subscribers and net change;
- clicks from website to Telegram;
- social profile visits and meaningful interactions;
- article-to-subscriber conversion where measurable;
- source quality, corrections, and duplicate rate.

Do not treat impressions, likes, or raw follower count as proof of audience trust.

## Operating constraints

- Initial budget: $0. Use free tiers and native platform features.
- No paid ads, domains, API plans, or subscriptions without explicit approval.
- Do not publish on behalf of an account until the account owner has connected or authorized it.
- Never expose credentials in source files, issues, posts, or logs.
- Do not invent readership, test results, partnerships, credentials, or testimonials.


## Current website

Production URL: https://noven-digital.oleh-protasoff.workers.dev/

The site is hosted as static assets on Cloudflare Workers. Canonical URL, Open Graph metadata, sitemap, RSS and robots directives use this hostname. The prior Netlify deployment is retained as a fallback and must not be removed without a separate decision.

## Search engine submission

The site exposes `/robots.txt` and `/sitemap.xml`. Search Console and Bing Webmaster Tools ownership verification/submission require an authenticated account action by the project owner; do not invent verification tokens or claim submission until it is completed.
