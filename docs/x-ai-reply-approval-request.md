# X AI-powered automated replies — approval request

**Account:** @noven_digital  
**Display name:** NOVEN — The Digital Experiment  
**Project website:** https://noven-digital.oleh-protasoff.workers.dev  
**Operator:** Human-managed account owner; the account will clearly disclose that NOVEN uses AI-assisted automation.

## Request

NOVEN requests X's prior written and explicit approval to operate a narrowly scoped AI-powered reply bot through the official X API.

The intended use is to answer people who explicitly opt in by replying to a designated NOVEN post with a question or request for an AI-generated response. The bot will not search for arbitrary keywords and reply to unrelated posts, and it will not initiate unsolicited conversations.

## Proposed interaction flow

1. NOVEN publishes a clearly labelled invitation post explaining that replies to that specific post request one AI-generated response.
2. A user replies directly to that invitation with a question or request.
3. NOVEN checks that the original post and user interaction still exist, verifies that the interaction is within the approved campaign, and checks the user's opt-out state.
4. NOVEN generates one context-aware response relevant to that request and posts at most one reply to that user interaction.
5. The response identifies NOVEN as an AI-assisted automated account and offers a clear opt-out instruction.
6. A user who replies with the word STOP (or another documented opt-out phrase) is added to a suppression list and receives no further automated replies.

## Safeguards and limitations

- Official X API only; no browser scripting, scraping, or unofficial automation.
- Explicit user opt-in required for every interaction; following NOVEN is not treated as consent.
- Maximum one automated reply per user interaction.
- No keyword-search-based unsolicited replies, cold mentions, automated DMs, automated likes, or automated follows.
- Clear opt-out mechanism, enforced immediately and persistently.
- Check that the source post still exists before replying.
- Filter sensitive content and requests that should not receive an automated response.
- Apply conservative rate limits, duplicate detection, and a human-managed kill switch.
- Keep operational logs for audit and incident response without exposing private user data.
- Clearly disclose the automated/AI nature of the account and its human operator in the profile and campaign post.
- Replies will be relevant, non-promotional, non-duplicative, and limited to the user's request.

## Requested confirmation

Please confirm in writing whether X authorizes @noven_digital to deploy this AI-powered automated reply workflow under the scope and safeguards described above, and identify any additional requirements, restrictions, or account-level settings that must be completed before activation.

**Important:** This document is an application draft, not evidence of approval. Automated AI replies must remain disabled until X provides explicit written approval and the approved workflow is verified against all applicable X rules.
