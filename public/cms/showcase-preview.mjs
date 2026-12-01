// Admin preview for "Page design: Showcase" projects, in the website's own look.
//
// Showcase pages are built by site/ (Next.js) at deploy time, so the admin can't run
// the real templates. This draws a close, static likeness of each design with the
// site's fonts, colours and layout (cream theme), so what the editor shows matches the
// published page instead of the older journal style. Used only in the admin preview:
// the public /project-showcase/ pages always come from site/.
//
// Mirrors: site/src/components/sites/vanillasomethin/projects/ProjectDetail.tsx (Case study)
// and .../projects/designs.tsx (Editorial, Photo story), and the story rules in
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

const chaptersOf = (nodes) => {
  const out = [];
  for (const n of nodes) {
    if (n.type === "h") out.push({ heading: n.text, nodes: [] });
    else if (out.length) out[out.length - 1].nodes.push(n);
    else out.push({ nodes: [n] });
  }
  return out;
};

const photo = (src, cls = "") => (src ? `<div class="ph ${cls}"><img src="${esc(src)}" alt="" loading="lazy"></div>` : `<div class="ph empty ${cls}">Photo</div>`);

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
/* Editorial */
.ed-hero{position:relative;height:92vh;min-height:520px}
.ed-hero>.ph{position:absolute;inset:0}
.ed-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgba(0,0,0,.75),rgba(0,0,0,.2) 50%,transparent)}
.ed-hero .cap{position:absolute;z-index:1;left:0;right:0;bottom:0;padding:0 20px 64px;max-width:1440px;margin:0 auto;color:var(--card)}
.ed-hero h1{font:700 clamp(44px,8vw,112px)/1.05 "Space Grotesk",sans-serif;text-transform:uppercase;max-width:14ch;margin-top:12px}
.ed-facts{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid rgba(77,77,77,.3);border-bottom:1px solid rgba(77,77,77,.3);margin-top:64px}
.ed-facts div{padding:24px 0}.ed-facts dt{color:var(--muted);margin-bottom:8px}
.ed-intro{max-width:900px;margin:96px auto 0;font:500 36px/1.35 "Space Grotesk",sans-serif}
.ed-ch{display:flex;gap:20px;margin-top:112px}.ed-ch>:first-child{flex:1}.ed-ch>:last-child{width:680px;flex:none}
.ed-num{font:700 80px/1 "Space Grotesk",sans-serif;color:rgba(77,77,77,.4)}
.ed-ph{height:720px;margin-top:80px}.ed-ph.inset{width:78%;margin-left:auto;height:640px}
.ed-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:112px}.ed-grid .ph{height:720px}.ed-grid .ph.wide{grid-column:span 2;height:640px}
/* Photo story */
.ps-head{display:flex;gap:20px;align-items:flex-end;padding:60px 0 40px;border-bottom:1px solid rgba(77,77,77,.3)}
.ps-head h1{flex:1;font:700 clamp(40px,6vw,80px)/1.1 "Space Grotesk",sans-serif;text-transform:uppercase;color:var(--inverse)}
.ps-head .side{width:520px;flex:none}
.ps-facts{display:grid;grid-template-columns:1fr 1fr;gap:16px 32px;margin-top:24px}.ps-facts dt{font-size:13px;color:var(--muted)}
.ps-body{display:flex;gap:40px;margin-top:64px}.ps-body .story{width:400px;flex:none;position:sticky;top:40px;align-self:flex-start}
.ps-body .story .rt-p{font-size:17px}.ps-body .story .rt-h{font-size:20px}
.ps-photos{flex:1;display:flex;flex-direction:column;gap:20px}.ps-photos .ph{height:680px}.ps-photos .ph:first-child{height:760px}.ps-photos .ph:nth-child(3n){height:520px}
@media (max-width:1199px){.cs-story,.ed-ch,.ps-body,.ps-head{flex-direction:column;align-items:stretch}.cs-story>:last-child,.ed-ch>:last-child,.ps-head .side,.ps-body .story{width:auto;position:static}}
@media (max-width:809px){header.site nav{display:none}.cs-row{flex-direction:column}.cs-cover,.cs-behind,.ed-ph,.ed-ph.inset,.ed-grid .ph,.ps-photos .ph{height:400px;width:100%}.cs-gallery,.ed-grid{grid-template-columns:1fr}.cs-gallery .full,.ed-grid .ph.wide{grid-column:auto}.cs-gallery .tall{height:500px}.ed-facts{grid-template-columns:1fr 1fr}.ed-intro{font-size:26px}.marquee{font-size:44px}}
`;

/** Static likeness of the published showcase page for the admin preview. */
export const renderShowcasePreview = (project) => {
  const p = project || {};
  const design = { Editorial: "editorial", "Photo story": "photo-story" }[p.design] || "case-study";
  const designName = { editorial: "Editorial", "photo-story": "Photo story", "case-study": "Case study" }[design];
  const photos = (p.gallery || []).filter((g) => g.src && IMAGE.test(g.src) && g.kind !== "document" && g.mediaType !== "application/pdf").map((g) => g.src);
  const cover = p.cover?.src || "";
  const nodes = storyNodes(p.body);
  const facts = [["Year", p.year], ["Category", p.category], ["Client", p.client], ["Location", p.location]];
  const title = p.title || "Untitled project";
  let main = "";

  if (design === "case-study") {
    const blocks = String(p.body || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    const firstHeading = blocks.findIndex((b) => /^#{1,6}\s/.test(b));
    const overviewBlocks = blocks.slice(0, firstHeading === -1 ? 0 : firstHeading);
    const storyBody = storyNodes(blocks.slice(overviewBlocks.length).join("\n\n"));
    const [behind, ...gallery] = photos;
    const [g1, g2, g3, ...rest] = gallery;
    main = `<section class="frame">
<h1 class="cs-title">${esc(title)}</h1>
<p class="body cs-desc">${esc(p.summary)}</p>
${photo(cover, "cs-cover")}
<div class="cs-row"><h5 class="h5" style="color:var(--muted)">[OVERVIEW]</h5><div><p class="body">${esc(overviewBlocks.map(clean).join(" "))}</p>
<div class="facts">${facts.map(([k, v]) => `<div><p class="body">${k}</p><h5 class="h5">${esc(v || "–")}</h5></div>`).join("")}</div></div></div>
</section>
<section class="frame">${photo(behind || cover, "cs-behind")}
<div class="cs-story"><h5 class="h5" style="color:var(--muted)">[BEHIND THE DESIGN]</h5><div>${rich(storyBody)}</div></div></section>
<section class="frame"><div class="cs-gallery">${g1 ? photo(g1, "full") : ""}${g2 ? photo(g2, "tall") : ""}${g3 ? photo(g3, "tall") : ""}${rest.map((s) => photo(s, "full")).join("")}</div></section>`;
  } else if (design === "editorial") {
    const chapters = chaptersOf(nodes);
    const list = [...new Set(photos.filter((s) => s !== cover))];
    const between = list.slice(0, chapters.length);
    const grid = list.slice(chapters.length);
    const label = [p.category, p.location].filter(Boolean).join(" · ");
    main = `<section class="ed-hero">${photo(cover)}<div class="cap">${label ? `<p class="label" style="color:rgba(250,250,250,.8)">${esc(label)}</p>` : ""}<h1>${esc(title)}</h1></div></section>
<section class="frame"><dl class="ed-facts">${facts.filter(([, v]) => v).map(([k, v]) => `<div><dt class="body">${k}</dt><dd class="h5">${esc(v)}</dd></div>`).join("")}</dl>
<p class="ed-intro">${esc(p.summary)}</p></section>
${chapters.map((c, i) => `<section class="frame"><div class="ed-ch"><div><p class="ed-num">${String(i + 1).padStart(2, "0")}</p>${c.heading ? `<h2 class="h5" style="margin-top:16px">${esc(c.heading)}</h2>` : ""}</div><div>${rich(c.nodes)}</div></div>${between[i] ? photo(between[i], `ed-ph${i % 2 ? " inset" : ""}`) : ""}</section>`).join("")}
${grid.length ? `<section class="frame"><div class="ed-grid">${grid.map((s, i) => photo(s, i === 0 && grid.length % 2 ? "wide" : "")).join("")}</div></section>` : ""}`;
  } else {
    const list = [...new Set([cover, ...photos].filter(Boolean))];
    main = `<section class="frame"><div class="ps-head"><h1>${esc(title)}</h1><div class="side"><p class="body">${esc(p.summary)}</p>
<dl class="ps-facts">${facts.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd class="body">${esc(v)}</dd></div>`).join("")}</dl></div></div></section>
<section class="frame"><div class="ps-body"><div class="story"><h2 class="h5" style="color:var(--muted)">[THE STORY]</h2><div style="margin-top:24px">${rich(nodes)}</div></div>
<div class="ps-photos">${(list.length ? list : [""]).map((s) => photo(s)).join("")}</div></div></section>`;
  }

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head>
<body><div class="note">Preview of the ${designName} design. The live page at /project-showcase/${esc(p.slug || "")}/ updates after you publish.${cover ? "" : " Add a main photo: Showcase pages need one."}</div>
<div class="frame"><header class="site"><a class="logo" href="/"><b>vanilla &amp;</b><i>somethin'</i></a><nav><a>ABOUT</a><a>PRICING</a><a>WORKS</a><a>CONTACT</a></nav></header></div>
${main}
<div class="marquee">Other project <span>Other project</span> Other project</div>
</body></html>`;
};
