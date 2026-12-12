const apiKey = process.env.CRON_JOB_ORG_API_KEY;
if (!apiKey) throw new Error("Missing CRON_JOB_ORG_API_KEY secret.");

const base = "https://api.cron-job.org";
const headers = {
  Authorization: `Bearer ${apiKey}`,
  "Content-Type": "application/json"
};

async function api(path) {
  const response = await fetch(`${base}${path}`, { headers });
  if (!response.ok) throw new Error(`cron-job.org API request failed (HTTP ${response.status}).`);
  return response.json();
}

const { jobs = [], someFailed = false } = await api("/jobs");
if (someFailed) throw new Error("cron-job.org returned an incomplete job list.");

const targets = jobs.filter(job =>
  /noven/i.test(job.title || "") ||
  (job.url || "").includes("Prool-bot/noven-autonomous")
);

console.log(`Account jobs visible: ${jobs.length}`);
console.log(`NOVEN-related jobs found: ${targets.length}`);

const expectedUrl = "https://api.github.com/repos/Prool-bot/noven-autonomous/actions/workflows/publish.yml/dispatches";
const expectedModes = new Set(["publish", "monitor"]);
const foundModes = new Set();

for (const job of targets) {
  const detailResult = await api(`/jobs/${job.jobId}`);
  const detail = detailResult.jobDetails || {};
  const extended = detail.extendedData || {};
  const bodyText = extended.body || "";
  let mode = "unknown";
  try {
    const body = JSON.parse(bodyText);
    mode = body?.inputs?.mode || "unspecified";
  } catch {}

  if ((detail.url || job.url) === expectedUrl && expectedModes.has(mode)) {
    foundModes.add(mode);
  }

  const safeHeaders = Object.keys(extended.headers || {}).map(name =>
    name.toLowerCase() === "authorization" ? `${name}: [REDACTED]` : name
  );

  console.log("---");
  console.log(`Job: ${detail.title || job.title || "(untitled)"}`);
  console.log(`ID: ${job.jobId}`);
  console.log(`Enabled: ${detail.enabled === true}`);
  console.log(`URL: ${detail.url || job.url || "(missing)"}`);
  console.log(`Method: ${detail.requestMethod ?? job.requestMethod ?? "unknown"}`);
  console.log(`Mode: ${mode}`);
  console.log(`Schedule: ${JSON.stringify(detail.schedule || job.schedule || {})}`);
  console.log(`Custom header names: ${safeHeaders.join(", ") || "(none)"}`);
}

for (const mode of expectedModes) {
  console.log(`NOVEN_${mode.toUpperCase()}_JOB=${foundModes.has(mode) ? "FOUND" : "NOT_FOUND"}`);
}
console.log("Read-only audit complete. No cron jobs were created, changed, enabled, or deleted.");
