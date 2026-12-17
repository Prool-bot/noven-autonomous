const apiKey = process.env.CRON_JOB_ORG_API_KEY;
if (!apiKey) throw new Error("Missing CRON_JOB_ORG_API_KEY secret.");

const API = "https://api.cron-job.org";
const GITHUB_WORKFLOW_URL =
  "https://api.github.com/repos/Prool-bot/noven-autonomous/actions/workflows/publish.yml/dispatches";
const GITHUB_GROWTH_RADAR_URL =
  "https://api.github.com/repos/Prool-bot/noven-autonomous/actions/workflows/growth-radar.yml/dispatches";

const apiHeaders = {
  Authorization: `Bearer ${apiKey}`,
  "Content-Type": "application/json"
};

async function cronApi(path, method = "GET", payload) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: apiHeaders,
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`cron-job.org API ${method} ${path} failed (HTTP ${response.status}): ${body.slice(0, 500)}`);
  }
  return body ? JSON.parse(body) : {};
}

const { jobs = [], someFailed = false } = await cronApi("/jobs");
if (someFailed) throw new Error("cron-job.org returned an incomplete job list.");

const sourceCandidates = jobs.filter(job =>
  (job.title || "").trim().toLowerCase() === "ngo grants bot"
);
if (sourceCandidates.length !== 1) {
  throw new Error(`Expected exactly one source job named "NGO Grants Bot"; found ${sourceCandidates.length}. No changes made.`);
}

const sourceResponse = await cronApi(`/jobs/${sourceCandidates[0].jobId}`);
const source = sourceResponse.jobDetails;
const sourceHeaders = source?.extendedData?.headers || {};
const authorizationEntry = Object.entries(sourceHeaders).find(([key, value]) =>
  key.toLowerCase() === "authorization" && typeof value === "string" && value.trim()
);
if (!authorizationEntry) {
  throw new Error('The "NGO Grants Bot" job has no Authorization header. No changes made.');
}

// Reuse only the GitHub API headers needed for workflow_dispatch.
// Credential values are kept in memory and are never printed or committed.
const githubHeaders = {};
for (const [key, value] of Object.entries(sourceHeaders)) {
  const lower = key.toLowerCase();
  if (["authorization", "accept", "x-github-api-version", "content-type"].includes(lower)) {
    githubHeaders[key] = value;
  }
}
if (!Object.keys(githubHeaders).some(key => key.toLowerCase() === "content-type")) {
  githubHeaders["Content-Type"] = "application/json";
}
if (!Object.keys(githubHeaders).some(key => key.toLowerCase() === "accept")) {
  githubHeaders.Accept = "application/vnd.github+json";
}
if (!Object.keys(githubHeaders).some(key => key.toLowerCase() === "x-github-api-version")) {
  githubHeaders["X-GitHub-Api-Version"] = "2022-11-28";
}

const common = {
  url: GITHUB_WORKFLOW_URL,
  enabled: true,
  saveResponses: true,
  requestMethod: 1,
  requestTimeout: 60,
  redirectSuccess: false,
  folderId: 0,
  extendedData: { headers: githubHeaders },
  notification: {
    onFailure: true,
    onFailureCount: 1,
    onSuccess: true,
    onDisable: true,
    onSslCertExpiry: false,
    mode: 1,
    selectedChannels: []
  }
};

const desired = [
  {
    title: "NOVEN — Publisher",
    mode: "publish",
    body: JSON.stringify({ ref: "main", inputs: { mode: "publish" } }),
    schedule: {
      timezone: "Europe/Istanbul",
      expiresAt: 0,
      hours: [18],
      mdays: [-1],
      minutes: [0],
      months: [-1],
      wdays: [-1]
    }
  },
  {
    title: "NOVEN — Monitor",
    mode: "monitor",
    body: JSON.stringify({ ref: "main", inputs: { mode: "monitor" } }),
    schedule: {
      timezone: "Europe/Istanbul",
      expiresAt: 0,
      hours: [0, 6, 12, 18],
      mdays: [-1],
      minutes: [0],
      months: [-1],
      wdays: [-1]
    }
  },
  {
    title: "NOVEN — Growth Radar",
    mode: "growth-radar",
    url: GITHUB_GROWTH_RADAR_URL,
    body: JSON.stringify({ ref: "main" }),
    schedule: {
      timezone: "Europe/Istanbul",
      expiresAt: 0,
      hours: [9],
      mdays: [-1],
      minutes: [0],
      months: [-1],
      wdays: [-1]
    }
  }
];

for (const item of desired) {
  const expectedUrl = item.url || GITHUB_WORKFLOW_URL;
  const candidates = jobs.filter(job =>
    job.title === item.title || (job.url || "") === expectedUrl
  );
  const matches = [];
  for (const candidate of candidates) {
    const candidateDetails = (await cronApi(`/jobs/${candidate.jobId}`)).jobDetails;
    let candidateMode = "";
    try {
      candidateMode = JSON.parse(candidateDetails?.extendedData?.body || "").inputs?.mode || "";
    } catch {}
    if (candidate.title === item.title || candidateMode === item.mode) {
      matches.push(candidate);
    }
  }
  if (matches.length > 1) {
    throw new Error(`Multiple possible existing jobs match "${item.title}". No changes made.`);
  }

  const job = {
    ...common,
    url: expectedUrl,
    title: item.title,
    schedule: item.schedule,
    extendedData: { headers: githubHeaders, body: item.body }
  };

  if (matches.length === 1) {
    await cronApi(`/jobs/${matches[0].jobId}`, "PATCH", { job });
    console.log(`UPDATED: ${item.title} (jobId=${matches[0].jobId})`);
  } else {
    const created = await cronApi("/jobs", "PUT", { job });
    console.log(`CREATED: ${item.title} (jobId=${created.jobId})`);
  }
}

const verification = await cronApi("/jobs");
if (verification.someFailed) throw new Error("Final verification returned an incomplete job list.");

for (const item of desired) {
  const candidates = verification.jobs.filter(job => job.title === item.title);
  if (candidates.length !== 1) {
    throw new Error(`Final verification failed for "${item.title}": expected one job, found ${candidates.length}.`);
  }
  const detailsResponse = await cronApi(`/jobs/${candidates[0].jobId}`);
  const details = detailsResponse.jobDetails;
  if (!details.enabled || details.url !== (item.url || GITHUB_WORKFLOW_URL) || details.requestMethod !== 1) {
    throw new Error(`Final verification failed for "${item.title}": job is disabled or misconfigured.`);
  }
  if ((details.extendedData?.body || "") !== item.body) {
    throw new Error(`Final verification failed for "${item.title}": dispatch body mismatch.`);
  }
  const schedule = details.schedule || {};
  const expectedSchedule = item.schedule;
  for (const key of ["timezone", "hours", "mdays", "minutes", "months", "wdays"]) {
    if (JSON.stringify(schedule[key]) !== JSON.stringify(expectedSchedule[key])) {
      throw new Error(`Final verification failed for "${item.title}": schedule field "${key}" mismatch.`);
    }
  }
  if (!details.extendedData?.headers || !Object.keys(details.extendedData.headers).some(k => k.toLowerCase() === "authorization")) {
    throw new Error(`Final verification failed for "${item.title}": GitHub authorization header is missing.`);
  }
  console.log(`VERIFIED: ${item.title}; enabled; POST; Europe/Istanbul schedule; workflow mode configured.`);
}

console.log("NOVEN_CRON_PROVISION=SUCCESS");
console.log("Credential values were not logged. Existing non-NOVEN cron jobs were not modified.");
