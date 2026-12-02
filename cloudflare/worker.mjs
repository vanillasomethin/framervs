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
import searchConsole from "../netlify/functions/search-console.js";
import shop from "../netlify/functions/shop.js";
import studio from "../netlify/functions/studio.js";
import submitLead from "../netlify/functions/submit-lead.js";

const FUNCTIONS = {
  cms: cms.handler,
  enquiry: enquiry.handler,
  "estimator-review": estimatorReview.handler,
  "google-oauth-callback": googleOauthCallback.handler,
  "google-oauth-start": googleOauthStart.handler,
  onboard: onboard.handler,
  "pagespeed-monitor": pagespeedMonitor.handler,
  "pagespeed-report": pagespeedReport.handler,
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

export default {
  async fetch(request, env) {
    useEnv(env);
    const url = new URL(request.url);
    const path = url.pathname;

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
