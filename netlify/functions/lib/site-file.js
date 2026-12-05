// Read one of the site's own published files (content.json, a quote's settings).
//
// On Cloudflare the Worker reads its static assets through the ASSETS binding. A Worker
// that fetches its own hostname is not routed back through itself: the request goes to
// the zone's origin, which for this site is a placeholder address, so it fails.
// On Netlify and locally it fetches the file over HTTP from the same host.

const siteFile = async (event, path) => {
  const host = String((event.headers && (event.headers["x-forwarded-host"] || event.headers.host)) || "www.vanillasometh.in").split(",")[0].trim();
  const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const url = `${proto}://${host}${path}`;
  const assets = globalThis.__VS_CF_ENV && globalThis.__VS_CF_ENV.ASSETS;
  return assets ? assets.fetch(new Request(url)) : fetch(url, { headers: { "Cache-Control": "no-cache" } });
};

module.exports = { siteFile };
