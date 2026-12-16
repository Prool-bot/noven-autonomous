// Public-source discovery only; this script never performs platform engagement.
import { writeFile, mkdir } from "node:fs/promises";

const queries = [
  "AI workflow automation",
  "AI tools productivity",
  "no-code automation",
  "AI agents practical use",
  "AI tools limitations",
  "indie hackers automation"
];
const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
const candidates = new Map();
const successfulQueries = { "Hacker News": 0, Reddit: 0 };

function score(text, points = 0) {
  const value = text.toLowerCase();
  let result = points;
  for (const [pattern, weight] of [
    [/\bquestion\b|\bhow do you\b|\bwhat tool\b|\banyone using\b|\bwhat works\b/, 4],
    [/\bworkflow\b|\bautomation\b|\bno.code\b|\bai agent\b/, 3],
    [/\bproductivity\b|\btime saving\b|\bopen source\b|\bindie hacker\b/, 2],
    [/\blaunch\b|\bpromo\b|\bwaitlist\b|\bdiscount\b|\btoken\b/, -4]
  ]) if (pattern.test(value)) result += weight;
  return result;
}

async function getJson(url, headers = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": "NOVEN-GrowthRadar/1.1 (public research; no automated engagement)", ...headers },
        signal: AbortSignal.timeout(12000)
      });
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        const retryAfter = Number(response.headers.get("retry-after") || 1);
        await new Promise(resolve => setTimeout(resolve, Math.min(3000, Math.max(500, retryAfter * 1000))));
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < 2 && !/HTTP 4(?!29)/.test(error.message)) await new Promise(resolve => setTimeout(resolve, 750));
      else throw error;
    }
  }
  throw lastError || new Error("Request failed without a response.");
}

async function searchHackerNews(query) {
  const url = new URL("https://hn.algolia.com/api/v1/search_by_date");
  url.searchParams.set("query", query);
  url.searchParams.set("tags", "story");
  url.searchParams.set("numericFilters", `created_at_i>${Math.floor(cutoff / 1000)},points>2`);
  url.searchParams.set("hitsPerPage", "15");
  const data = await getJson(url);
  successfulQueries["Hacker News"]++;
  for (const hit of data.hits || []) {
    const title = hit.title || "";
    const text = `${title} ${hit.story_text || ""}`;
    const link = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
    const item = {
      source: "Hacker News", title, url: link,
      discussion: `https://news.ycombinator.com/item?id=${hit.objectID}`,
      author: hit.author || "unknown", comments: Number(hit.num_comments || 0),
      points: Number(hit.points || 0), created: hit.created_at,
      score: score(text, Math.min(4, Math.floor(Number(hit.num_comments || 0) / 5)))
    };
    candidates.set(item.discussion, item);
  }
}

async function searchReddit(query) {
  const url = new URL("https://www.reddit.com/search.json");
  url.searchParams.set("q", query);
  url.searchParams.set("sort", "new");
  url.searchParams.set("t", "week");
  url.searchParams.set("limit", "15");
  const data = await getJson(url, { accept: "application/json" });
  successfulQueries.Reddit++;
  for (const child of data.data?.children || []) {
    const post = child.data || {};
    const created = Number(post.created_utc || 0) * 1000;
    if (created < cutoff || post.over_18 || post.stickied) continue;
    const title = post.title || "";
    const text = `${title} ${post.selftext || ""}`;
    const item = {
      source: "Reddit", title,
      url: `https://www.reddit.com${post.permalink}`,
      discussion: `https://www.reddit.com${post.permalink}`,
      author: post.author || "unknown", comments: Number(post.num_comments || 0),
      points: Number(post.score || 0), created: new Date(created).toISOString(),
      subreddit: post.subreddit || "",
      score: score(text, Math.min(4, Math.floor(Number(post.num_comments || 0) / 5)))
    };
    candidates.set(item.discussion, item);
  }
}

const failures = [];
for (const query of queries) {
  for (const [source, fn] of [["HN", searchHackerNews], ["Reddit", searchReddit]]) {
    try { await fn(query); }
    catch (error) { failures.push(`${source} / ${query}: ${error.message}`); }
  }
}

const ranked = [...candidates.values()]
  .filter(item => item.score >= 3)
  .sort((a, b) => b.score - a.score || b.comments - a.comments || b.points - a.points)
  .slice(0, 20);

const date = new Date().toISOString();
const lines = [
  "# NOVEN Growth Radar",
  "",
  `Generated: ${date}`,
  "Coverage: public Reddit and Hacker News discussions from the last 7 days.",
  `Successful queries: Hacker News ${successfulQueries["Hacker News"]}/${queries.length}; Reddit ${successfulQueries.Reddit}/${queries.length}.`,
  "This report discovers opportunities only. It does not follow, like, reply, message, or post automatically.",
  "",
  "## Recommended discussions",
  ""
];
if (!ranked.length) lines.push("No qualifying discussions were found in this run.", "");
for (const [index, item] of ranked.entries()) {
  lines.push(
    `### ${index + 1}. [${item.title.replace(/\[/g, "(").replace(/\]/g, ")")}](${item.discussion})`,
    `- Source: ${item.source}${item.subreddit ? ` / r/${item.subreddit}` : ""}`,
    `- Author: u/${item.author} | Comments: ${item.comments} | Score: ${item.score}`,
    `- Posted: ${item.created}`,
    "- Suggested approach: add a specific practical observation or ask one useful follow-up; do not paste a generic promotion.",
    ""
  );
}
lines.push("## X discovery shortcuts", "");
for (const query of ["AI workflow automation", "no-code AI tools", "AI agents practical use", "AI productivity tools"]) {
  lines.push(`- [Search X: ${query}](https://x.com/search?q=${encodeURIComponent(query)}&src=typed_query&f=live)`);
}
lines.push("", "## Source/API issues", "", ...(failures.length ? failures.map(x => `- ${x}`) : ["- None."]));
lines.push("", "## Editorial guardrails", "", "- Prioritize genuine questions, active conversations, and practical problems.", "- Avoid promotional threads, engagement bait, political content, and low-context posts.", "- Review each thread's rules before participating.", "- Human approval is required before any public interaction.", "");

await mkdir("growth-radar", { recursive: true });
await writeFile("growth-radar/report.md", lines.join("\n"), "utf8");
await writeFile("growth-radar/report.json", JSON.stringify({ generated_at: date, coverage_days: 7, count: ranked.length, successful_queries: successfulQueries, candidates: ranked, failures }, null, 2), "utf8");
console.log(`Growth Radar complete: ${ranked.length} ranked opportunities; HN ${successfulQueries["Hacker News"]}/${queries.length} and Reddit ${successfulQueries.Reddit}/${queries.length} queries succeeded; ${failures.length} source/query errors.`);
if (Object.values(successfulQueries).every(count => count === 0)) {
  console.error("All discovery queries failed. Report retained for diagnostics; marking the workflow as failed.");
  process.exitCode = 1;
}
