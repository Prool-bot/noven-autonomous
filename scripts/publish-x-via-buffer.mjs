import { readFile } from "node:fs/promises";

const API = "https://api.buffer.com";
const apiKey = process.env.BUFFER_API_KEY;
const handle = "noven_digital";
const requestedChannelId = process.env.BUFFER_X_CHANNEL_ID;
if (!apiKey) throw new Error("Missing BUFFER_API_KEY repository secret.");

async function gql(query) {
  const response = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(20000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.errors?.length) {
    throw new Error("Buffer API request failed: " + (payload.errors?.[0]?.message || response.status));
  }
  return payload.data;
}

const organizationsData = await gql("query GetOrganizations { account { organizations { id name } } }");
const organizations = organizationsData?.account?.organizations || [];
if (!organizations.length) throw new Error("No Buffer organization is available.");

const candidates = [];
for (const org of organizations) {
  const data = await gql("query GetChannels { channels(input: { organizationId: " + JSON.stringify(org.id) + " }) { id name service descriptor } }");
  for (const channel of data?.channels || []) {
    const service = String(channel.service || "").toLowerCase();
    const identity = (String(channel.name || "") + " " + String(channel.descriptor || "")).toLowerCase();
    if (service === "twitter" || service === "x") {
      candidates.push({ ...channel, organizationId: org.id, organizationName: org.name, identity });
    }
  }
}

let channel = requestedChannelId
  ? candidates.find(item => item.id === requestedChannelId)
  : candidates.find(item => item.identity.includes(handle));
if (!channel && candidates.length === 1) channel = candidates[0];
if (!channel) {
  console.log(JSON.stringify({
    message: "Could not uniquely identify @noven_digital. Available X channels:",
    available_x_channels: candidates.map(item => ({
      organization: item.organizationName,
      channel_name: item.name,
      service: item.service,
      channel_id: item.id
    }))
  }, null, 2));
  process.exit(1);
}

const queue = JSON.parse(await readFile("distribution/x-buffer-queue.json", "utf8"));
for (const item of queue.posts) {
  const text = String(item.text || "").trim();
  const length = [...text].length;
  if (!item.id || !text) throw new Error("Invalid queue item: missing id or text.");
  if (length > 280) throw new Error("Queue validation failed for " + item.id + ": " + length + " characters (X limit: 280). No posts were scheduled.");
}
const postsData = await gql("query GetExistingPosts { posts(first: 100, input: { organizationId: " +
  JSON.stringify(channel.organizationId) +
  ", sort: [{ field: dueAt, direction: desc }, { field: createdAt, direction: desc }], filter: { status: [scheduled, sent], channelIds: [" +
  JSON.stringify(channel.id) + "] } }) { edges { node { id text dueAt status channelId } } } }");
const existing = postsData?.posts?.edges?.map(edge => edge.node) || [];
const existingTexts = new Set(existing.map(post => String(post.text || "").trim()));
let scheduledCount = existing.filter(post => post.status === "scheduled").length;
const now = Date.now();
const summary = { channel: channel.name || channel.descriptor || handle, scheduled: [], already_present: [], skipped: [] };

for (const item of queue.posts) {
  const text = String(item.text || "").trim();
  const due = new Date(item.dueAt);
  if (!item.id || !text || Number.isNaN(due.getTime())) {
    summary.skipped.push({ id: item.id || "unknown", reason: "invalid queue item" });
    continue;
  }
  if (due.getTime() <= now + 120000) {
    summary.skipped.push({ id: item.id, reason: "scheduled time is not at least two minutes in the future" });
    continue;
  }
  if (existingTexts.has(text)) {
    summary.already_present.push(item.id);
    continue;
  }
  if (scheduledCount >= 10) {
    summary.skipped.push({ id: item.id, reason: "Buffer Free queue limit reached (10 scheduled posts per channel)" });
    continue;
  }
  const mutation = "mutation CreateScheduledPost { createPost(input: { text: " + JSON.stringify(text) +
    ", channelId: " + JSON.stringify(channel.id) +
    ", schedulingType: automatic, mode: customScheduled, dueAt: " + JSON.stringify(due.toISOString()) +
    " }) { ... on PostActionSuccess { post { id text dueAt status } } ... on MutationError { message } } }";
  const result = await gql(mutation);
  const outcome = result?.createPost;
  if (outcome?.post?.id) {
    summary.scheduled.push({ id: item.id, buffer_post_id: outcome.post.id, dueAt: outcome.post.dueAt });
    existingTexts.add(text);
    scheduledCount++;
  } else {
    throw new Error("Buffer rejected " + item.id + ": " + (outcome?.message || "unknown mutation error"));
  }
}
console.log(JSON.stringify(summary, null, 2));
