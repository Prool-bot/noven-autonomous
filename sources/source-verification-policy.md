# NOVEN Source Verification Policy

## Source hierarchy

1. Original research papers, standards, official advisories, product documentation, release notes, and statements from the organisation responsible for the information.
2. Reputable independent reporting for context, corroboration, and external scrutiny.
3. Community discussion as a discovery signal only, not as sole evidence for factual claims.

## Minimum checks before publication

- Open the original publication page, not only an RSS snippet or aggregator entry.
- Record the canonical URL, publisher, author where available, publication date, and update date.
- Check whether the item is a new announcement, an update, a correction, or a recycled older story.
- Verify material claims against the primary source. For consequential claims, seek independent corroboration.
- Check whether a claim is a vendor assertion, a research result, an independent evaluation, or an editorial interpretation.
- For research papers, distinguish preprints from peer-reviewed work and state relevant limitations.
- For cybersecurity, prioritise official advisories and vendor incident reports; avoid reproducing operational details that could enable abuse.
- For product capabilities, check current documentation, availability, region, pricing tier, and release status.
- If a source cannot be opened or its date cannot be established, do not publish it as current news.

## Corrections and uncertainty

Use calibrated language. Attribute disputed or self-reported claims. Keep uncertainty visible. Correct errors promptly and preserve a short correction note where a material correction affects reader understanding.

## Duplicate control

Deduplicate by canonical URL first, then by normalized title and semantic similarity. A materially updated source may justify a follow-up only when the update changes the reader's understanding. Avoid republishing the same announcement through multiple aggregators.

## Editorial independence

Vendor sources are valuable for primary announcements but are not independent assessments. Identify sponsored, affiliate, or commercially motivated content. Never disguise advertising as editorial coverage.

## Candidate feeds

The JSON registry in this directory is a candidate list, not a guarantee that every endpoint is currently available or healthy. Runtime checks must validate HTTP status, content type, parseability, last publication date, and canonical article links before an item enters the editorial queue.
