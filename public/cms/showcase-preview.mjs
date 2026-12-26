// Admin preview for portfolio projects with a main photo, in the website's own look.
//
// Showcase pages are built by site/ (Next.js) at deploy time, so the admin can't run
// the real templates. This draws a close, static likeness of the case-study page with the
// site's fonts, colours and layout (cream theme), so what the editor shows matches the
// published case-study page. Used only in the admin preview:
// the public /project-showcase/ pages always come from site/.
//
// Mirrors: site/src/components/sites/vanillasomethin/projects/ProjectDetail.tsx and the story rules in
// site/src/lib/projects.ts ("## " headings, "**Lead**" bold lead-ins, first photo above
// the story).

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const IMAGE = /\.(jpe?g|png|webp|avif|gif)(\?.*)?$/i;
const clean = (s) => s.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/^[-*]\s+/gm, "").trim();

const storyNodes = (body) =>
  String(body || "")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .flatMap((block) => {
      const lines = block.split("\n");
      const heading = lines[0].match(/^#{1,6}\s+(.*)$/);
      const nodes = [];
      if (heading) nodes.push({ type: "h", text: clean(heading[1]) });
      const rest = (heading ? lines.slice(1) : lines).join("\n").trim();
      if (rest) {
        const lead = rest.match(/^\*\*([^*]+)\*\*\s*([\s\S]*)$/);
        nodes.push(lead && lead[2].trim() ? { type: "p", lead: lead[1].trim(), text: clean(lead[2]) } : { type: "p", text: clean(rest) });
      }
      return nodes;
    });

const rich = (nodes) =>
  nodes
    .map((n) => (n.type === "h" ? `<h5 class="rt-h">${esc(n.text)}</h5>` : `<p class="rt-p">${n.lead ? `<strong>${esc(n.lead)}</strong><br>` : ""}${esc(n.text)}</p>`))
    .join("");

// img: a source string or an admin image ({ src, focus, fit }): focus is the point kept in view, fit "contain" never crops.
const FOCUS = /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/;
const photo = (img, cls = "") => {
  const { src, focus, fit } = typeof img === "string" ? { src: img } : img || {};
  if (!src) return `<div class="ph empty ${cls}">Photo</div>`;
  const style = [fit === "contain" ? "object-fit:contain" : "", focus && FOCUS.test(focus) ? `object-position:${focus}` : ""].filter(Boolean).join(";");
  return `<div class="ph ${cls}"><img src="${esc(src)}" alt="" loading="lazy"${style ? ` style="${style}"` : ""}></div>`;
};
// A gallery item: photo, looping video, or a 3D model (shown as a labelled tile; the live page lets visitors turn it).
const tile = (m, cls = "") =>
  m.kind === "video"
    ? `<div class="ph ${cls}"><video src="${esc(m.src)}" muted loop playsinline autoplay preload="metadata" style="width:100%;height:100%;object-fit:cover"></video></div>`
    : m.kind === "model"
      ? `<div class="ph empty ${cls}">3D model · ${esc(m.alt || "drag to rotate on the live page")}</div>`
      : photo(m, cls);

const CSS = `
@font-face{font-family:"Space Grotesk";src:url("/sites/vanillasomethin/fonts/space-grotesk-latin-var.woff2") format("woff2");font-weight:300 700;font-display:swap}
@font-face{font-family:"Inter";src:url("/sites/vanillasomethin/fonts/inter-300.woff2") format("woff2");font-weight:300;font-display:swap}
@font-face{font-family:"Inter";src:url("/sites/vanillasomethin/fonts/inter-400.woff2") format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"The Seasons Bold";src:url("/sites/vanillasomethin/fonts/the-seasons-bold.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Halimun Regular";src:url("/sites/vanillasomethin/fonts/halimun-regular.woff2") format("woff2");font-display:swap}
:root{--bg:#ebe8e5;--fg:#0d0d0d;--muted:#4d4d4d;--inverse:#380100;--card:#fafafa}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);color:var(--fg);font-family:Inter,system-ui,sans-serif;font-weight:300;-webkit-font-smoothing:antialiased}
img{display:block;width:100%;height:100%;object-fit:cover}
.frame{max-width:1440px;margin:0 auto;padding:0 20px}
.note{position:sticky;top:0;z-index:5;background:var(--inverse);color:#fff;font:400 12px/1.4 Inter,sans-serif;padding:7px 20px;text-align:center}
header.site{display:flex;align-items:center;justify-content:space-between;height:69px}
.logo{display:flex;flex-direction:column;color:var(--fg);text-decoration:none}
.logo b{font:400 26px/.9 "The Seasons Bold",serif;letter-spacing:.05em}
.logo i{font:400 18px/1.4 "Halimun Regular",cursive;font-style:normal}
header.site nav{display:flex;gap:8px;font:500 16px/1.5 "Space Grotesk",sans-serif}
.label{font:500 16px/1.5 "Space Grotesk",sans-serif;color:var(--muted)}
.h5{font:500 24px/1.3 "Space Grotesk",sans-serif;letter-spacing:.01em}
.body{font:300 16px/1.6 Inter,sans-serif}
.rt-h{font:500 24px/1.3 "Space Grotesk",sans-serif;margin-top:40px}.rt-h:first-child{margin-top:0}
.rt-p{font:300 20px/1.5 Inter,sans-serif;color:var(--muted);margin-top:20px}.rt-p:first-child{margin-top:0}
.rt-p strong{font-weight:700}
.ph{position:relative;overflow:hidden;background:rgba(0,0,0,.06)}
.ph.empty{display:flex;align-items:center;justify-content:center;color:var(--muted);font:500 14px "Space Grotesk",sans-serif;border:1px dashed rgba(0,0,0,.25)}
.marquee{font:700 72px/1 "Space Grotesk",sans-serif;text-transform:uppercase;white-space:nowrap;overflow:hidden;color:var(--inverse);padding:120px 0 40px}
.marquee span{color:rgba(56,1,0,.35)}
/* Case study */
.cs-title{font:700 clamp(44px,8vw,96px)/1.3 "Space Grotesk",sans-serif;letter-spacing:.01em;text-transform:uppercase;text-align:center;color:var(--inverse);padding-top:60px}
.cs-desc{max-width:600px;margin:20px auto 0;text-align:center}
.cs-cover{height:600px;margin-top:80px}
.cs-row{display:flex;gap:20px;margin-top:40px}.cs-row>*{flex:1}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px}
.facts p{margin-bottom:12px}
.cs-behind{height:600px;margin-top:100px}
.cs-story{display:flex;gap:20px;margin-top:40px}.cs-story>:first-child{flex:1}.cs-story>:last-child{width:680px;flex:none}
.cs-gallery{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:100px}
.cs-gallery .full{grid-column:span 2;height:607px}.cs-gallery .tall{height:1042px}
@media (max-width:1199px){.cs-story{flex-direction:column;align-items:stretch}.cs-story>:last-child{width:auto}}
@media (max-width:809px){header.site nav{display:none}.cs-row{flex-direction:column}.cs-cover,.cs-behind{height:400px;width:100%}.cs-gallery{grid-template-columns:1fr}.cs-gallery .full{grid-column:auto}.cs-gallery .tall{height:500px}.marquee{font-size:44px}}
`;

/** Static likeness of the published showcase page for the admin preview. */
export const renderShowcasePreview = (project) => {
  const p = project || {};
  // Same rules as site/src/lib/projects.ts: photos, videos and 3D models; the first photo goes above the story.
  const media = (p.gallery || []).flatMap((g) => {
    const src = g.src || "";
    if (!src || g.kind === "document" || g.mediaType === "application/pdf") return [];
    if (g.kind === "model" || g.mediaType === "model/gltf-binary" || /\.glb(\?.*)?$/i.test(src)) return [{ src, kind: "model", alt: g.alt }];
    if (g.kind === "video" || /^video\//.test(g.mediaType || "") || /\.(mp4|webm)(\?.*)?$/i.test(src)) return [{ src, kind: "video", alt: g.alt }];
    return IMAGE.test(src) ? [{ src, focus: g.focus, fit: g.fit }] : [];
  });
  const behindAt = media.findIndex((m) => !m.kind);
  const cover = p.cover?.src || "";
  const facts = [["Year", p.year], ["Category", p.category], ["Client", p.client], ["Location", p.location]];
  const title = p.title || "Untitled project";
    const blocks = String(p.body || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    const firstHeading = blocks.findIndex((b) => /^#{1,6}\s/.test(b));
    const overviewBlocks = blocks.slice(0, firstHeading === -1 ? 0 : firstHeading);
    const storyBody = storyNodes(blocks.slice(overviewBlocks.length).join("\n\n"));
    const behind = behindAt === -1 ? null : media[behindAt];
    const gallery = media.filter((_, i) => i !== behindAt);
    const [g1, g2, g3, ...rest] = gallery;
  const main = `<section class="frame">
<h1 class="cs-title">${esc(title)}</h1>
<p class="body cs-desc">${esc(p.summary)}</p>
${p.video?.src ? `<div class="ph cs-cover"><video src="${esc(p.video.src)}" poster="${esc(cover)}" muted loop playsinline autoplay style="width:100%;height:100%;object-fit:cover"></video></div>` : photo(p.cover, "cs-cover")}
<div class="cs-row"><h5 class="h5" style="color:var(--muted)">[OVERVIEW]</h5><div><p class="body">${esc(overviewBlocks.map(clean).join(" "))}</p>
<div class="facts">${facts.map(([k, v]) => `<div><p class="body">${k}</p><h5 class="h5">${esc(v || "–")}</h5></div>`).join("")}</div></div></div>
</section>
<section class="frame">${photo(behind || p.cover, "cs-behind")}
<div class="cs-story"><h5 class="h5" style="color:var(--muted)">[BEHIND THE DESIGN]</h5><div>${rich(storyBody)}</div></div></section>
<section class="frame"><div class="cs-gallery">${g1 ? tile(g1, "full") : ""}${g2 ? tile(g2, "tall") : ""}${g3 ? tile(g3, "tall") : ""}${rest.map((m) => tile(m, "full")).join("")}</div></section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head>
<body><div class="note">Preview of the case-study page. The live page at /project-showcase/${esc(p.slug || "")}/ updates after you publish.${cover ? "" : " Add a main photo: Showcase pages need one."}</div>
<div class="frame"><header class="site"><a class="logo" href="/"><b>vanilla &amp;</b><i>somethin'</i></a><nav><a>ABOUT</a><a>PRICING</a><a>WORKS</a><a>CONTACT</a></nav></header></div>
${main}
<div class="marquee">Other project <span>Other project</span> Other project</div>
</body></html>`;
};
