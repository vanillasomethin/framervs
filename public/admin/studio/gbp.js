// Google Business Profile kit (Admin > SEO).
//
// Copy-ready profile content: categories, description, services and products,
// each linked to the site page that should rank for it, with UTM tags so profile
// clicks show up separately in Google Analytics. Plus a planner for the profile's
// Performance > "Searches" list: paste the terms and see which page covers each
// one, or which terms need a new page.
//
// Google's rules: the business name must be the real-world name used on signage and
// documents. Adding service or location keywords to the name breaks the guidelines and
// can get the profile suspended, so keywords go in categories, services, products and
// the description instead. Only list services the studio actually provides.

import { $, $$, toast } from "../core.js";
import { esc } from "./ui.js";

const SITE = "https://www.vanillasometh.in";
const PHONE = "+91 7411 32 4448";
const utm = (path, campaign, content) => `${SITE}${path}?utm_source=google&utm_medium=organic&utm_campaign=${campaign}${content ? `&utm_content=${content}` : ""}`;

export const GBP = {
  name: "Vanilla & Somethin'",
  primaryCategory: "Architect",
  additionalCategories: ["Interior designer", "Architecture firm", "Landscape designer"],
  description:
    "Vanilla & Somethin' is an architecture and interior design studio in Mangalore. We design homes, apartments, renovations and commercial spaces such as cafes, salons, retail stores and offices across Mangaluru, Dakshina Kannada, Udupi, Kasaragod and Kerala, and run projects remotely for NRI families abroad. Each project moves in clear stages from the brief and site study to concept, design development, drawings for building permission and working drawings your contractor can build from. Structural design is by a licensed engineer under a separate appointment. Start with a free clarity consultation to talk through your plans, site and budget.",
  website: utm("/", "gbp_website"),
  appointment: utm("/contact/", "gbp_appointment"),
  phone: PHONE,
  reviewLink: "https://g.page/r/CRCytf9WdvprEBE/review",
};

// GBP services: name up to 120 characters, description up to 300.
export const SERVICES = [
  ["Residential architecture and house design", "New family homes designed from the brief and the site up in Mangalore and Dakshina Kannada: layouts, elevations, drawings for building permission and working drawings.", "/residential-architecture/"],
  ["Interior design", "Full-home interior design in Mangalore: layouts, storage, joinery, lighting, finishes and furniture, with drawings and specifications your contractor can price.", "/interior-design/"],
  ["Apartment interior design", "Interiors for apartments and flats in Mangaluru, planned for storage, light and calm, from space planning and 3D views to joinery drawings.", "/interior-design/"],
  ["Home renovation design", "Renovation and extension design for existing houses: new floors, changed layouts, kitchens, bathrooms and full-home refreshes in Mangalore and coastal Karnataka.", "/renovation-and-short-stay-design/"],
  ["Commercial interior design", "Interiors for cafes, restaurants, salons, retail stores, showrooms, kiosks and offices, designed around how the business runs and its brand.", "/commercial-design/"],
  ["NRI home design", "Home design for families living abroad who are building in Mangalore, Kasaragod or Kerala, with online briefings and reviews and a nominated local contact.", "/nri-home-design/"],
  ["Duplex and rental home design", "Duplex homes and homes with a rental floor or separate unit, planned for privacy, separate access and long-term use.", "/duplex-rental-home-design/"],
  ["Landscape and garden design", "Gardens, courtyards, terraces and outdoor spaces: planting, hardscape and outdoor lighting concepts for homes and commercial sites.", "/landscape-design/"],
  ["Building permit drawings", "Architectural drawings and forms for building permission submissions, including K-SMART in Kerala. The approval decision rests with the local authority.", "/permits-and-licensing-support/"],
  ["Free home project consultation", "A free first call to understand your plans, site and budget and agree a sensible next step before you commit to drawings or a contractor.", "/home-project-clarity-consultation/"],
  ["Architects for Kasaragod projects", "Architecture and interior design for homes and businesses in Kasaragod, from our studio in Mangalore.", "/locations/kasaragod/"],
  ["Architecture and interiors in coastal Karnataka", "Homes, interiors and commercial spaces across coastal Karnataka, designed from our studio in Mangalore.", "/locations/coastal-karnataka/"],
  ["Architecture and interiors in Kerala", "Residential and commercial architecture and interiors for projects in Kerala, such as our Nord Terra House in Kozhikode.", "/locations/kerala/"],
];

// GBP products: shown as cards with a "Learn more" button. Leave the price empty:
// fees depend on scope and are set out in a written proposal.
export const PRODUCTS = [
  ["House design (architecture)", "Architecture", "Residential architecture for new homes in Mangalore and Dakshina Kannada, in clear stages: brief and site study, concept design, design development, drawings for building permission and working drawings. Construction-stage design observation where agreed.", "/residential-architecture/"],
  ["Interior design", "Interiors", "Full-home and apartment interiors: measurement, space planning, 3D views, finishes and lighting, and joinery, ceiling and electrical drawings your contractor can price and build from.", "/interior-design/"],
  ["Commercial interiors", "Interiors", "Cafes, restaurants, salons, retail stores, showrooms and offices designed around operations and brand, from layout to finishes and services coordination.", "/commercial-design/"],
  ["Renovation design", "Architecture", "Design for renovating or extending an existing home: survey of the existing building, options, and drawings for the new work.", "/renovation-and-short-stay-design/"],
  ["NRI home design", "Architecture", "Remote design service for families abroad building in Mangalore, Kasaragod or Kerala, with online reviews and a nominated local contact.", "/nri-home-design/"],
  ["Landscape design", "Landscape", "Garden, courtyard, terrace and outdoor space design with planting, hardscape and lighting concepts.", "/landscape-design/"],
  ["Building permit drawings", "Documentation", "Architectural drawings and forms for building permission submissions to the local authority, including K-SMART in Kerala.", "/permits-and-licensing-support/"],
  ["Project cost estimator", "Tools", "Free online tool for an indicative early budget for construction or interiors, plus an architect fee calculator.", "/estimator/"],
  ["Free clarity consultation", "Consultation", "A free first call about your home project: goals, site, stage and budget, and the right next step.", "/home-project-clarity-consultation/"],
];

const CHECKLIST = [
  ["Business name", GBP.name, "Exactly as on your signage and documents. If your registered or signage name is \"Vanilla & Somethin' Architects\", you can use that; never add keywords that aren't part of the real name."],
  ["Primary category", GBP.primaryCategory, "The category that best describes the business. It matters most for ranking."],
  ["Additional categories", GBP.additionalCategories.join(", "), "Only categories for services you actually provide."],
  ["Phone", GBP.phone, "The same number as on the website and every directory listing."],
  ["Website", GBP.website, "UTM-tagged so profile visits are measurable in Google Analytics."],
  ["Appointment link", GBP.appointment, "Opens the contact form."],
  ["Service area", "Mangaluru, Dakshina Kannada, Udupi, Kasaragod", "Add each as a service area. Hide the street address only if clients don't visit the studio."],
  ["Hours", "Monday to Saturday, 10 am to 7 pm (confirm)", "Use the studio's real hours; add holiday hours before public holidays."],
  ["Opening date, attributes, photos", "Fill in all", "Photos: logo, cover, studio exterior and interior, team at work and finished projects. Add new project photos every month."],
  ["Review link", GBP.reviewLink, "Send to every client at handover. Never offer anything in exchange for a review."],
];

const QA = [
  ["Do you design houses as well as interiors?", "Yes. We design new homes, renovations and interiors, and commercial spaces. See vanillasometh.in/residential-architecture and /interior-design."],
  ["Is the first consultation free?", "Yes. The Home Project Clarity Consultation is a free first call about your plans, site and budget."],
  ["Do you work with NRI clients?", "Yes. Briefings and design reviews can run online, with a nominated local contact for site matters."],
  ["Can you prepare drawings for building permission?", "Yes, we prepare the architectural drawings and forms for submission. The approval decision rests with the local authority."],
  ["Which areas do you cover?", "We are based in Mangalore and take projects across Dakshina Kannada, Udupi, Kasaragod and Kerala."],
];

const POSTS = [
  "A finished or ongoing project: three photos and two lines on the brief and one design decision. Button: Learn more, to the project page.",
  "A cost guide: one useful number or tip from the house construction or interior cost guide. Button: Learn more, to the guide.",
  "An FAQ: answer one question clients ask on the first call. Button: Book, to the contact page.",
  "The free clarity consultation: who it's for and what you get. Button: Book.",
];

// Search-term planner: which page should rank for a term.
const RULES = [
  [/vanilla|somethin/, "/", "Brand search: make sure the profile and home page are complete."],
  [/(cost|price|rate|rates|per sq|sqft|budget|estimate).*(interior|kitchen|wardrobe|bhk)|(interior|kitchen|wardrobe|bhk).*(cost|price|rate|per sq|budget)/, "/interior-design-cost-karnataka/"],
  [/(cost|price|rate|per sq|sqft|budget|estimate).*(house|home|construction|building)|(house|home|construction|building).*(cost|price|rate|per sq|budget)/, "/house-construction-cost-karnataka/"],
  [/fee|charges|commission/, "/architect-fees-karnataka/"],
  [/nri|abroad|gulf|dubai|overseas/, "/nri-home-design/"],
  [/duplex|rental|two.?famil/, "/duplex-rental-home-design/"],
  [/permit|approval|sanction|k-?smart|licen/, "/permits-and-licensing-support/"],
  [/landscape|garden|courtyard|terrace/, "/landscape-design/"],
  [/renovat|remodel|extension|repair/, "/renovation-and-short-stay-design/"],
  [/cafe|restaurant|shop|retail|office|showroom|salon|clinic|commercial|kiosk|hotel/, "/commercial-design/"],
  [/interior|kitchen|wardrobe|apartment|flat|bhk|furnish|decor/, "/interior-design/"],
  [/house|home|villa|residen|building plan|elevation|plan design/, "/residential-architecture/"],
  [/kasarag|kanhangad/, "/locations/kasaragod/"],
  [/kerala|kochi|calicut|kozhikode|kannur|trivandrum/, "/locations/kerala/"],
  [/udupi|kundapur|manipal|karkala|coastal/, "/locations/coastal-karnataka/"],
  [/architect|design studio|designer|mangal/, "/locations/mangalore/"],
];
const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
export const planTerm = (term) => {
  const t = term.toLowerCase();
  for (const [re, page, note] of RULES) if (re.test(t)) return { page, note: note || "Covered: use this exact phrase in the page's title, H1 or first paragraph if it isn't there yet." };
  return { page: "", note: `No page targets this yet. Build one around it, e.g. /${slugify(term)}/, titled "${term.replace(/\b\w/g, (c) => c.toUpperCase())} | Vanilla & Somethin'".` };
};

// ---------------------------------------------------------------------------

const copyBtn = (text) => `<button type="button" class="btn small" data-copy="${esc(text)}">Copy</button>`;
const row = (label, value, hint = "") => `<div class="trow" style="align-items:flex-start;gap:12px"><b style="min-width:180px">${esc(label)}</b><div class="grow" style="flex:1"><div>${esc(value)}</div>${hint ? `<div class="muted small">${esc(hint)}</div>` : ""}</div>${copyBtn(value)}</div>`;

export const mountGbpKit = (box) => {
  box.innerHTML = `<div class="panel" style="margin-top:18px">
    <h2>Google Business Profile kit</h2>
    <p class="muted">Copy each item into your profile at business.google.com. Every service and product links to the page that should rank for it, tagged so profile visits show in Google Analytics as source "google / organic", campaign "gbp_…". Keep the business name your real name: adding keywords to it breaks Google's rules and can get the profile suspended.</p>
    <h3 style="margin-top:16px">Edit profile</h3>${CHECKLIST.map(([l, v, h]) => row(l, v, h)).join("")}
    ${row("Business description", GBP.description, `${GBP.description.length} of 750 characters.`)}
    <h3 style="margin-top:16px">Edit services (${SERVICES.length})</h3>
    <p class="muted small">Add each under its category: name, then description.</p>
    ${SERVICES.map(([n, d, p]) => row(n, d, `Page: ${p}`)).join("")}
    <h3 style="margin-top:16px">Edit products (${PRODUCTS.length})</h3>
    <p class="muted small">For each: photo, name, category, description, leave the price empty, button "Learn more" with the link.</p>
    ${PRODUCTS.map(([n, c, d, p]) => { const link = utm(p, "gbp_product", slugify(n)); return row(`${n} · ${c}`, d, "") + row("Learn more link", link); }).join("")}
    <h3 style="margin-top:16px">Questions and answers to post</h3>${QA.map(([q, a]) => row(q, a)).join("")}
    <h3 style="margin-top:16px">Weekly posts</h3><ul>${POSTS.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
    <h3 style="margin-top:16px">Search terms to pages</h3>
    <p class="muted small">In the profile: Performance, scroll to "Searches", See more. Copy the terms (one per line; a number after the term is fine) and paste them here.</p>
    <textarea data-gbp-terms rows="6" style="width:100%" placeholder="architects in mangalore&#10;interior designers near me&#10;house plan design 30x40"></textarea>
    <div style="display:flex;gap:10px;margin-top:8px"><button type="button" class="btn primary" data-gbp-plan>Match to pages</button><button type="button" class="btn" data-gbp-csv disabled>Export CSV</button></div>
    <div data-gbp-out style="margin-top:12px"></div>
  </div>`;
  let last = [];
  box.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-copy]");
    if (c) {
      try { await navigator.clipboard.writeText(c.dataset.copy); toast("Copied."); } catch { toast("Couldn't copy. Select the text and copy it instead.", { error: true }); }
      return;
    }
    if (e.target.closest("[data-gbp-plan]")) {
      const lines = $("[data-gbp-terms]", box).value.split("\n").map((l) => l.trim()).filter(Boolean);
      last = lines.map((l) => { const m = l.match(/^(.*?)[\s,\t]+(\d[\d,]*)$/); const term = (m ? m[1] : l).trim(); return { term, count: m ? m[2].replace(/,/g, "") : "", ...planTerm(term) }; });
      $("[data-gbp-csv]", box).disabled = !last.length;
      const gaps = last.filter((r) => !r.page);
      $("[data-gbp-out]", box).innerHTML = last.length ? `<p class="muted small">${last.length - gaps.length} covered by an existing page · ${gaps.length} need a new page</p>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>Search term</th><th>Searches</th><th>Page</th><th>Action</th></tr></thead><tbody>${last.map((r) => `<tr><td>${esc(r.term)}</td><td>${esc(r.count)}</td><td>${r.page ? `<a href="${SITE}${r.page}" target="_blank" rel="noopener">${esc(r.page)}</a>` : "<b>None</b>"}</td><td class="muted">${esc(r.note)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Paste some search terms first.</p>';
      return;
    }
    if (e.target.closest("[data-gbp-csv]")) {
      const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const csv = ["term,searches,page,action", ...last.map((r) => [r.term, r.count, r.page ? SITE + r.page : "", r.note].map(q).join(","))].join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `gbp-search-terms-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    }
  });
};
