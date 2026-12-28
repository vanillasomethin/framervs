// Authenticated Search Console reporting proxy. Google credentials stay server-side.
const crypto = require("crypto");
const secret = () => process.env.SESSION_SECRET || crypto.createHash("sha256").update(`${process.env.ADMIN_PASSWORD}::${process.env.GITHUB_TOKEN}`).digest("hex");
const sign = (value) => crypto.createHmac("sha256", secret()).update(value).digest("base64url");
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const authorized = (event) => {
  const header = event.headers.authorization || event.headers.Authorization || "";
  const [payload, signature] = header.replace(/^Bearer\s+/i, "").split(".");
  if (!payload || !signature || !safeEqual(signature, sign(payload))) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now(); } catch { return false; }
};
const json = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) });
async function accessToken() {
  const required = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Add ${missing.join(", ")} to Netlify environment variables, then redeploy.`);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, refresh_token: process.env.GOOGLE_REFRESH_TOKEN, grant_type: "refresh_token" }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error_description || data.error || "Google token refresh failed.");
  return data.access_token;
}
// Dashboard dates are logged in US/Pacific. An update starts on the entry that says it was
// released ("Released the ... update on December 2, 2026" or the time of that entry); one that is
// only preannounced has no start yet.
const pacific = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const parseIncidents = (list) => (Array.isArray(list) ? list : [])
  .filter((i) => i.service_name === "Ranking")
  .map((i) => {
    const name = String(i.external_desc || "").trim();
    const type = /issue/i.test(name) ? "bug" : /discover/i.test(name) ? "discover" : /spam/i.test(name) ? "spam" : /review/i.test(name) ? "reviews" : /helpful/i.test(name) ? "helpful" : /core/i.test(name) ? "core" : "other";
    const updates = (i.updates || []).slice().sort((a, b) => String(a.when).localeCompare(String(b.when)));
    const released = updates.find((u) => /^Released\b/i.test(u.text || ""));
    const onDate = released && /\bon ([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(released.text);
    let start = null;
    if (onDate) start = new Date(`${onDate[1]} 12:00 UTC`).toISOString().slice(0, 10);
    else if (released) start = pacific(released.when);
    else if (type === "bug" || !updates.some((u) => /^Preannounced\b/i.test(u.text || ""))) start = pacific(i.begin);
    return { id: String(i.uri || i.id || "").replace(/^incidents\//, ""), name, type, start, end: i.end ? pacific(i.end) : null, announced: start ? undefined : pacific(i.begin) };
  })
  .filter((u) => u.id && u.name);
exports.parseIncidents = parseIncidents;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  if (!authorized(event)) return json(401, { error: "Your admin session has expired. Log in again." });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Invalid request." }); }
  // Weekly SEO monitor report (GitHub Actions -> `seo-reports` branch). Needs GITHUB_TOKEN only.
  if (body.action === "report" || body.action === "run-monitor") {
    if (!process.env.GITHUB_TOKEN) return json(503, { error: "Add GITHUB_TOKEN to Netlify environment variables to read SEO monitor reports." });
    const repo = process.env.GITHUB_REPO || "vanillasomethin/framervs";
    const gh = (p, init = {}) => fetch(`https://api.github.com/repos/${repo}${p}`, { ...init, headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "User-Agent": "vs-admin", ...(init.headers || {}) } });
    try {
      if (body.action === "run-monitor") {
        const r = await gh("/actions/workflows/seo-monitor.yml/dispatches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: process.env.GITHUB_BRANCH || "main" }) });
        if (r.status === 204) return json(200, { ok: true });
        if (r.status === 403 || r.status === 404) return json(403, { error: "The GitHub token cannot start workflows. Give it 'Actions: Read and write' permission, or run 'SEO monitor (weekly)' from the repository's Actions tab." });
        return json(502, { error: `GitHub returned ${r.status} when starting the monitor.` });
      }
      const file = async (name) => {
        const r = await gh(`/contents/${name}?ref=seo-reports`, { headers: { Accept: "application/vnd.github.raw+json" } });
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`GitHub returned ${r.status} reading ${name}.`);
        return r.json();
      };
      const [latest, history] = await Promise.all([file("latest.json"), file("history.json")]);
      if (!latest) return json(404, { error: "No SEO monitor report yet. It runs every Monday, or start it with 'Run monitor now'." });
      return json(200, { latest, history: history || [] });
    } catch (error) {
      console.error("SEO report error:", error.message);
      return json(502, { error: error.message });
    }
  }
  // Google's Search Status Dashboard (ranking updates and ranking bugs, newest year), for the
  // update check. Public data; no Google credentials needed.
  if (body.action === "updates") {
    try {
      const r = await fetch("https://status.search.google.com/incidents.json", { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`Google's dashboard returned ${r.status}.`);
      return json(200, { updates: parseIncidents(await r.json()) });
    } catch (error) {
      return json(502, { error: error.message });
    }
  }
  try {
    const token = await accessToken();
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    if (body.action === "sites") {
      const response = await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not list Search Console properties.");
      return json(200, { sites: (data.siteEntry || []).map((site) => ({ siteUrl: site.siteUrl, permissionLevel: site.permissionLevel })) });
    }
    if (body.action === "query") {
      const siteUrl = String(body.siteUrl || "");
      const startDate = String(body.startDate || "");
      const endDate = String(body.endDate || "");
      const allowedDimensions = ["date", "query", "page", "country", "device"];
      const dimensions = Array.isArray(body.dimensions) ? body.dimensions.filter((d) => allowedDimensions.includes(d)).slice(0, 2) : ["date"];
      if (!siteUrl || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !dimensions.length) return json(400, { error: "Choose a Search Console property and valid date range." });
      const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
      const response = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ startDate, endDate, dimensions, rowLimit: dimensions.length > 1 ? 2500 : dimensions[0] === "date" ? 1000 : 250, dataState: "final" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Search Analytics query failed.");
      return json(200, { rows: data.rows || [], responseAggregationType: data.responseAggregationType || null });
    }
    return json(400, { error: "Unknown action." });
  } catch (error) {
    console.error("Search Console error:", error.message);
    return json(502, { error: error.message });
  }
};
