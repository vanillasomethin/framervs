// Cloudflare Worker for www.vanillasometh.in.
//
// The website itself is static files in public/, served by Workers static assets
// (wrangler.toml: [assets]). This Worker only runs for the paths listed in
// run_worker_first:
//
//  - /.netlify/functions/<name>: the site's server functions (admin, CRM, enquiries,
//    shop, estimator, Search Console, PageSpeed). They keep the Netlify handler
//    format, so the same files run on both hosts; this adapter turns a Request into
//    a Netlify-style event and the result back into a Response. The URL path stays
//    the same so no front-end code changes.
//  - /team, /team/, /team.html: the team page lives at /team.html (its canonical URL).
//  - /estimator/*: the estimator is a single-page app; its deep links serve its shell.
//  - /media/*: videos and 3D models uploaded in the admin, stored in R2 (too large for
//    the Git repository, where photos live). POST /.netlify/functions/media uploads one.
//
// It also runs the daily PageSpeed check on a Cron Trigger (wrangler.toml [triggers]).
//
// Storage: an R2 bucket bound as STUDIO_BUCKET (see netlify/functions/lib/blobs.js).

import cms from "../netlify/functions/cms.js";
import enquiry from "../netlify/functions/enquiry.js";
import estimatorReview from "../netlify/functions/estimator-review.js";
import googleOauthCallback from "../netlify/functions/google-oauth-callback.js";
import googleOauthStart from "../netlify/functions/google-oauth-start.js";
import onboard from "../netlify/functions/onboard.js";
import pagespeedMonitor from "../netlify/functions/pagespeed-monitor.js";
import pagespeedReport from "../netlify/functions/pagespeed-report.js";
import quote from "../netlify/functions/quote.js";
import searchConsole from "../netlify/functions/search-console.js";
import shop from "../netlify/functions/shop.js";
import studio from "../netlify/functions/studio.js";
import submitLead from "../netlify/functions/submit-lead.js";
import auth from "../netlify/functions/lib/auth.js";

const FUNCTIONS = {
  cms: cms.handler,
  enquiry: enquiry.handler,
  "estimator-review": estimatorReview.handler,
  "google-oauth-callback": googleOauthCallback.handler,
  "google-oauth-start": googleOauthStart.handler,
  onboard: onboard.handler,
  "pagespeed-monitor": pagespeedMonitor.handler,
  "pagespeed-report": pagespeedReport.handler,
  quote: quote.handler,
  "search-console": searchConsole.handler,
  shop: shop.handler,
  studio: studio.handler,
  "submit-lead": submitLead.handler,
};

/** Make the bindings and variables visible to the CommonJS handlers. */
const useEnv = (env) => {
  globalThis.__VS_CF_ENV = env;
  for (const [key, value] of Object.entries(env)) if (typeof value === "string") process.env[key] = value;
};

const toEvent = async (request, url) => {
  const headers = {};
  for (const [key, value] of request.headers) headers[key.toLowerCase()] = value;
  // The functions read the visitor's IP from Netlify's header (rate limits).
  if (headers["cf-connecting-ip"]) headers["x-nf-client-connection-ip"] = headers["cf-connecting-ip"];
  return {
    httpMethod: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? null : await request.text(),
    isBase64Encoded: false,
    path: url.pathname,
    rawUrl: request.url,
    queryStringParameters: Object.fromEntries(url.searchParams),
  };
};

const toResponse = (result) => {
  if (!result) return new Response(null, { status: 204 });
  const status = result.statusCode || 200;
  const headers = new Headers(result.headers || {});
  for (const [key, values] of Object.entries(result.multiValueHeaders || {})) for (const value of values) headers.append(key, value);
  let body = result.body ?? null;
  if (body !== null && result.isBase64Encoded) body = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  if (status === 204 || status === 304) body = null;
  return new Response(body, { status, headers });
};

const runFunction = async (name, request, url) => {
  const handler = FUNCTIONS[name];
  if (!handler) return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: { "Content-Type": "application/json" } });
  try {
    return toResponse(await handler(await toEvent(request, url), {}));
  } catch (error) {
    console.error(`function ${name} failed`, error);
    return new Response(JSON.stringify({ error: "Something went wrong on our side. Please try again." }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
};

const redirect = (url, path) => Response.redirect(new URL(path, url).toString(), 301);

// ---------------------------------------------------------------------------
// Media: videos and 3D models (photos stay in the repository, see cms.js)

const MEDIA_TYPES = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "model/gltf-binary": "glb",
};
const MAX_MEDIA_BYTES = 95 * 1024 * 1024; // Workers accept request bodies up to 100 MB
const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const mediaKey = (name, ext) => {
  const base = String(name || "file").replace(/\.[a-z0-9]+$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "file";
  const random = crypto.getRandomValues(new Uint8Array(6)).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "");
  return `${new Date().getUTCFullYear()}/${random}-${base}.${ext}`;
};

// POST /.netlify/functions/media?name=walkthrough.mp4&type=video/mp4, body = the file. Admin only.
const uploadMedia = async (request, env, url) => {
  if (request.method !== "POST") return jsonResponse(405, { error: "Method not allowed" });
  const headers = {};
  for (const [key, value] of request.headers) headers[key.toLowerCase()] = value;
  if (!auth.isAuthorized({ headers })) return jsonResponse(401, { error: "Your session has expired. Please log in again." });
  const name = url.searchParams.get("name") || "";
  let type = url.searchParams.get("type") || "";
  if (!type && /\.glb$/i.test(name)) type = "model/gltf-binary";
  const ext = MEDIA_TYPES[type];
  if (!ext) return jsonResponse(400, { error: "Upload MP4 or WebM videos, or 3D models as .glb files." });
  const size = Number(request.headers.get("content-length") || 0);
  if (!size) return jsonResponse(411, { error: "The file is empty." });
  if (size > MAX_MEDIA_BYTES) return jsonResponse(413, { error: "The file is larger than 95 MB. Please compress it first (for videos, 1080p H.264 at about 5 Mbps keeps a minute under 40 MB)." });
  const key = mediaKey(name, ext);
  await env.STUDIO_BUCKET.put(`media/${key}`, request.body, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
  return jsonResponse(200, { url: `/media/${key}`, type, size });
};

// GET /media/<key>: served from R2 with range requests, so videos can seek and stream.
// The Range header is parsed here (bytes=a-b, bytes=a-, bytes=-n), so the reply's
// Content-Range is always exact.
const parseRange = (header, size) => {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start;
  let end;
  if (m[1] === "") {
    const suffix = Math.min(Number(m[2]), size);
    start = size - suffix;
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  return start <= end && start < size ? { start, end } : "unsatisfiable";
};

const serveMedia = async (request, env, url) => {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  const key = decodeURIComponent(url.pathname.slice("/media/".length));
  if (!/^[\w./-]{1,200}$/.test(key) || key.includes("..")) return new Response("Not found", { status: 404 });
  const head = await env.STUDIO_BUCKET.head(`media/${key}`);
  if (!head) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  head.writeHttpMetadata(headers);
  headers.set("etag", head.httpEtag);
  headers.set("accept-ranges", "bytes");
  if (request.headers.get("if-none-match") === head.httpEtag) return new Response(null, { status: 304, headers });
  const range = request.headers.has("range") ? parseRange(request.headers.get("range"), head.size) : null;
  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${head.size}`);
    return new Response(null, { status: 416, headers });
  }
  if (range) {
    const length = range.end - range.start + 1;
    headers.set("content-range", `bytes ${range.start}-${range.end}/${head.size}`);
    headers.set("content-length", String(length));
    if (request.method === "HEAD") return new Response(null, { status: 206, headers });
    const part = await env.STUDIO_BUCKET.get(`media/${key}`, { range: { offset: range.start, length } });
    return new Response(part.body, { status: 206, headers });
  }
  headers.set("content-length", String(head.size));
  if (request.method === "HEAD") return new Response(null, { status: 200, headers });
  const object = await env.STUDIO_BUCKET.get(`media/${key}`);
  return new Response(object.body, { status: 200, headers });
};

export default {
  async fetch(request, env) {
    useEnv(env);
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/.netlify/functions/media") return uploadMedia(request, env, url);
    if (path.startsWith("/media/")) return serveMedia(request, env, url);

    const fn = path.match(/^\/\.netlify\/functions\/([a-z0-9-]+)\/?$/);
    if (fn) return runFunction(fn[1], request, url);

    // /team.html is the team page's URL (canonical, in the sitemap); the short forms land there.
    if (path === "/team" || path === "/team/") return redirect(url, `/team.html${url.search}`);
    if (path === "/team.html") return env.ASSETS.fetch(new Request(new URL(`/team${url.search}`, url), request));

    // Estimator single-page app: real files are served as they are; deep links like
    // /estimator/architect-fee get the app shell so they work on refresh.
    if (path.startsWith("/estimator/")) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404 || /\.[a-z0-9]+$/i.test(path)) return asset;
      return env.ASSETS.fetch(new Request(new URL("/estimator/", url), request));
    }

    return env.ASSETS.fetch(request);
  },

  // Daily PageSpeed check (wrangler.toml [triggers] crons).
  async scheduled(controller, env, ctx) {
    useEnv(env);
    ctx.waitUntil(
      pagespeedMonitor.handler({ scheduled: true, httpMethod: "POST", headers: {}, body: null, queryStringParameters: {} }, {}).then((result) => {
        if (result && result.statusCode >= 400) console.error("PageSpeed monitor", result.statusCode, result.body);
      }),
    );
  },
};
