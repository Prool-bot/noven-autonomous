// Public-source discovery only; this script never performs platform engagement.
import { writeFile, mkdir } from "node:fs/promises";

const queries = [
  "AI workflow automation",
  "AI tools productivity",
  "AI",
  "agent",
  "no-code automation",
  "AI agents practical use",
  "AI tools limitations",
  "indie hackers automation"
];
const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
const candidates = new Map();
const successfulQueries = { "Hacker News stories": 0, "Hacker News Ask HN": 0, "GitHub Issues": 0 };

function isRelevantDiscussion(title, body = "", source = "") {
  const t = title.toLowerCase();
  const b = body.slice(0, 5000).toLowerCase();

  // Remove promotional, meta, and unrelated discussions before scoring.
  if (/\b(mood|humanity|subsuming humanity|political|election|war|monorepo|weather|relationship)\b/.test(t)) return false;
  if (/^\s*\((meta|campaign|promo|announcement)\)/i.test(title)) return false;
  if (source === "GitHub Issues" && /\\b(readme|repository description|topics|documentation|docs:|positioning|metadata|copy)\\b/i.test(title)) return false;
  if (/\b(mcp|automation|workflow)\b/.test(t) && !/\b(ai|llm|agent|agents|chatgpt|claude|gemini|copilot|openai|artificial intelligence)\b/i.test(title)) return false;

  const coreAI = /\b(ai|llm|agent|agents|chatgpt|claude|gemini|copilot|openai|artificial intelligence|machine learning|generative ai)\b/i;
  if (source === "GitHub Issues") {
    // GitHub issue titles must explicitly concern AI/LLMs/agents; generic automation
    // and MCP infrastructure issues create too much noise.
    if (!coreAI.test(title)) return false;
    return coreAI.test(b) && /\b(problem|issue|bug|error|support|feature|workflow|model|prompt|tool|agent|automation|integration)\b/i.test(b);
  }

  if (coreAI.test(title)) return true;
  const usefulContext = /\b(productivity|learning|learn|skills|skill|coding|developer|software|workflow|automation|tool|tools|assistant|model|language model|artificial intelligence)\b/i.test(b);
  const repeatedAI = (b.match(/\b(ai|llm|agent|agents|chatgpt|claude|gemini|copilot|openai)\b/gi) || []).length;
  return usefulContext && repeatedAI >= 2;
}
function score(text, points = 0) {
  const value = text.toLowerCase();
  let result = points;
  for (const [pattern, weight] of [
    [/\bquestion\b|\bhow (do|can|should) i\b|\bhow do you\b|\bwhat tool\b|\banyone using\b|\bwhat works\b/, 4],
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

async function searchHackerNews(query, tag = "story") {
  const url = new URL("https://hn.algolia.com/api/v1/search_by_date");
  url.searchParams.set("query", query);
  url.searchParams.set("tags", tag);
  url.searchParams.set("numericFilters", `created_at_i>${Math.floor(cutoff / 1000)},points>2`);
  url.searchParams.set("hitsPerPage", "15");
  const data = await getJson(url);
  successfulQueries[tag === "ask_hn" ? "Hacker News Ask HN" : "Hacker News stories"]++;
  for (const hit of data.hits || []) {
    if (Number(hit.num_comments || 0) < 2) continue;
    const title = hit.title || "";
    const body = hit.story_text || "";
    if (!isRelevantDiscussion(title, body, "Hacker News")) continue;
    const text = `${title} ${body}`;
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

async function searchGitHub(query) {
  const url = new URL("https://api.github.com/search/issues");
  url.searchParams.set("q", `${query} created:>${new Date(cutoff).toISOString().slice(0, 10)} is:issue is:open`);
  url.searchParams.set("sort", "updated");
  url.searchParams.set("order", "desc");
  url.searchParams.set("per_page", "15");
  const data = await getJson(url, {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28"
  });
  successfulQueries["GitHub Issues"]++;
  for (const issue of data.items || []) {
    if (issue.pull_request) continue;
    const commentCount = Number(issue.comments || 0);
    if (commentCount < 1 || commentCount > 60) continue;
    if (issue.user?.type === "Bot" || /\[bot\]$/i.test(issue.user?.login || "")) continue;
    if (/product hunt|digest|weekly roundup|continued from|coordination|milestone|board:|highest priority|release planning|rollup|trend report|phase:|inbox|status|roadmap|tracking/i.test(issue.title || "")) continue;
    if ((issue.labels || []).some(label => /^(epic|tracking|coordination|rollup)$/i.test(label.name || ""))) continue;
    if (/news-radar|awesome-list|awesome-ai/i.test(issue.repository_url || "")) continue;
    const created = new Date(issue.created_at);
    if (!Number.isFinite(created.getTime()) || created.getTime() < cutoff) continue;
    const title = issue.title || "";
    if (!/\b(ai|llm|agent|automation|workflow|no[ -]?code|productivity|codex|chatgpt|model|transcription|voice|mcp|open source)\b/i.test(title)) continue;
    if (!isRelevantDiscussion(title, issue.body || "", "GitHub Issues")) continue;
    const text = `${title} ${issue.body || ""}`;
    const repo = String(issue.repository_url || "").split("/").slice(-2).join("/");
    const item = {
      source: "GitHub Issues", title,
      url: issue.html_url, discussion: issue.html_url,
      author: issue.user?.login || "unknown",
      comments: Number(issue.comments || 0),
      points: Number(issue.reactions?.total_count || 0),
      created: created.toISOString(), repository: repo,
      score: score(text, Math.min(4, Math.floor(Number(issue.comments || 0) / 5)))
    };
    candidates.set(item.discussion, item);
  }
}

const failures = [];
for (const query of queries) {
  try { await searchHackerNews(query, "story"); }
  catch (error) { failures.push(`Hacker News stories / ${query}: ${error.message}`); }
  try { await searchHackerNews(query, "ask_hn"); }
  catch (error) { failures.push(`Hacker News Ask HN / ${query}: ${error.message}`); }
}
const githubQueries = ["AI workflow automation", "no-code automation", "AI agents productivity"];
for (const query of githubQueries) {
  try { await searchGitHub(query); }
  catch (error) { failures.push(`GitHub Issues / ${query}: ${error.message}`); }
  await new Promise(resolve => setTimeout(resolve, 6500));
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
  "Coverage: public Hacker News and GitHub issue discussions from the last 7 days.",
  `Successful queries: Hacker News stories ${successfulQueries["Hacker News stories"]}/${queries.length}; Ask HN ${successfulQueries["Hacker News Ask HN"]}/${queries.length}; GitHub Issues ${successfulQueries["GitHub Issues"]}/${githubQueries.length}.`,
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
    `- Author: ${item.author} | ${item.repository ? `Repository: ${item.repository} | ` : ""}Comments: ${item.comments} | Score: ${item.score}`,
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
console.log(`Growth Radar complete: ${ranked.length} ranked opportunities; HN stories ${successfulQueries["Hacker News stories"]}/${queries.length}, Ask HN ${successfulQueries["Hacker News Ask HN"]}/${queries.length}, GitHub Issues ${successfulQueries["GitHub Issues"]}/${githubQueries.length} queries succeeded; ${failures.length} source/query errors.`);
if (Object.values(successfulQueries).every(count => count === 0)) {
  console.error("All discovery queries failed. Report retained for diagnostics; marking the workflow as failed.");
  process.exitCode = 1;
}
