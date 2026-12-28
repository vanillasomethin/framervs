#!/usr/bin/env node
// Generates the CMS-managed pages (blog, projects, updates) from
// public/content.json into public/ at Netlify build time, and adds them to
// the deployed sitemap. The admin panel (/admin) edits content.json; each save
// commits to GitHub, which triggers a deploy that runs this script.
//
// Usage: node scripts/build-cms.mjs

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isShowcaseProject, publishedLists, publishedPosts, publishedProducts, publishedProjects, publishedUpdates, renderAllPages, sitemapPaths, SITE_URL } from "../public/cms/render.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");

const content = JSON.parse(await readFile(join(publicDir, "content.json"), "utf8"));
const cms = content.cms || {};

// Start clean so deleted or unpublished items disappear from the site
for (const dir of ["blog", "projects", "updates", "shop"]) {
  await rm(join(publicDir, dir), { recursive: true, force: true });
}

const pages = renderAllPages(cms);
for (const [path, html] of pages) {
  const file = join(publicDir, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

// Generate a dedicated sitemap for CMS-managed content. The public sitemap.xml
// is a sitemap index, so project/blog/update URLs belong in a child urlset.
const today = new Date().toISOString().slice(0, 10);
// Pages another sitemap already lists (e.g. the case studies, which can now be edited
// in the admin and so also appear as CMS projects) are left out: one URL, one sitemap.
const listedElsewhere = new Set();
for (const name of ["sitemap-pages.xml", "sitemap-projects.xml", "sitemap-locations.xml"]) {
  const xml = await readFile(join(publicDir, name), "utf8").catch(() => "");
  for (const m of xml.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)) listedElsewhere.add(m[1]);
}
const cmsUrls = sitemapPaths(cms).filter((path) => !listedElsewhere.has(path));
// lastmod is the record's own last edit, not the build date: Google ignores lastmod when
// every URL claims to change on every deploy. A listing page takes its newest item's date.
const edited = new Map();
for (const items of Object.values(cms)) {
  if (!Array.isArray(items)) continue;
  for (const it of items) if (it?.slug && /^\d{4}-\d{2}-\d{2}/.test(it.updatedAt || "")) edited.set(it.slug, it.updatedAt.slice(0, 10));
}
// A listing page changes when any item it lists changes, including showcase projects that
// live at /project-showcase/ (listed in sitemap-projects.xml, not here).
const listed = {
  "/projects/": publishedProjects(cms),
  "/blog/": publishedPosts(cms),
  "/updates/": publishedUpdates(cms),
  "/shop/": [...publishedProducts(cms), ...publishedLists(cms)],
};
const lastmodOf = (path) => {
  const own = edited.get(path.split("/").filter(Boolean).pop());
  if (own && !listed[path]) return own;
  const inside = (listed[path] || []).map((it) => edited.get(it.slug)).filter(Boolean).sort();
  return inside.pop() || today;
};
const cmsEntries = cmsUrls
  .map((path) => `<url>\n<loc>${SITE_URL}${path}</loc>\n<lastmod>${lastmodOf(path)}</lastmod>\n<changefreq>weekly</changefreq>\n<priority>0.7</priority>\n</url>`)
  .join("\n");
const cmsSitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${cmsEntries}\n</urlset>\n`;
await writeFile(join(publicDir, "sitemap-cms.xml"), cmsSitemap);

// The hand-kept project sitemap gets each project's real last edit too (build time only;
// the committed file stays a plain URL list).
const projectsSitemapFile = join(publicDir, "sitemap-projects.xml");
const projectsSitemap = await readFile(projectsSitemapFile, "utf8").catch(() => "");
if (projectsSitemap) {
  const dated = projectsSitemap.replace(/<url><loc>([^<]+)<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?<\/url>/g, (whole, loc) => {
    const date = edited.get(new URL(loc).pathname.split("/").filter(Boolean).pop());
    return date ? `<url><loc>${loc}</loc><lastmod>${date}</lastmod></url>` : whole;
  });
  if (dated !== projectsSitemap) await writeFile(projectsSitemapFile, dated);
}

const sitemapFile = join(publicDir, "sitemap.xml");
const sitemap = await readFile(sitemapFile, "utf8");
if (!sitemap.includes("sitemap-cms.xml")) {
  await writeFile(sitemapFile, sitemap.replace("</sitemapindex>", `  <sitemap><loc>${SITE_URL}/sitemap-cms.xml</loc></sitemap>\n</sitemapindex>`));
}

// A project moved from "Simple page" to a Showcase design changes address
// (/projects/<slug>/ -> /project-showcase/<slug>/). Permanent redirects keep old links,
// bookmarks and search results working. Netlify reads _redirects from the publish folder.
const moved = publishedProjects(cms).filter(isShowcaseProject).map((p) => p.slug).filter(Boolean);
// The fixed rules come first. Cloudflare reads only this file; Netlify reads it and
// netlify.toml. (/team and the estimator's deep links are handled by the Cloudflare
// Worker and netlify.toml, since they need more than a redirect.)
const FIXED_REDIRECTS = [
  "# /pricing is a canonical short URL for the estimator pricing page.",
  "/pricing /estimator 301",
  "# Retired off-topic page (copy of Google's canonicalization docs).",
  "/canonical-url / 301",
  "/canonical-url/* / 301",
];
await writeFile(
  join(publicDir, "_redirects"),
  `# Generated by scripts/build-cms.mjs. Exact paths before splats (faster matching on Cloudflare).\n# Showcase projects that used to be simple /projects/ pages.\n${moved.map((slug) => `/projects/${slug}/ /project-showcase/${slug}/ 301`).join("\n")}\n${FIXED_REDIRECTS.join("\n")}\n`,
);

console.log(`CMS: wrote ${pages.length} pages`);
console.log(`CMS: ${moved.length} showcase project redirects`);
