# NOVEN static website

This is a static website served by a Cloudflare Worker using Workers Static Assets. It has no build step, server functions, analytics, cookies, trackers, or paid dependencies.

## Current production deployment
- Public URL: https://noven-digital.oleh-protasoff.workers.dev/
- Git repository: Prool-bot/noven-autonomous
- Production branch: main
- Wrangler configuration: repository-root `wrangler.jsonc`
- Static assets directory: `./site`
- Build command: leave empty in Cloudflare's Git integration; the deployment runs `npx wrangler deploy`
- Build output directory: not separately configured; Wrangler reads the assets directory from `wrangler.jsonc`
- No environment variables required for the static site

## Deployment and verification
The Cloudflare Worker was initially deployed from the Cloudflare dashboard with the GitHub repository connected. Subsequent commits to the production branch should trigger the connected build/deploy pipeline. Verify the latest deployment in Cloudflare Workers & Pages → noven-digital → Deployments.

After deployment, verify the home page, robots.txt, sitemap.xml, feed.xml, Telegram links, mobile navigation, keyboard navigation and 404 page. Canonical, Open Graph, sitemap, RSS and robots URLs must all use the current production hostname.

## Architecture
- `wrangler.jsonc` remains in the repository root and points to `./site`.
- Do not put Wrangler configuration files inside `site/`; that directory is public static assets.
- Keep this project static unless a real requirement justifies adding a backend or paid service.
- Do not disable the former Netlify deployment until Cloudflare's deployment and all required URLs have been confirmed stable.
