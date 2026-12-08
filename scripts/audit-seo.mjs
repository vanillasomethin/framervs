#!/usr/bin/env node
/**
 * Static SEO sanity checks for Vanilla & Somethin'.
 * Run after the Netlify CMS build: node scripts/audit-seo.mjs
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd(), "public");
const errors = [];
const warnings = [];
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const required = [
  "index.html", "team.html", "seo/index.html", "commercial-design/index.html", "landscape-design/index.html", "project-management/index.html", "renovation-and-short-stay-design/index.html", "permits-and-licensing-support/index.html", "nri-home-design/index.html",
  "locations/mangalore/index.html", "locations/kasaragod/index.html",
  "locations/coastal-karnataka/index.html", "locations/kerala/index.html",
  "interior-design-cost-karnataka/index.html", "2bhk-interior-design-cost/index.html",
  "3bhk-interior-design-cost/index.html", "modular-kitchen-cost-karnataka/index.html",
  "wardrobe-cost-karnataka/index.html", "30x40-house-construction-cost/index.html",
  "40x60-house-construction-cost/index.html",
  "sitemap.xml", "sitemap-pages.xml", "sitemap-locations.xml", "sitemap-projects.xml", "sitemap-cms.xml"
];

for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) errors.push(`Missing required file: public/${file}`);
}

const costGuideSlugs = [
  "interior-design-cost-karnataka", "2bhk-interior-design-cost", "3bhk-interior-design-cost",
  "modular-kitchen-cost-karnataka", "wardrobe-cost-karnataka",
  "30x40-house-construction-cost", "40x60-house-construction-cost"
];
for (const slug of costGuideSlugs) {
  const file = slug + "/index.html";
  if (!fs.existsSync(path.join(root, file))) continue;
  const html = read(file);
  if (!html.includes('class="infographic"')) errors.push(`${file}: missing branded infographic content`);
  if (!html.includes('href="/estimator/"')) errors.push(`${file}: missing estimator CTA`);
  if (!html.includes('"@type":"Article"')) errors.push(`${file}: Article schema missing`);
  if (!html.includes('"@type":"BreadcrumbList"')) errors.push(`${file}: BreadcrumbList schema missing`);
  if (!html.includes('G-88SHPS1HB3')) errors.push(`${file}: Google Analytics tag missing`);
  if (!html.includes('class="brand"')) errors.push(`${file}: studio branded header missing`);
  if (!html.includes('The Seasons Bold') || !html.includes('Halimun Regular')) errors.push(`${file}: homepage wordmark fonts missing`);
  if (!html.includes('/icons/favicon-light.png') || !html.includes('/icons/apple-touch-icon.jpg')) errors.push(`${file}: site favicon assets missing`);
  if (!html.includes('/icons/og-image.jpg')) errors.push(`${file}: branded social preview image missing`);
}

const constructionGuide = read("house-construction-cost-karnataka/index.html");
for (const slug of ["30x40-house-construction-cost", "40x60-house-construction-cost", "interior-design-cost-karnataka", "2bhk-interior-design-cost", "3bhk-interior-design-cost", "modular-kitchen-cost-karnataka", "wardrobe-cost-karnataka"]) {
  if (!constructionGuide.includes(`href="/${slug}/"`)) errors.push(`house-construction-cost-karnataka/index.html: related cost guide link missing for ${slug}`);
}
const costGuideBuilder = fs.readFileSync(path.resolve(process.cwd(), "scripts/seo/build-cost-guides.mjs"), "utf8");
if (!costGuideBuilder.includes('href="/house-construction-cost-karnataka/"')) errors.push("Cost guide series: construction cost guide cross-link missing");

const sitemapFiles = ["sitemap.xml", "sitemap-pages.xml", "sitemap-locations.xml", "sitemap-projects.xml", "sitemap-cms.xml"];
for (const file of sitemapFiles) {
  if (!fs.existsSync(path.join(root, file))) continue;
  const xml = read(file);
  if (!xml.startsWith('<?xml version="1.0"')) errors.push(`${file}: missing XML declaration`);
  if (!xml.includes("www.vanillasometh.in")) errors.push(`${file}: expected canonical host missing`);
  if (/canonical-url|https:\/\/vanillasometh\.in\//i.test(xml)) errors.push(`${file}: stale or non-canonical URL found`);
  if (file === "sitemap.xml" ? !xml.includes("<sitemapindex") : !xml.includes("<urlset")) {
    errors.push(`${file}: unexpected sitemap root element`);
  }
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  if (new Set(urls).size !== urls.length) errors.push(`${file}: duplicate loc entries`);
  for (const url of urls) {
    try { new URL(url); } catch { errors.push(`${file}: invalid URL ${url}`); }
    try { if (new URL(url).hostname !== "www.vanillasometh.in") errors.push(`${file}: non-primary hostname in sitemap URL ${url}`); } catch { /* invalid URL already reported above */ }
  }
}

const homepageServices = fs.readFileSync(path.resolve(process.cwd(), "site/src/components/sites/vanillasomethin/sections/Services.tsx"), "utf8");
const homepageServiceData = fs.readFileSync(path.resolve(process.cwd(), "site/src/components/sites/vanillasomethin/data.ts"), "utf8");
for (const href of [
  "/seo/", "/landscape-design/", "/commercial-design/",
  "/renovation-and-short-stay-design/", "/nri-home-design/",
  "/permits-and-licensing-support/", "/project-management/",
  "/house-construction-cost-karnataka/", "/interior-design-cost-karnataka/",
  "/estimator/", "/locations/mangalore/", "/locations/kasaragod/",
  "/locations/coastal-karnataka/", "/locations/kerala/"
]) {
  if (!homepageServices.includes(href) && !homepageServiceData.includes('href: "' + href + '"')) {
    errors.push("Homepage service directory missing contextual link to " + href);
  }
}
if (/href=\{item\.href\}\s+target="_blank"/.test(homepageServices)) {
  errors.push("Homepage internal service links should stay in the same tab");
}

const siteLayout = fs.readFileSync(path.resolve(process.cwd(), "site/src/app/layout.tsx"), "utf8");
const siteFooter = fs.readFileSync(path.resolve(process.cwd(), "site/src/components/sites/vanillasomethin/SiteFooter.tsx"), "utf8");
if (!siteLayout.includes("https://news.google.com/swg/js/v1/publisher.js")) errors.push("Google Preferred Sources publisher script missing from site layout");
if (!siteFooter.includes("google-add-preferred-source-btn")) errors.push("Google Preferred Sources button missing from site footer");
if (!siteFooter.includes("https://www.google.com/preferences/source?q=vanillasometh.in")) errors.push("Google Preferred Sources fallback link missing from site footer");

// The budget guides point to the plot-size worked examples (they were linked only from the construction cost guide and each other).
for (const guidePage of ["home-budget-allocation/index.html", "compare-construction-quotations/index.html"]) {
  const guideHtml = read(guidePage);
  for (const plotGuide of ["/30x40-house-construction-cost/", "/40x60-house-construction-cost/"]) {
    if (!guideHtml.includes(`href="${plotGuide}"`)) errors.push(`${guidePage}: should link to ${plotGuide}`);
  }
}
// A published, indexable project must not show placeholder wording in the snippet Google displays.
const publishedCmsProjects = (JSON.parse(read("content.json")).cms?.projects || []);
for (const project of publishedCmsProjects.filter((p) => p.status === "published" && !p.noindex)) {
  for (const field of ["seoDescription", "summary"]) {
    if (/to be confirmed|scope to confirm|\btbd\b|to be added/i.test(project[field] || "")) errors.push(`CMS project ${project.slug}: ${field} contains placeholder wording ("${project[field]}")`);
  }
}

const projectPageSource = fs.readFileSync(path.resolve(process.cwd(), "site/src/app/project-showcase/[slug]/page.tsx"), "utf8");
const projectDataSource = fs.readFileSync(path.resolve(process.cwd(), "site/src/lib/projects.ts"), "utf8");
if (!projectDataSource.includes("noindex: p.noindex === true")) errors.push("CMS showcase projects must preserve the admin noindex flag");
if (!projectDataSource.includes('fromCms: { seoDescription: p.seoDescription || p.summary || "", noindex: p.noindex === true }')) errors.push("CMS edits to designed showcase projects must preserve the admin noindex flag");
if (!projectPageSource.includes("const robots = project.fromCms?.noindex ? { index: false, follow: true } : undefined;")) errors.push("CMS showcase metadata must emit noindex for projects marked noindex");
if (!projectPageSource.includes("return robots ? { ...metadata, robots } : metadata;")) errors.push("A designed project with its own SEO file must still honour a CMS noindex");
if (!projectDataSource.includes("addedSlugs.has(p.slug)")) errors.push("Only CMS-added showcase projects may get generated other-project links; a CMS edit must keep a designed project's own");
const buildSiteSource = fs.readFileSync(path.resolve(process.cwd(), "scripts/build-site.mjs"), "utf8");
if (!buildSiteSource.includes("hasRobots(html) ? [] :") || !buildSiteSource.includes("hasRobots(html) ? stripRobots(restAll)")) errors.push("build-site.mjs must not add an indexable robots tag beside a page's own noindex tag");

const projectDetailSource = fs.readFileSync(path.resolve(process.cwd(), "site/src/components/sites/vanillasomethin/projects/ProjectDetail.tsx"), "utf8");
if (!projectDetailSource.includes('project.category.startsWith("Commercial")')) errors.push("Commercial project pages missing conditional service CTA");
if (!projectDetailSource.includes('href="/commercial-design/"')) errors.push("Commercial project pages missing link to commercial design landing page");
if (!projectDetailSource.includes('href="/contact/"')) errors.push("Commercial project pages missing project enquiry link");

const commercialPage = read("commercial-design/index.html");
for (const [label, href] of [
  ["Flute-Case", "/project-showcase/flutecase/"],
  ["Fair-Fly", "/project-showcase/fair-fly/"],
  ["Coco Meltdown", "/project-showcase/coco-meltdown/"]
]) {
  if (!commercialPage.includes(`href="${href}"`)) errors.push(`commercial-design/index.html: missing case-study link to ${label}`);
}

const htmlFiles = required.filter((p) => p.endsWith(".html"));
const canonicalMap = new Map();
for (const file of htmlFiles) {
  const html = read(file);
  if (html.includes("—")) errors.push(`${file}: em dash found in published page copy`);
  const title = html.match(/<title>(.*?)<\/title>/is)?.[1]?.trim();
  const description = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)?.[1]?.trim();
  const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
  if (!title) errors.push(`${file}: missing title`);
  if (!description) errors.push(`${file}: missing meta description`);
  if (!canonical) errors.push(`${file}: missing canonical`);
  const ogUrl = html.match(/property="og:url" content="([^"]+)"/i)?.[1];
  if (ogUrl && canonical && ogUrl !== canonical) errors.push(`${file}: og:url does not match canonical`);
  if (canonical) {
    if (!canonical.startsWith("https://www.vanillasometh.in/")) errors.push(`${file}: incorrect canonical ${canonical}`);
    if (canonicalMap.has(canonical)) errors.push(`${file}: canonical duplicates ${canonicalMap.get(canonical)}`);
    else canonicalMap.set(canonical, file);
  }
  const schemas = [...html.matchAll(/<script\s+type=["']application\/ld\+json["']\s*>([\s\S]*?)<\/script>/gi)];
  for (const [index, match] of schemas.entries()) {
    try { JSON.parse(match[1]); } catch (error) {
      errors.push(`${file}: JSON-LD #${index + 1} invalid: ${error.message}`);
    }
  }
  if (file === "index.html") {
    const organizationSchema = schemas.map((match) => {
      try { return JSON.parse(match[1]); } catch { return null; }
    }).find((schema) => schema?.["@type"] === "Organization");
    if (!organizationSchema) errors.push("index.html: Organization JSON-LD missing");
    else if (organizationSchema.url !== "https://www.vanillasometh.in/") errors.push("index.html: Organization schema URL must use the primary www domain");
  }
  if (!/<h1\b/i.test(html)) warnings.push(`${file}: no H1 in server-rendered HTML`);
}

const cmsContent = JSON.parse(read("content.json"));
const cmsProjects = cmsContent.cms?.projects || [];
for (const title of ["King Abdullah Park", "Aestra Clinic", "Mezze Cafe"]) {
  if (!cmsProjects.some((project) => project.title === title)) errors.push(`CMS project draft missing: ${title}`);
}
const adminSource = read("admin/admin.js");
if (!adminSource.includes("uploadPDF") || !adminSource.includes("data-gallery-kind")) errors.push("Project editor is missing PDF upload or media categorisation controls");
const projectRenderer = read("cms/render.mjs");
for (const kind of ["Project photography", "3D visualisations", "Plans", "Technical drawings", "Project documents"]) {
  if (!projectRenderer.includes(kind)) errors.push(`Project renderer missing media group: ${kind}`);
}
const locationSource = fs.readFileSync(path.resolve(process.cwd(), "vs-calculator/src/components/estimator/LocationStep.tsx"), "utf8");
const locationCostSource = fs.readFileSync(path.resolve(process.cwd(), "vs-calculator/src/utils/locationCost.ts"), "utf8");
const cpwdSource = fs.readFileSync(path.resolve(process.cwd(), "vs-calculator/src/data/cpwdCostIndex.ts"), "utf8");
if (!locationSource.includes('"Kasaragod"')) errors.push("Estimator location picker missing Kasaragod");
if (!cpwdSource.includes('"Kasaragod": 134')) errors.push("CPWD location index missing Kasaragod");
if (!locationCostSource.includes('"Kanhangad": "Kasaragod"')) errors.push("Kasaragod district town mapping missing");
if (locationSource.includes("max-h-60 overflow-auto")) errors.push("Location suggestions create an inner scroll region");
if (read("../vs-calculator/src/components/estimator/ResultsStep.tsx").includes("max-h-[90vh] overflow-y-auto")) errors.push("Consultation modal creates an inner scroll region");
const estimatorHtml = path.resolve(process.cwd(), "vs-calculator/index.html");
if (!fs.existsSync(estimatorHtml)) errors.push("Missing estimator app entry: vs-calculator/index.html");
else {
  const html = fs.readFileSync(estimatorHtml, "utf8");
  if (!/<title>[^<]+<\/title>/i.test(html) || !/project cost estimator/i.test(html)) errors.push("Estimator app: descriptive project-cost title missing");
  if (!/name="description" content="[^"]{40,}"/i.test(html)) errors.push("Estimator app: descriptive meta description missing");
  if (!/rel="canonical"/i.test(html)) errors.push("Estimator app: canonical missing");
  const pageTitle = html.match(/<title>(.*?)<\/title>/i)?.[1]?.replace(/&amp;/g, "&");
  const twitterTitle = html.match(/<meta\s+name="twitter:title"\s+content="([^"]+)"/i)?.[1]?.replace(/&amp;/g, "&");
  const ogImage = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1];
  const twitterImage = html.match(/<meta\s+name="twitter:image"\s+content="([^"]+)"/i)?.[1];
  if (pageTitle && twitterTitle !== pageTitle) errors.push("Estimator app: Twitter title must match page title");
  if (!twitterImage || twitterImage !== ogImage || !twitterImage.startsWith("https://")) errors.push("Estimator app: Twitter image must match the absolute Open Graph image URL");
  const ogDescription = html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/i)?.[1];
  const twitterDescription = html.match(/<meta\s+name="twitter:description"\s+content="([^"]+)"/i)?.[1];
  if (ogDescription && twitterDescription !== ogDescription) errors.push("Estimator app: Twitter description must match Open Graph description");
}

const rootSitemap = fs.existsSync(path.join(root, "sitemap.xml")) ? read("sitemap.xml") : "";
const locations = fs.existsSync(path.join(root, "sitemap-locations.xml")) ? read("sitemap-locations.xml") : "";
if (!rootSitemap.includes("sitemap-locations.xml")) errors.push("Sitemap index does not reference location sitemap");
if (!rootSitemap.includes("sitemap-cms.xml")) errors.push("Sitemap index does not reference CMS sitemap");
const pages = fs.existsSync(path.join(root, "sitemap-pages.xml")) ? read("sitemap-pages.xml") : "";
if (!pages.includes("/commercial-design/")) errors.push("Pages sitemap missing commercial design landing page");
for (const slug of ["landscape-design", "project-management", "renovation-and-short-stay-design", "permits-and-licensing-support"]) {
  if (!pages.includes(`/${slug}/`)) errors.push(`Pages sitemap missing ${slug}`);
}
for (const slug of ["mangalore", "kasaragod", "coastal-karnataka", "kerala"]) {
  if (!locations.includes(`/locations/${slug}/`)) errors.push(`Location sitemap missing ${slug}`);
}

// ---------------------------------------------------------------------------
// Site-wide checks across every public HTML page (not just the required list).
// ---------------------------------------------------------------------------
const SITE = "https://www.vanillasometh.in";
const PRIVATE = /^(admin|onboard|quote|cdn-cgi|estimator)\//;
const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => {
  const rel = dir ? `${dir}/${d.name}` : d.name;
  return d.isDirectory() ? walk(rel) : rel.endsWith(".html") ? [rel] : [];
});
const allPages = walk("").filter((f) => !PRIVATE.test(f) && !f.startsWith("uploads/"));
const urlFor = (f) => `${SITE}/${f === "index.html" ? "" : f.endsWith("/index.html") ? f.slice(0, -"index.html".length) : f}`;
const fileFor = (url) => {
  const p = new URL(url).pathname.slice(1);
  if (!p) return "index.html";
  if (p.endsWith("/")) return `${p}index.html`;
  return p.endsWith(".html") ? p : null; // slashless directory URLs 301 on Netlify
};

const sitemapLocs = sitemapFiles.flatMap((f) => (fs.existsSync(path.join(root, f)) && f !== "sitemap.xml" ? [...read(f).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]) : []));
{
  const seen = new Map();
  for (const f of sitemapFiles.filter((x) => x !== "sitemap.xml" && fs.existsSync(path.join(root, x)))) {
    for (const [, loc] of read(f).matchAll(/<loc>(.*?)<\/loc>/g)) {
      if (seen.has(loc) && seen.get(loc) !== f) errors.push(`${loc} is listed in both ${seen.get(loc)} and ${f}`);
      else seen.set(loc, f);
    }
  }
}
const titles = new Map();
for (const file of allPages) {
  const html = read(file);
  const count = (re) => (html.match(re) || []).length;
  if (count(/<title>/gi) !== 1) errors.push(`${file}: ${count(/<title>/gi)} <title> tags`);
  if (count(/<link\s+rel=["']canonical["']/gi) > 1) errors.push(`${file}: multiple canonical tags`);
  if (count(/<meta\s+name=["']description["']/gi) > 1) errors.push(`${file}: multiple meta descriptions`);
  const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
  const noindex = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html);
  if (!canonical && !noindex) errors.push(`${file}: missing canonical`);
  if (canonical && !noindex && canonical !== urlFor(file)) errors.push(`${file}: canonical ${canonical} should be ${urlFor(file)} (the URL Netlify serves with 200)`);
  if (canonical && !noindex && !sitemapLocs.includes(canonical)) errors.push(`${file}: indexable page missing from sitemaps (${canonical})`);
  const decode = (v) => v?.replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"');
  const title = decode(html.match(/<title>(.*?)<\/title>/is)?.[1]?.trim());
  if (title) titles.set(title, [...(titles.get(title) || []), file]);
  if (title && title.length > 70) warnings.push(`${file}: title is ${title.length} chars`);
  const desc = decode(html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)?.[1]);
  if (desc && desc.length > 165) warnings.push(`${file}: description is ${desc.length} chars`);
  if (!html.includes("G-88SHPS1HB3")) errors.push(`${file}: Google Analytics tag missing`);
  if (/data-framer|framerusercontent\.com|framer\.com\/m\/|["'(]\/(?:fr|js)\//.test(html)) errors.push(`${file}: still references the retired Framer runtime or its files`);
  if (/"telephone"\s*:/.test(html)) warnings.push(`${file}: telephone in structured data; confirm it matches the verified public number`);

  // Internal links must resolve to a file in public/ (or a known app/redirect route).
  for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"#?]+)[^"]*"/gi)) {
    if (/^(https?:|mailto:|tel:|javascript:|data:|\/\/)/i.test(href)) {
      if (!href.startsWith(SITE)) continue;
    }
    const abs = new URL(href, urlFor(file));
    if (abs.origin !== SITE) continue;
    let p = decodeURIComponent(abs.pathname).replace(/^\//, "");
    if (/^(estimator|pricing|admin|blog|projects|updates)(\/|$)/.test(p)) continue; // built at deploy or redirected
    const exists = [p, `${p}index.html`, `${p}/index.html`, `${p}.html`].some((c) => c === "" ? true : fs.existsSync(path.join(root, c)) && fs.statSync(path.join(root, c)).isFile());
    if (!exists) errors.push(`${file}: broken internal link ${href}`);
  }
}
for (const [title, files] of titles) if (files.length > 1) errors.push(`duplicate <title> "${title}" on ${files.join(", ")}`);
for (const loc of sitemapLocs) {
  const f = fileFor(loc);
  if (f === null) errors.push(`sitemap URL ${loc} redirects (directory without trailing slash)`);
  else if (!/^(estimator|blog|projects|updates)\//.test(f) && !fs.existsSync(path.join(root, f))) errors.push(`sitemap URL ${loc} has no file (public/${f})`);
}

const robots = read("robots.txt");
if (!/^Sitemap:\s*https:\/\/www\.vanillasometh\.in\/sitemap\.xml\s*$/m.test(robots)) errors.push("robots.txt: Sitemap line missing or wrong");
if (/^Disallow:\s*\/\s*$/m.test(robots)) errors.push("robots.txt: site-wide Disallow");
for (const p of ["/admin/", "/onboard/", "/quote/"]) if (!robots.includes(`Disallow: ${p}`)) errors.push(`robots.txt: should disallow ${p}`);

// Template placeholder copy must never return: check the built pages and the
// site source (site/src holds the project data the pages are generated from).
const { FORBIDDEN } = await import("./seo/copy-guards.mjs");
const siteSrc = path.resolve(process.cwd(), "site/src");
const walkSrc = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walkSrc(path.join(dir, d.name)) : /\.(tsx?|jsx?|json|mdx?)$/.test(d.name) ? [path.join(dir, d.name)] : [])) : []);
for (const file of [...allPages.map((f) => path.join(root, f)), ...walkSrc(siteSrc)]) {
  const text = fs.readFileSync(file, "utf8").toLowerCase();
  for (const phrase of FORBIDDEN) if (text.includes(phrase)) errors.push(`${path.relative(process.cwd(), file)}: template placeholder copy "${phrase}"`);
}

// The Home Project Clarity Consultation is free (owner decision, November 2026).
const PAID_CONSULTATION = /consultation fee|consultation is paid|paid first-step consultation|paid consultation/i;
for (const file of [...allPages, "llms.txt"]) if (PAID_CONSULTATION.test(read(file))) errors.push(`${file}: describes the Clarity Consultation as paid; it is free`);

// --- local search (agent A) ---
{
  const decodeEnt = (v) => v.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'");
  const locPages = Object.fromEntries(["mangalore", "kasaragod", "coastal-karnataka", "kerala"].map((slug) => [slug, read(`locations/${slug}/index.html`)]));
  const areaNames = (html) => {
    const names = [];
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      let data; try { data = JSON.parse(json); } catch { continue; }
      const walk = (n) => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === "object") { if (n["@type"] === "ProfessionalService" && Array.isArray(n.areaServed)) names.push(n.areaServed.map((a) => a.name).join("|")); Object.values(n).forEach(walk); } };
      walk(data);
    }
    return names;
  };
  const expectedAreas = "Mangaluru|Dakshina Kannada|Kasaragod|Coastal Karnataka|Kerala";
  for (const [slug, html] of Object.entries(locPages)) {
    const found = areaNames(html);
    if (!found.length) errors.push(`locations/${slug}: no ProfessionalService areaServed in structured data`);
    for (const f of found) if (f !== expectedAreas) errors.push(`locations/${slug}: areaServed "${f}" differs from the shared list (${expectedAreas})`);
    for (const other of Object.keys(locPages)) if (other !== slug && !locPages[slug].includes(`href="/locations/${other}/"`)) errors.push(`locations/${slug}: should link to the ${other} location page`);
  }
  for (const [file, label] of [["site/seo/index.html", "homepage"], ["site/seo/contact.html", "contact page"]]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), file), "utf8");
    if (!src.includes('"@id": "https://www.vanillasometh.in/#organization"') || !src.includes('"areaServed"')) errors.push(`${file}: ${label} organization entity should share the #organization id and areaServed`);
  }
  const kas = locPages.kasaragod;
  if (!/Kasaragod is the northernmost district of Kerala/.test(kas)) errors.push("locations/kasaragod: must state that Kasaragod is in Kerala");
  for (const term of ["Kerala rules", "Monsoon", "Laterite", "Coastal Regulation Zone"]) if (!kas.includes(term)) errors.push(`locations/kasaragod: missing planning consideration "${term}"`);
  for (const href of ["/residential-architecture/", "/interior-design/", "/permits-and-licensing-support/", "/home-renovation-planning-checklist/", "/home-project-clarity-consultation/", "/house-construction-cost-karnataka/"]) if (!kas.includes(`href="${href}"`)) errors.push(`locations/kasaragod: missing link to ${href}`);
  const mang = locPages.mangalore;
  for (const href of ["/project-showcase/koan/", "/project-showcase/bnb/", "/project-showcase/pipe-nova/", "/project-showcase/mak/", "/project-showcase/flutecase/", "/residential-architecture/", "/interior-design/", "/permits-and-licensing-support/"]) if (!mang.includes(`href="${href}"`)) errors.push(`locations/mangalore: missing link to ${href}`);
  if (!/id="areas"/.test(mang)) errors.push("locations/mangalore: missing 'Areas we work in' block");
  for (const [slug, html] of Object.entries(locPages)) {
    if (/\b(award|top[- ]rated|best architects?|no\.? ?1|\d+\+? (?:happy )?(?:clients|reviews))\b/i.test(decodeEnt(html))) errors.push(`locations/${slug}: unsupported superlative, award or review claim`);
    if (/(our|a) (?:kasaragod|kerala|udupi) (?:office|branch)/i.test(decodeEnt(html)) && !/do not have a Kasaragod office|does not imply a local|not a staffed branch|do not claim an office/i.test(decodeEnt(html))) errors.push(`locations/${slug}: implies a local office`);
  }
  if (!/Architects &amp; Interior Designers in Mangalore/.test(mang) || !/Architects &amp; Interior Designers in Kasaragod/.test(kas)) errors.push("location pages: Mangalore and Kasaragod titles should name both architects and interior designers");
  if (/king abdullah park/i.test(Object.values(locPages).join(" "))) errors.push("location pages must not mention the noindex King Abdullah Park project");
}

// --- cost cluster (agent B) ---
{
  const pillar = "house-construction-cost-karnataka";
  const clusterSlugs = [
    pillar, "30x40-house-construction-cost", "40x60-house-construction-cost", "home-budget-allocation",
    "compare-construction-quotations", "interior-design-cost-karnataka", "2bhk-interior-design-cost",
    "3bhk-interior-design-cost", "modular-kitchen-cost-karnataka", "wardrobe-cost-karnataka",
  ];
  const ldBlocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { const j = JSON.parse(m[1]); return Array.isArray(j) ? j : [j]; } catch { return [{ __bad: true }]; } });
  const plain = (t) => t.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  for (const slug of clusterSlugs) {
    const file = `${slug}/index.html`;
    if (!fs.existsSync(path.join(root, file))) { errors.push(`cost cluster: missing ${file}`); continue; }
    const html = read(file);
    // Every page points to the pillar (or is it), the estimator and the free consultation.
    if (slug !== pillar && !html.includes(`href="/${pillar}/"`)) errors.push(`${file}: cost cluster page does not link the pillar /${pillar}/`);
    if (!html.includes('href="/estimator/"')) errors.push(`${file}: does not point to /estimator/`);
    if (!/href="\/home-project-clarity-consultation\/"|service=clarity-consultation/.test(html)) errors.push(`${file}: does not point to the Home Project Clarity Consultation`);
    // Structured data parses, has an Article and a BreadcrumbList ending on this page.
    const ld = ldBlocks(html);
    if (ld.some((x) => x.__bad)) errors.push(`${file}: invalid JSON-LD`);
    if (!ld.some((x) => x["@type"] === "Article")) errors.push(`${file}: missing Article schema`);
    const crumb = ld.find((x) => x["@type"] === "BreadcrumbList");
    if (!crumb) errors.push(`${file}: missing BreadcrumbList schema`);
    else if (!String(crumb.itemListElement.at(-1)?.item || "").endsWith(`/${slug}/`)) errors.push(`${file}: BreadcrumbList does not end on this page`);
    // FAQPage answers must appear in the visible page text.
    const visible = plain(html.replace(/<script[\s\S]*?<\/script>/g, ""));
    for (const faq of ld.filter((x) => x["@type"] === "FAQPage"))
      for (const q of faq.mainEntity || []) if (!visible.includes(plain(q.acceptedAnswer.text))) errors.push(`${file}: FAQ schema answer not matching visible text: "${q.name}"`);
    // Cost figures must be framed as indicative, never as a quotation or guarantee.
    if (!/indicative|illustrative/i.test(visible)) errors.push(`${file}: cost figures are not labelled indicative or illustrative`);
    if (/(?<!not )(?<!no )(guaranteed (price|rate)|fixed price|lowest price guarantee)/i.test(visible)) errors.push(`${file}: makes a price guarantee`);
  }
  // The pillar links every sibling in the cluster.
  const pillarHtml = read(`${pillar}/index.html`);
  for (const slug of clusterSlugs.filter((x) => x !== pillar)) if (!pillarHtml.includes(`href="/${slug}/"`)) errors.push(`${pillar}: does not link /${slug}/`);
  // The pillar's headline rate range stays consistent with its FAQ and the generated plot guides.
  for (const slug of ["30x40-house-construction-cost", "40x60-house-construction-cost"]) {
    const html = read(`${slug}/index.html`);
    if (!/1,750/.test(html) || !/3,500/.test(html)) errors.push(`${slug}/index.html: lost the ₹1,750-₹3,500 reference rates used by the pillar`);
    if (!/indicative|not quotes|not a quot/i.test(html)) errors.push(`${slug}/index.html: reference rates not labelled as indicators`);
  }
}

console.log(`SEO audit: ${errors.length} error(s), ${warnings.length} warning(s)`);
for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const error of errors) console.error(`ERROR ${error}`);
if (errors.length) process.exit(1);
