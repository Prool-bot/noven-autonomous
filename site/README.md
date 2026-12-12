# NOVEN static website

This is a complete static site with no build step, server functions, analytics, cookies, trackers, or paid dependencies. It is intended for Cloudflare Pages.

## Cloudflare Pages settings
- Git repository: Prool-bot/noven-autonomous
- Production branch: main
- Root directory: site
- Build command: leave empty (or use exit 0 if required)
- Build output directory: /
- No environment variables required
- No Functions or Workers required

Verify the home page, robots.txt, sitemap.xml, feed.xml, Telegram links, mobile navigation, keyboard navigation and 404 page after deployment.

The canonical URLs currently use https://noven-digital.pages.dev/. If a custom domain is connected later, update canonical URLs, Open Graph URL, sitemap, RSS and robots directives.
