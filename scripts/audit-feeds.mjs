import { readFile } from "node:fs/promises";

const registryUrl = new URL("../sources/feed-candidates.json", import.meta.url);
const registry = JSON.parse(await readFile(registryUrl, "utf8"));
if (!Array.isArray(registry.feeds) || registry.feeds.length === 0) {
  throw new Error("Feed candidate registry is empty or invalid.");
}

function decodeXml(value = "") {
  return value
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .trim();
}

function tagValue(block, names) {
  for (const name of names) {
    const match = block.match(new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`, "i"));
    if (match) return decodeXml(match[1]);
  }
  return "";
}

function itemLink(block) {
  const atom = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
  if (atom) return decodeXml(atom[1]);
  const rss = tagValue(block, ["link"]);
  if (rss) return rss;
  const guid = tagValue(block, ["guid", "id"]);
  return /^https?:\/\//i.test(guid) ? guid : "";
}

function parseEntries(xml) {
  const matches = [...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1\s*>/gi)];
  return matches.map(match => {
    const block = match[0];
    const title = tagValue(block, ["title"]);
    const dateText = tagValue(block, ["pubDate", "published", "updated", "date"]);
    const date = dateText ? new Date(dateText) : null;
    return {
      title,
      link: itemLink(block),
      date: date && !Number.isNaN(date.getTime()) ? date : null
    };
  }).filter(item => item.title);
}

async function inspect(feed) {
  const response = await fetch(feed.url, {
    headers: {
      "accept": "application/atom+xml, application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
      "user-agent": "NOVEN-Feed-Audit/1.0"
    },
    signal: AbortSignal.timeout(10000),
    redirect: "follow"
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.text();
  if (body.length > 3_000_000) throw new Error("Feed exceeds 3 MB safety limit");
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(body)) throw new Error("Response does not look like an RSS/Atom XML feed");
  const entries = parseEntries(body);
  if (entries.length === 0) throw new Error("No RSS items or Atom entries could be parsed");
  const dated = entries.filter(item => item.date).sort((a, b) => b.date - a.date);
  if (dated.length === 0) throw new Error("Feed entries have no parseable publication dates");
  const newest = dated[0];
  const ageDays = (Date.now() - newest.date.getTime()) / 86400000;
  if (ageDays < -1) throw new Error("Newest feed entry has a publication date more than one day in the future");
  if (ageDays > 45) {
    console.log(`WARN: ${feed.name} — feed parsed (${entries.length} entries), but newest item is ${ageDays.toFixed(0)} days old.`);
    return "warning";
  }
  if (!newest.link || !/^https?:\/\//i.test(newest.link)) {
    console.log(`WARN: ${feed.name} — feed parsed, but newest entry has no absolute article link.`);
    return "warning";
  }
  console.log(`PASS: ${feed.name} — ${entries.length} entries parsed; newest: ${newest.date.toISOString().slice(0, 10)}.`);
  return "healthy";
}

let healthy = 0;
let warnings = 0;
for (const feed of registry.feeds) {
  try {
    const result = await inspect(feed);
    if (result === "healthy") healthy++;
    else warnings++;
  } catch (error) {
    warnings++;
    console.log(`WARN: ${feed.name} — ${error.message}. Candidate retained; no content was published.`);
  }
}
console.log(`NOVEN_FEED_AUDIT_RESULT=${warnings === 0 ? "HEALTHY" : "CHECKED_WITH_WARNINGS"}`);
console.log(`Feeds checked: ${registry.feeds.length}; healthy: ${healthy}; warnings: ${warnings}.`);
