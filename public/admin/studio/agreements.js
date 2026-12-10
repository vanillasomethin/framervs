// Contracts & quotes: client agreements built from the studio's standard contract
// templates, and the client quote pages (/quote/<name>/) with their online bookings.
//
// An agreement stores only its details (parties, fee, the numbers that protect the
// studio, payment stages, dates); the wording comes from the template below, so every
// agreement says the same thing and a wording fix reaches every new print. Blanks
// print as highlighted [brackets] until they are filled in.
//
// The design-only template follows the Business of Design (BOD) "Design-Only
// Agreement", adapted for the studio: see ADAPTED below for what changed and why.

import { $, uid, app, toast, studioApi } from "../core.js";
import { syncQuoteLeads, leadForQuote } from "./quote-leads.js";
import { data, put, del, note, today, addDays, clientById } from "./data.js";
import { icon, esc, pill, fmtDate, optionsHTML, openDrawer, openMenu, emptyState, mount } from "./ui.js";
import { paymentSchedule } from "./proposals.js";
import { changesPanelHTML, handleChangeClick } from "./changes.js";

export const AGREEMENT_STATUS = [
  { id: "draft", label: "Draft", tone: "mute" },
  { id: "sent", label: "Sent for signature", tone: "info" },
  { id: "signed", label: "Signed", tone: "ok" },
  { id: "cancelled", label: "Cancelled", tone: "bad" },
];
const statusOf = (a) => AGREEMENT_STATUS.find((s) => s.id === a.status) || AGREEMENT_STATUS[0];

// What differs from the BOD template, shown in the editor so nobody is surprised.
export const ADAPTED = [
  "Fee is stated plus GST (with the GST amount and total), not \"inclusive of all taxes\".",
  "The signing payment is an advance on the design fee only; the BOD line about advances for materials is removed, since we don't buy materials.",
  "Permissions name the local body (corporation, municipality or panchayat) and KSMART/Sakala, not BMC.",
  "Copyright stays with the studio; the client gets a licence to build this design at this site once paid (BOD: jointly owned).",
  "Photography: the client may opt out in writing; their name and address are never published without consent (BOD: the client pays for lost marketing).",
  "The designer's per-week delay compensation is printed only if you fill in an amount.",
  "Payment stages come from this agreement's stage list (default: the studio's fee stages), not a fixed 30/20/20/20/10.",
];

const DELIVERABLES = {
  architecture: [
    "Site study: plot, levels, setbacks and FAR, with a measured site plan",
    "Floor plans: two layout options, then revisions on the chosen one, with furniture layouts",
    "3D elevations and exterior renders: two elevation options and five rendered exterior views",
    "Building permission (sanction) drawings and area statement for the local authority",
    "Structural drawings by a licensed structural engineer: foundation, columns, beams, slabs, staircase and tanks",
    "Civil working (good-for-construction) drawings: dimensioned plans, sections, elevations, masonry and setting-out layouts",
    "Services drawings: electrical, plumbing, drainage and AC points and layouts",
    "Door and window schedule, flooring and finishes layout, false ceiling plans and specifications",
  ],
  interiors: [
    "Measurement layout of the existing space",
    "Civil layout showing the structural elements and any wall changes",
    "Furniture layout",
    "Electrical layout: points, switches and lighting fixtures, with electrical looping and switchboard drawings",
    "Plumbing layout: water supply, drainage and fixtures",
    "Wall elevations and toilet elevations, with finishes and fixtures",
    "Light fitting specifications",
    "Mood boards and material charts",
    "3D renders and views of the main spaces",
    "Bill of quantities (BOQ) format for contractor pricing",
  ],
};

export const AGREEMENT_TEMPLATES = [
  {
    id: "design_only_architecture",
    label: "Design-only agreement: architecture (we design, others build)",
    projectWord: "architectural design",
    deliverables: DELIVERABLES.architecture,
    milestones: [["Advance, on signing this Agreement", 10], ["Concept plans, 3D elevations and renders", 25], ["Sanction and structural drawings", 20], ["Working drawings and services drawings", 30], ["Finishes, specifications and final documentation", 15]],
  },
  {
    id: "design_only_interiors",
    label: "Design-only agreement: interiors (we design, others execute)",
    projectWord: "interior design",
    deliverables: DELIVERABLES.interiors,
    milestones: [["Advance, on signing this Agreement", 30], ["Mood boards and material charts", 20], ["AutoCAD layouts", 20], ["3D renders and views", 20], ["Final BOQ and documentation", 10]],
  },
];
const templateById = (id) => AGREEMENT_TEMPLATES.find((t) => t.id === id) || AGREEMENT_TEMPLATES[0];

// The numbers that protect the studio, with defaults that match the fee schedule.
const NUMBERS = { revisions: 2, extraRevision: 7500, freeVisits: 3, extraVisit: 3500, feedbackDays: 7, payDays: 7, late5Days: 7, late10Days: 15, haltDays: 30, durationMonths: 12, terminationDays: 15, abandonDays: 30, abandonNoticeDays: 15, disputeDays: 30, handoverDays: 15, consults: 2, consultMonths: 3, postDays: 3, gstRate: 18 };

export const blankAgreement = (templateId, from = {}) => {
  const t = templateById(templateId);
  return {
    template: t.id, status: "draft", date: today(), startDate: today(), endDate: addDays(today(), 365),
    title: from.title || "Design agreement",
    deliverables: t.deliverables.join("\n"),
    milestones: t.milestones.map(([l, p]) => `${l} | ${p}`).join("\n"),
    software: "SketchUp, Lumion and AutoCAD", jurisdiction: "Mangaluru",
    ...NUMBERS, retainer: "", delayComp: "", feeRupees: "", specialTerms: "",
    ...from,
  };
};

const rupee = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const fmtDay = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "");
const lines = (s) => String(s || "").split("\n").map((l) => l.trim()).filter(Boolean);

/** "Label | 30" lines into [{label, percent}] */
export const parseMilestones = (s) => lines(s).map((l) => {
  const m = l.match(/^(.*?)\s*\|\s*(\d+(?:\.\d+)?)\s*%?\s*$/);
  return m ? { label: m[1].trim(), percent: Number(m[2]) } : { label: l, percent: 0 };
});

// The fields a printed agreement can't do without; each empty one prints as a blank.
const REQUIRED = [
  ["clientName", "client's name"], ["clientAddress", "client's address"], ["propertyAddress", "property address"], ["areaSqft", "area"],
  ["feeRupees", "fee"], ["date", "date"], ["clientEmail", "client's email for notices"],
];
const COMPANY_REQUIRED = [["legalName", "studio legal name"], ["address", "studio address"], ["gstin", "GSTIN"], ["email", "studio email"]];
export const blanksIn = (a, company = {}) => [
  ...REQUIRED.filter(([k]) => !String(a[k] ?? "").trim()).map(([, l]) => l),
  ...COMPANY_REQUIRED.filter(([k]) => !String(company[k] || "").trim()).map(([, l]) => `${l} (Settings)`),
  ...(Math.round(parseMilestones(a.milestones).reduce((n, m) => n + m.percent, 0)) !== 100 ? ["payment stages that add up to 100%"] : []),
];

// ---------------------------------------------------------------------------
// The agreement text. b() prints a value, or a highlighted blank to fill in.

export const printableAgreement = (a, company = {}) => {
  const t = templateById(a.template);
  const b = (v, hint) => (String(v ?? "").trim() ? esc(v) : `<span class="blank">[${esc(hint)}]</span>`);
  const n = (k) => b(a[k] === "" || a[k] == null ? "" : a[k], k);
  const money = (v, hint) => (Number(v) > 0 ? rupee(v) : `<span class="blank">[₹ ${esc(hint)}]</span>`);
  const fee = Number(a.feeRupees) || 0;
  const gstRate = Number(a.gstRate) || 0;
  const gst = Math.round((fee * gstRate) / 100);
  const ms = parseMilestones(a.milestones);
  let allocated = 0;
  const msRows = ms.map((m, i) => {
    const amt = i === ms.length - 1 ? fee - allocated : Math.round((fee * m.percent) / 100);
    allocated += amt;
    return `<tr><td>${esc(m.label)}</td><td class="n">${m.percent}%</td><td class="n">${fee ? rupee(amt) : "–"}</td></tr>`;
  }).join("");
  const studio = b(company.legalName, "studio legal name");
  const word = t.projectWord;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Agreement · ${esc(a.clientName || a.title)}</title>
<style>
@page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:12.5px/1.6 Inter,Helvetica,Arial,sans-serif;color:#1a1a1a;margin:0;padding:24px;max-width:820px}
.top{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #380100;padding-bottom:12px;margin-bottom:16px}
.brand{display:flex;gap:12px;align-items:center}.brand img{width:48px;height:48px}.brand b{font:700 16px "Space Grotesk",Helvetica,sans-serif;letter-spacing:.04em}
h1{font:700 22px "Space Grotesk",Helvetica,sans-serif;margin:0 0 6px;text-align:center}h2{font:700 13.5px "Space Grotesk",Helvetica,sans-serif;text-transform:uppercase;letter-spacing:.05em;color:#380100;margin:20px 0 6px;break-after:avoid}
p{margin:6px 0}.muted{color:#666}ul{margin:4px 0;padding-left:20px}li{margin:2px 0}
table{width:100%;border-collapse:collapse;margin:6px 0}th{background:#f4f0ec;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em}th,td{padding:6px 9px;border-bottom:1px solid #e5e0da}.n{text-align:right;white-space:nowrap}
.blank{background:#fff3b0;padding:0 3px;border-radius:2px}.sign{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:30px}.sign div{border-top:1px solid #999;padding-top:6px;line-height:2}
@media print{body{padding:0}.noprint{display:none}.blank{background:none}h2{break-after:avoid}table,.sign{break-inside:avoid}}
</style></head><body>
<p class="noprint"><button onclick="print()" style="padding:8px 16px;font:inherit;cursor:pointer">Print / Save as PDF</button> <span class="muted">Yellow [brackets] are blanks still to fill in.</span></p>
<div class="top"><div class="brand"><img src="${location.origin}/brand/vs-mark-maroon.png" alt=""><div><b>${studio}</b><div class="muted">${b(company.address, "studio address")}</div></div></div>
<div style="text-align:right" class="muted">${company.gstin ? `GSTIN ${esc(company.gstin)}` : ""}${company.pan ? `<br>PAN ${esc(company.pan)}` : ""}</div></div>

<h1>${word === "interior design" ? "Interior Design Agreement" : "Architectural Design Agreement"} (Design Only)</h1>
<p>This ${word === "interior design" ? "Interior" : "Architectural"} Design Agreement ("Agreement") is made and entered into on ${b(fmtDay(a.date), "date")}, by and between:</p>
<p><b>${studio}</b>, having its registered office at ${b(company.address, "studio address")}, GST Registration Number ${b(company.gstin, "GSTIN")}, hereinafter referred to as the "Designer",</p>
<p>AND</p>
<p><b>${b(a.clientName, "client's name")}</b>, residing at ${b(a.clientAddress, "client's address")}${a.clientPan ? `, PAN ${esc(a.clientPan)}` : ""}, hereinafter referred to as the "Client".</p>
<p>The Designer and the Client may be individually referred to as a "Party" or collectively as the "Parties".</p>
<p>WHEREAS the Client desires to engage the Designer to provide ${word} services for the property located at ${b(a.propertyAddress, "property address")}, measuring approximately ${b(a.areaSqft, "area")} square feet (the "Project");</p>
<p>NOW, THEREFORE, in consideration of the mutual promises and covenants contained herein, the Parties agree as follows:</p>

<h2>1. Scope of work</h2>
<p><b>1.1 Deliverables.</b> The Designer agrees to provide the following deliverables as part of this Agreement:</p>
<ul>${lines(a.deliverables).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<p>3D renders and views are prepared using ${b(a.software, "software")}.</p>
<p><b>1.2 Revisions.</b> The Client is free to suggest revisions to the drawings, layouts and 3D views submitted by the Designer. The Designer will incorporate up to ${n("revisions")} revisions per deliverable as part of the agreed fee. Any revisions requested beyond this limit will incur an additional charge of ${money(a.extraRevision, "per revision")} per revision, plus GST.</p>
<p><b>1.3 Third-party contractors.</b> The contractors, electricians, plumbers, civil engineers and other execution agencies ("Third-Party Contractors") are to be appointed by the Client and the Designer jointly, based on mutual consent regarding quality and prevailing market prices. Once the designs are frozen, signed off and issued, any rework required outside the scope of work will be chargeable. The Designer shall not be responsible for supervising or managing the work of Third-Party Contractors. The Designer's role is limited to design deliverables and consultation unless separately contracted.</p>
<p><b>1.4 Usage.</b> Only the final, signed-off versions of the deliverables may be used for implementation. Earlier versions or drafts are void and may not be used, circulated or implemented by the Client or any third party.</p>
<p><b>1.5 Site visits.</b> The Designer shall conduct up to ${n("freeVisits")} site visits during the project as part of the scope of work. Additional site visits requested by the Client are chargeable at ${money(a.extraVisit, "per visit")} per visit, plus applicable taxes.</p>
<p><b>1.6 Execution.</b> The Designer shall not be liable for errors, delays or deficiencies in execution, workmanship or materials supplied by Third-Party Contractors appointed by the Client. The Designer's responsibility is limited to the accuracy and quality of the design deliverables.</p>

<h2>2. Client responsibilities</h2>
<p><b>2.1 Permissions and approvals.</b> The Client is solely responsible for obtaining all necessary permissions, including building permission from the local body (corporation, municipality or panchayat), fire safety approvals and society or association NOCs, and for paying all statutory fees. The Designer prepares the drawings for submission; obtaining approvals is outside the Designer's services.</p>
<p><b>2.2 Site facilities.</b> The Client shall ensure a clean toilet and clean drinking water are available on site for the Designer's team and all workers throughout the project.</p>
<p><b>2.3 Communication with contractors.</b> The Client agrees not to instruct contractors or workers directly on design matters; design instructions go through the Designer, to avoid misinterpretation and unauthorised changes. The Designer does not handle client funds or pay contractors or vendors; all project payments are made by the Client directly to them.</p>
<p><b>2.4 Timely feedback.</b> The Client agrees to give feedback within ${n("feedbackDays")} days of receiving each deliverable. Late feedback may extend the project timeline.</p>

<h2>3. Payment schedule</h2>
<p><b>3.1 Total fee.</b> The total professional fee for the Project is ${money(fee, "fee")}${fee ? ` plus GST at ${gstRate}% (${rupee(gst)}), a total of ${rupee(fee + gst)}` : ` plus GST at ${gstRate}%`}.</p>
<p><b>3.2 Payment stages.</b> The fee is paid in stages, each invoiced on delivery of that stage and payable within ${n("payDays")} days. GST is added to each invoice.</p>
<table><thead><tr><th>Stage</th><th class="n">Share</th><th class="n">Amount (excl. GST)</th></tr></thead><tbody>${msRows}</tbody></table>
<p><b>3.3 Late payment.</b> If a payment is not received within ${n("payDays")} days of invoicing: a late fee of 5% applies after ${n("late5Days")} days, 10% after ${n("late10Days")} days, and work will pause after ${n("haltDays")} days of non-payment unless other arrangements are agreed in writing.</p>

<h2>4. Project timeline</h2>
<p><b>4.1 Duration.</b> This Agreement is valid for ${n("durationMonths")} months, from ${b(fmtDay(a.startDate), "start date")} to ${b(fmtDay(a.endDate), "end date")}. If the Project runs beyond this period for reasons attributable to the Client, the Designer may charge a monthly retainer of ${money(a.retainer, "monthly retainer")}.${Number(a.delayComp) > 0 ? ` If the delay is caused by the Designer, the Designer will compensate the Client at ${rupee(a.delayComp)} per week for each week of delay beyond the agreed completion date.` : ""}</p>
<p><b>4.2 Pause.</b> If unforeseen circumstances (natural disasters, pandemics, government action or other events beyond the reasonable control of either Party) require it, the Parties may agree in writing to pause this Agreement for a set period. No work is done and no payments fall due during the pause.</p>

<h2>5. Termination</h2>
<p><b>5.1 Termination.</b> Either Party may end this Agreement with ${n("terminationDays")} days' written notice, during which the Parties will try to resolve the issue. Fees are payable for work completed up to the date of termination.</p>
<p><b>5.2 Abandonment.</b> Abandonment means either Party failing to meet its obligations for a continuous period of ${n("abandonDays")} days without prior written notice or valid reason (such as illness or force majeure). Before declaring abandonment, the affected Party must give ${n("abandonNoticeDays")} days' written notice, during which both Parties will make reasonable efforts to resolve the matter.</p>
<p>(a) If the Designer abandons the Project, the Designer refunds the fee paid for deliverables not yet delivered, and hands over all completed work, drawings and design files within ${n("handoverDays")} days of written notice.</p>
<p>(b) If the Client abandons the Project, the Designer keeps all payments made, and may withhold incomplete work and design files until all work completed up to that date is paid for.</p>
<p>(c) Disputes about abandonment go first to mediation or arbitration. If not resolved within ${n("disputeDays")} days of the notice period, the affected Party may proceed under this clause. Neither Party is in abandonment where delay is caused by force majeure; timelines extend accordingly.</p>

<h2>6. Intellectual property</h2>
<p><b>6.1 Ownership.</b> Copyright in all designs, drawings and documents created under this Agreement remains with the Designer. On full payment, the Client receives a licence to use them to build and maintain this Project at this site. Use elsewhere, or repeat use, needs the Designer's written consent.</p>
<p><b>6.2 Photography.</b> The Designer may photograph the completed Project and publish the images in its portfolio, unless the Client opts out in writing. The Client's name and address are not published without consent.</p>
<p><b>6.3 Use only after payment.</b> The Client may not implement, share or use any deliverable until all payments due for it have been made. Use before payment is a material breach of this Agreement.</p>

<h2>7. Site safety and cleanliness</h2>
<p>The Client is responsible for security on site. The contractor is responsible for keeping the site clean and removing debris regularly.</p>

<h2>8. Travel</h2>
<p>For projects outside the city of the Designer's office, the Client covers travel, lodging and meals for the Designer's team, including local transport, at actuals and with prior approval.</p>

<h2>9. After delivery</h2>
<p>The Designer offers up to ${n("consults")} online consultations within ${n("consultMonths")} months of final delivery, to clarify the deliverables. No warranty is given for execution, which is outside the scope of this Agreement.</p>

<h2>10. General</h2>
<p><b>10.1 Entire agreement.</b> This Agreement is the entire understanding between the Parties on its subject and replaces all prior discussions, emails and verbal promises.</p>
<p><b>10.2 Amendments.</b> No change to this Agreement is effective unless in writing and signed by both Parties.</p>
<p><b>10.3 Severability.</b> If any provision is found invalid or unenforceable, the rest of the Agreement continues in full force.</p>
<p><b>10.4 Governing law.</b> This Agreement is governed by the laws of India. The courts at ${b(a.jurisdiction, "city")} have exclusive jurisdiction.</p>
<p><b>10.5 Notices.</b> Notices must be in writing, delivered by hand, registered post or email. To the Designer: ${b(company.email, "studio email")}. To the Client: ${b(a.clientEmail, "client's email")}. Notices are received on delivery by hand, ${n("postDays")} days after posting by registered post, or on the day an email is sent with no bounce-back.</p>
<p><b>10.6 Waiver, assignment and counterparts.</b> Not enforcing a provision does not waive it. Neither Party may assign this Agreement without the other's written consent, except on a merger or sale of the business. This Agreement may be signed in counterparts; electronic and scanned signatures are valid.</p>
${lines(a.specialTerms).length ? `<h2>11. Special terms</h2><ul>${lines(a.specialTerms).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}

<p style="margin-top:22px">IN WITNESS WHEREOF, the Parties have signed this Agreement on the date first written above.</p>
<div class="sign"><div><b>Designer</b>: ${studio}<br>Name:<br>Signature:<br>Date:</div><div><b>Client</b>: ${b(a.clientName, "client's name")}<br>Name:<br>Signature:<br>Date:</div></div>
</body></html>`;
};

const openPrint = (a) => {
  const w = window.open("", "_blank");
  if (!w) { toast("Allow pop-ups to open the printable agreement.", { error: true }); return; }
  w.document.write(printableAgreement(a, data.settings.company || {}));
  w.document.close();
};

// ---------------------------------------------------------------------------
// Editor

const NUM_FIELDS = [
  ["revisions", "Revisions per deliverable"], ["extraRevision", "Extra revision (₹ each)"], ["freeVisits", "Site visits included"], ["extraVisit", "Extra site visit (₹ each)"],
  ["feedbackDays", "Client feedback within (days)"], ["payDays", "Invoices payable within (days)"], ["late5Days", "5% late fee after (days)"], ["late10Days", "10% late fee after (days)"],
  ["haltDays", "Work pauses after (days unpaid)"], ["durationMonths", "Agreement valid (months)"], ["retainer", "Monthly retainer after that (₹)"], ["delayComp", "Our delay compensation (₹/week, optional)"],
  ["terminationDays", "Termination notice (days)"], ["abandonDays", "Abandonment after (days)"], ["abandonNoticeDays", "Abandonment notice (days)"], ["disputeDays", "Dispute resolution window (days)"],
  ["handoverDays", "Hand over files within (days)"], ["consults", "Online consultations after delivery"], ["consultMonths", "…within (months)"], ["postDays", "Registered post received after (days)"],
  ["gstRate", "GST (%)"],
];

export const openAgreement = (id, defaults = {}) => {
  const existing = id ? data.agreements.find((a) => a.id === id) : null;
  const a = existing ? JSON.parse(JSON.stringify(existing)) : blankAgreement(defaults.template, defaults);
  const clientOptions = data.clients.map((c) => ({ id: c.id, label: c.company ? `${c.name} · ${c.company}` : c.name }));
  const leadOptions = data.leads.map((l) => ({ id: l.id, label: `${l.company}${l.contactName ? ` · ${l.contactName}` : ""}` }));

  openDrawer({
    title: existing ? existing.title : "New agreement",
    subtitle: existing ? esc(statusOf(existing).label) : "Fill the details; the wording comes from the template. Studio details come from Settings.",
    before: `<details class="panel small" style="margin-bottom:12px"><summary><b>Adapted from the BOD design-only agreement</b> (what changed)</summary><ul>${ADAPTED.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p class="muted">Have your lawyer glance at these changes once.</p></details>`,
    spec: [
      { key: "title", label: "Agreement title", type: "text", required: true },
      { key: "template", label: "Template", type: "select", options: AGREEMENT_TEMPLATES.map((t) => ({ id: t.id, label: t.label })), half: true },
      { key: "status", label: "Status", type: "select", options: AGREEMENT_STATUS, half: true },
      { key: "clientId", label: "Client", type: "select", options: clientOptions, blank: "–", half: true },
      { key: "leadId", label: "CRM lead", type: "select", options: leadOptions, blank: "–", half: true },
      { key: "clientName", label: "Client's name (as on the agreement)", type: "text", half: true },
      { key: "clientPan", label: "Client's PAN (optional)", type: "text", half: true },
      { key: "clientAddress", label: "Client's address", type: "textarea", rows: 2 },
      { key: "clientEmail", label: "Client's email for notices", type: "text", half: true },
      { key: "areaSqft", label: "Area (sq.ft)", type: "number", half: true },
      { key: "propertyAddress", label: "Property (site) address", type: "textarea", rows: 2 },
      { key: "date", label: "Agreement date", type: "date", half: true },
      { key: "jurisdiction", label: "Courts at (city)", type: "text", half: true },
      { key: "startDate", label: "Start date", type: "date", half: true },
      { key: "endDate", label: "End date", type: "date", half: true },
      { key: "feeRupees", label: "Professional fee (₹, excl. GST)", type: "number", half: true },
      { key: "software", label: "3D software named", type: "text", half: true },
      { key: "deliverables", label: "Deliverables (one per line)", type: "textarea", rows: 8 },
      { key: "milestones", label: "Payment stages (one per line: stage | percent)", type: "textarea", rows: 6 },
      ...NUM_FIELDS.map(([key, label]) => ({ key, label, type: "number", half: true })),
      { key: "specialTerms", label: "Special terms for this project (one per line, optional)", type: "textarea", rows: 3 },
    ],
    values: a,
    after: `<p class="small muted" data-agreement-check></p>`,
    bind: (root) => {
      const check = $("[data-agreement-check]", root);
      const val = (k) => ($(`[data-key="${k}"]`, root) || {}).value;
      const refresh = () => {
        const ms = parseMilestones(val("milestones"));
        const sum = Math.round(ms.reduce((n, m) => n + m.percent, 0) * 10) / 10;
        check.textContent = `Payment stages add up to ${sum}%${sum === 100 ? "." : ". They should add up to 100%."}`;
        check.style.color = sum === 100 ? "" : "#b42318";
      };
      root.addEventListener("input", refresh);
      refresh();
      const fill = (k, v) => { const el = $(`[data-key="${k}"]`, root); if (el && v && !el.value) el.value = v; };
      $('[data-key="clientId"]', root)?.addEventListener("change", (e) => {
        const c = clientById(e.target.value);
        if (c) { fill("clientName", c.name); fill("clientEmail", c.email); fill("clientAddress", c.address); }
      });
      $('[data-key="leadId"]', root)?.addEventListener("change", (e) => {
        const l = data.leads.find((x) => x.id === e.target.value);
        if (l) { fill("clientName", l.contactName || l.company); fill("clientEmail", l.email); fill("propertyAddress", l.city); }
      });
      $('[data-key="template"]', root)?.addEventListener("change", (e) => {
        const t = templateById(e.target.value);
        const del = $('[data-key="deliverables"]', root);
        const ms = $('[data-key="milestones"]', root);
        if (del) del.value = t.deliverables.join("\n");
        if (ms) ms.value = t.milestones.map(([l, p]) => `${l} | ${p}`).join("\n");
        refresh();
      });
    },
    saveLabel: existing ? "Save changes" : "Create agreement",
    onSave: (out) => {
      const agreement = { ...(existing || { id: uid("ag_") }), ...out };
      if (agreement.status === "sent" && !agreement.sentAt) agreement.sentAt = today();
      if (agreement.status === "signed" && !agreement.signedAt) agreement.signedAt = today();
      put("agreements", agreement);
      if (!existing) note(`drafted agreement ${agreement.title}`, { type: "agreement", id: agreement.id });
      app.render();
    },
    onDelete: existing && existing.status !== "signed" ? () => { del("agreements", existing.id); app.render(); } : null,
    deleteLabel: "Delete",
  });
};

// From an accepted proposal: client, fee and payment stages carry over.
export const agreementFromProposal = (p) => {
  const level = (p.levels || []).find((l) => l.name === p.acceptedLevel) || (p.levels || []).find((l) => Number(l.feeRupees) > 0);
  const client = clientById(p.clientId);
  const lead = p.leadId ? data.leads.find((l) => l.id === p.leadId) : null;
  const template = /interior/.test(p.template || "") ? "design_only_interiors" : "design_only_architecture";
  const sched = level ? paymentSchedule(p, level) : [];
  openAgreement(null, {
    template,
    title: `Design agreement: ${p.clientName || (client && client.name) || "client"}`,
    proposalId: p.id, clientId: p.clientId || "", leadId: p.leadId || "",
    clientName: p.clientName || (client && client.name) || "",
    clientEmail: (client && client.email) || (lead && lead.email) || "",
    clientAddress: (client && client.address) || "",
    propertyAddress: p.siteLocation || "",
    feeRupees: level ? Number(level.feeRupees) || "" : "",
    ...(sched.length ? { milestones: sched.map((r, i) => `${i === 0 ? `${r.stage.name} (advance, on signing)` : r.stage.name} | ${r.percent}`).join("\n") } : {}),
    ...(sched.length ? { deliverables: sched.flatMap((r) => lines(r.stage.deliverables)).join("\n") } : {}),
  });
};

// ---------------------------------------------------------------------------
// Client quote pages (/quote/<name>/) and their online bookings

let quoteCache = null;
let quoteCacheAt = 0;
// Re-renders reuse the list; reopening the page after a minute fetches new bookings.
const loadQuotes = async () => {
  if (quoteCache && Date.now() - quoteCacheAt < 60e3) return quoteCache;
  const index = await (await fetch("/quote/index.json", { cache: "no-cache" })).json();
  const pages = await Promise.all((index.quotes || []).map(async (q) => {
    try {
      const cfg = await (await fetch(`/quote/${encodeURIComponent(q.slug)}/quote.json`, { cache: "no-cache" })).json();
      return { ...q, ref: cfg.ref, until: cfg.booking && cfg.booking.until, discount: cfg.booking && cfg.booking.discount };
    } catch { return { ...q, missing: true }; }
  }));
  let bookings = [];
  try { bookings = (await studioApi({ action: "quotes.bookings" })).bookings || []; } catch { /* older server: no bookings list */ }
  quoteCache = { pages, bookings };
  quoteCacheAt = Date.now();
  return quoteCache;
};

const BOOKING_TONE = { paid: "ok", awaiting_payment: "warn", failed: "bad" };

const drawQuotes = async (box) => {
  box.innerHTML = '<p class="muted">Loading quote pages…</p>';
  try {
    const { pages, bookings } = await loadQuotes();
    const todayIso = today();
    box.innerHTML = `<table class="table"><thead><tr><th>Quote page</th><th>Ref</th><th>Sent</th><th>Early-booking offer</th><th>Bookings</th><th></th></tr></thead><tbody>${pages.map((q) => {
      const mine = bookings.filter((bk) => bk.quote === q.slug);
      const paid = mine.filter((bk) => bk.status === "paid");
      const offer = q.until ? `${Math.round((q.discount || 0) * 100)}% until ${fmtDate(q.until, { year: true })}${q.until < todayIso ? " (ended)" : ""}` : "–";
      return `<tr><td><b>${esc(q.title || q.slug)}</b>${q.client ? `<div class="small muted">${esc(q.client)}</div>` : ""}</td><td class="small">${esc(q.ref || "")}</td><td class="small">${q.sentOn ? fmtDate(q.sentOn, { year: true }) : "–"}</td><td class="small">${esc(offer)}</td>
        <td class="small">${mine.length ? mine.map((bk) => `${pill(bk.status === "paid" ? "Paid" : bk.status === "awaiting_payment" ? "Started" : bk.status, BOOKING_TONE[bk.status] || "mute")} ${esc(bk.name)} · ${esc(bk.package || "")} · ${rupee(bk.advanceTotal)}`).join("<br>") : '<span class="muted">None yet</span>'}${paid.length ? `<div class="muted">${paid.length} paid</div>` : ""}</td>
        <td>${leadForQuote(q.slug) ? `<button class="btn small ghost" data-quote-lead="${esc(leadForQuote(q.slug).id)}">${icon("users", 14)} CRM lead</button> ` : ""}<a class="btn small ghost" href="/quote/${encodeURIComponent(q.slug)}/" target="_blank" rel="noopener">${icon("globe", 14)} Open</a> <button class="btn small ghost" data-copy="${esc(location.origin)}/quote/${esc(q.slug)}/">Copy link</button></td></tr>`;
    }).join("")}</tbody></table>
    <p class="small muted">Quote pages are frozen at the rates they were sent with. To add one, ask Claude to create a quote page for the client; it appears here once published, with its own lead in the CRM.</p>`;
  } catch {
    box.innerHTML = '<p class="muted">The quote pages couldn\'t be loaded. Check your connection and reopen this page.</p>';
  }
};

// ---------------------------------------------------------------------------
// Page

const ui = { status: "" };

export const renderAgreements = (view) => {
  const company = data.settings.company || {};
  const rows = () => (data.agreements || []).filter((a) => !ui.status || a.status === ui.status).sort((x, y) => (y.date || "").localeCompare(x.date || ""));
  const all = data.agreements || [];
  const root = mount(view, `
    <div class="page-head"><div><h1>Contracts &amp; quotes</h1><p>Client agreements from the studio's standard contract, and the client quote pages with their online bookings.</p></div>
      <div class="head-actions"><button class="btn primary" data-new>${icon("plus", 16)} New agreement</button></div></div>
    <div class="kpis">
      <div class="kpi"><span class="k">Awaiting signature</span><b>${all.filter((a) => a.status === "sent").length}</b><span class="small muted">sent, not yet signed</span></div>
      <div class="kpi"><span class="k">Signed</span><b>${all.filter((a) => a.status === "signed").length}</b><span class="small muted">all time</span></div>
      <div class="kpi"><span class="k">Drafts</span><b>${all.filter((a) => a.status === "draft").length}</b><span class="small muted">to finish and send</span></div>
    </div>
    <div class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h2>Agreements</h2><select data-status aria-label="Status">${optionsHTML(AGREEMENT_STATUS, ui.status, { blank: "All statuses" })}</select></div>
      <p class="small muted">Design-only agreement (we design, someone else builds): get it signed before the first 3D. Set the numbers that protect you: revisions per deliverable, site visits included, payment stages and the charge for anything extra.</p>
      <div data-body></div></div>
    ${changesPanelHTML()}
    <div class="panel"><h2>Client quote pages</h2><div data-quotes></div></div>`);
  const body = $("[data-body]", root);
  const draw = () => {
    const list = rows();
    body.innerHTML = list.length ? `<table class="table"><thead><tr><th>Agreement</th><th>Client</th><th>Date</th><th>Fee</th><th>Status</th><th></th></tr></thead><tbody>${list.map((a) => {
      const st = statusOf(a);
      const blanks = blanksIn(a, company);
      return `<tr class="clickable" data-agreement="${a.id}"><td><b>${esc(a.title)}</b><div class="small muted">${esc(templateById(a.template).label.split(":")[1] || "")}</div></td><td>${esc(a.clientName || "")}</td><td>${fmtDate(a.date, { year: true })}</td>
        <td>${Number(a.feeRupees) > 0 ? `${rupee(a.feeRupees)} + GST` : '<span class="muted">–</span>'}</td>
        <td>${pill(st.label, st.tone)}${blanks.length && a.status === "draft" ? `<div class="small muted" title="${esc(blanks.join(", "))}">${blanks.length} blank${blanks.length > 1 ? "s" : ""} to fill</div>` : ""}</td>
        <td><button class="icon-btn" data-menu="${a.id}" aria-label="Actions">${icon("more", 16)}</button></td></tr>`;
    }).join("")}</tbody></table>`
      : emptyState({ iconName: "file", title: "No agreements yet", text: "Start one from an accepted proposal, so the client, fee and payment stages carry over, or from the blank template." });
  };
  draw();
  drawQuotes($("[data-quotes]", root));
  syncQuoteLeads();

  root.addEventListener("change", (e) => { if (e.target.matches("[data-status]")) { ui.status = e.target.value; draw(); } });
  root.addEventListener("click", async (e) => {
    const t = e.target;
    const ql = t.closest("[data-quote-lead]");
    if (ql) { const { openLead } = await import("./crm.js"); openLead(ql.dataset.quoteLead); return; }
    const copy = t.closest("[data-copy]");
    if (copy) { try { await navigator.clipboard.writeText(copy.dataset.copy); toast("Link copied."); } catch { toast(copy.dataset.copy); } return; }
    if (handleChangeClick(e)) return;
    if (t.closest("[data-new]")) {
      const accepted = data.proposals.filter((p) => p.status === "accepted");
      return openMenu(t.closest("[data-new]"), [
        ...accepted.slice(0, 10).map((p) => ({ label: `From proposal: ${p.title}`, onClick: () => agreementFromProposal(p) })),
        ...(accepted.length ? ["-"] : []),
        ...AGREEMENT_TEMPLATES.map((tp) => ({ label: `Blank: ${tp.label.split(":")[1].trim()}`, onClick: () => openAgreement(null, { template: tp.id }) })),
      ]);
    }
    const menu = t.closest("[data-menu]");
    if (menu) {
      const a = data.agreements.find((x) => x.id === menu.dataset.menu);
      const set = (patch, msg) => { put("agreements", { ...a, ...patch }); if (msg) toast(msg); app.render(); };
      const items = [{ label: "Open / edit", onClick: () => openAgreement(a.id) }, { label: "Print or save as PDF", onClick: () => openPrint(a) }];
      if (a.status === "draft") items.push({ label: "Mark as sent for signature", onClick: () => { const blanks = blanksIn(a, company); if (blanks.length) { toast(`Fill these first: ${blanks.join(", ")}.`, { error: true }); return; } set({ status: "sent", sentAt: today() }, "Marked as sent."); } });
      if (["draft", "sent"].includes(a.status)) items.push({ label: "Mark as signed", onClick: () => set({ status: "signed", signedAt: today() }, "Signed. Raise the advance invoice from Billing.") });
      if (a.status !== "cancelled") items.push({ label: "Cancel", onClick: () => set({ status: "cancelled" }) });
      if (a.proposalId) items.push("-", { label: "Open proposal", onClick: () => { location.hash = "#/proposals"; } });
      return openMenu(menu, items);
    }
    const row = t.closest("[data-agreement]");
    if (row) openAgreement(row.dataset.agreement);
  });
};
