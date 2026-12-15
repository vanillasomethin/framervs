// Resources: the two outside guides the studio works from (links only, never
// copies), and a "magic number" tool that applies the playbook's method to the
// studio's own CRM and proposals: revenue goal -> projects -> enquiries a month,
// and which of the three levers (enquiries, conversion, average fee) is furthest
// from healthy. Wording and figures here are our own working of the method.

import { app, toast } from "../core.js";
import { data, today, addDays, saveSettings } from "./data.js";
import { icon, esc, mount, pill } from "./ui.js";

const RATE_SHEET = {
  title: "Master Rate Sheet 2026 (Excel template)",
  by: "Eazy Dezyn",
  text: "An Excel rate-sheet template: material rates, labour, manual allowances, overhead and profit give a finished rate per unit. The same structure runs in Rates in this admin.",
  links: [
    ["Download template and sample (Drive)", "https://drive.google.com/file/d/1KHTB640sEwZgatSiUBjqO-MEqHY2cMwh/view?usp=sharing"],
    ["User guide (always the latest)", "https://docs.google.com/document/d/e/2PACX-1vT8qohP7l1-R9PhYC_XsK23-PoSez4IR3S_SbaUF8ukC_WMon04DZ1Goqx985eSEgawK_OHz4MuFv8n/pub"],
  ],
  inApp: [["Open Rates", "#/rates"]],
};
const PLAYBOOK = {
  title: "Business of Design: Marketing Mission Playbook (55 pages)",
  by: "Eazy Dezyn",
  text: "Mission 1: find your magic number (enquiries needed a month), the 3 levers of revenue, a tracker and a 20-minute monthly habit. Mission 2: find your WHO (the one kind of client you market to). The PDF is the publisher's; keep a link to your copy here rather than a second copy of it.",
  inApp: [["Studio health", "#/health"], ["CRM", "#/crm"]],
};

const CHEAP = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString("en-IN")}`);
const HEALTHY = { convLow: 0.2, convHigh: 0.3, convNewLow: 0.1 };

// The 6 steps. Projects and enquiries are rounded UP: 3.2 projects means 4.
export const magicNumber = ({ goal, fee, conversion }) => {
  const g = Number(goal), f = Number(fee), c = Number(conversion);
  if (!(g > 0) || !(f > 0) || !(c > 0) || c > 1) return null;
  const projects = Math.ceil(g / f);
  const perYear = Math.ceil(projects / c);
  return { projects, perYear, perMonth: Math.ceil(perYear / 12) };
};

const ownNumbers = (days = 180) => {
  const since = addDays(today(), -days);
  const leads = data.leads.filter((l) => (l.createdAt || "").slice(0, 10) >= since);
  const decided = leads.filter((l) => ["won", "lost"].includes(l.stage));
  const won = leads.filter((l) => l.stage === "won").length;
  const fees = data.proposals.filter((p) => p.status === "accepted").map((p) => Number(((p.levels || []).find((l) => l.name === p.acceptedLevel) || {}).feeRupees) || 0).filter((n) => n > 0);
  const sources = new Map();
  for (const l of leads) {
    const s = sources.get(l.source || "Unknown") || { n: 0, won: 0 };
    s.n += 1;
    if (l.stage === "won") s.won += 1;
    sources.set(l.source || "Unknown", s);
  }
  return {
    days,
    perMonth: leads.length / (days / 30),
    conversion: decided.length >= 5 ? won / decided.length : null,
    decided: decided.length,
    avgFee: fees.length ? fees.reduce((t, n) => t + n, 0) / fees.length : null,
    feeCount: fees.length,
    sources: [...sources.entries()].sort((a, b) => b[1].n - a[1].n),
  };
};

const stuck = (own, magic) => {
  const out = [];
  if (magic && own.perMonth < magic.perMonth) out.push(["Enquiries", `${own.perMonth.toFixed(1)} a month against the ${magic.perMonth} needed. Pull this first: know who you serve and show up where they are (Mission 2).`]);
  if (own.conversion !== null && own.conversion < HEALTHY.convLow) out.push(["Conversion", `${Math.round(own.conversion * 100)}% of decided enquiries sign. Under 20% once established points at price, the first call, or the kind of enquiry you attract. Fix before spending more on ads.`]);
  if (own.conversion !== null && own.conversion > HEALTHY.convHigh) out.push(["Fee", `${Math.round(own.conversion * 100)}% signing is above 30%: possibly too cheap or saying yes to everyone. Test a higher fee.`]);
  return out;
};


// The 12-step route from first enquiry to after handover, each step pointing at
// the admin page where it is done.
const ROADMAP = [
  ["First enquiry", "Log it the day it arrives, with its source.", "#/crm", "CRM"],
  ["Qualifying call", "Serious client or time-waster? Ask location, site status, budget, timeline, who decides.", "#/crm", "CRM"],
  ["Site visit and brief", "What the family really wants.", "#/sites", "Site management"],
  ["Block estimate", "In the 1st meeting, in about 10 minutes.", "/estimator/", "Estimator"],
  ["Proposal, presented", "Presented live, never sent as a PDF first.", "#/proposals", "Proposals"],
  ["Contract and 10% token", "Now they are your client.", "#/contracts", "Contracts and quotes"],
  ["Design sign-off", "Every change on paper.", "#/projects", "Projects"],
  ["BOQ and material freeze", "Budget locked before site starts.", "#/rates", "Rates"],
  ["Site execution", "5-stage quality check.", "#/sites", "Site management"],
  ["Handover kit", "10 items, 1 clean handover.", "#/projects", "Projects"],
  ["Final payment", "Collected on time.", "#/billing", "Billing"],
  ["After handover", "Warranty, AMC, 2 referrals.", "#/clients", "Clients"],
];

const g = () => ({ goal: "", fee: "", conversion: "", ...(data.settings.magic || {}) });
const links = (list = []) => list.map(([label, href]) => (href.startsWith("#") && !href.startsWith("#/") ? `<a class="btn small ghost" href="${href}">${esc(label)}</a>` : `<a class="btn small ghost" href="${esc(href)}" ${href.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""}>${icon("file", 14)} ${esc(label)}</a>`)).join(" ");

export const renderResources = (view) => {
  const m = g();
  const own = ownNumbers();
  const useFee = m.fee || (own.avgFee ? Math.round(own.avgFee) : "");
  const useConv = m.conversion || (own.conversion !== null ? Math.round(own.conversion * 100) : "");
  const result = magicNumber({ goal: m.goal, fee: useFee, conversion: (Number(useConv) || 0) / 100 });
  const card = (r, extra = "") => `<div class="panel"><div class="panel-row"><h2 class="panel-title">${esc(r.title)}</h2><span class="grow"></span>${pill(r.by, "")}</div><p class="small muted">${esc(r.text)}</p><div class="panel-actions">${links(r.links)} ${links(r.inApp)}</div>${extra}</div>`;
  const warnings = stuck(own, result);

  const root = mount(view, `
    <div class="page-head"><div><h1>Resources</h1><p>Guides the studio works from, and the magic-number tool that puts the playbook's method on your own numbers.</p></div></div>
    ${card(PLAYBOOK, `<label class="field"><span class="lbl">Link to our copy of the playbook <em>(Drive or file link)</em></span><input type="url" data-playbook value="${esc((data.settings.resources || {}).playbookUrl || "")}" placeholder="https://"></label>${(data.settings.resources || {}).playbookUrl ? `<p class="small"><a href="${esc(data.settings.resources.playbookUrl)}" target="_blank" rel="noopener noreferrer">Open playbook</a></p>` : ""}`)}
    ${card(RATE_SHEET)}
    <div class="panel"><h2 class="panel-title">The roadmap: first enquiry to after handover</h2>
      <p class="small muted">The 12 steps every project follows, each with the page where it is done.</p>
      <div class="mini-list">${ROADMAP.map(([t, d, href, where], i) => `<div class="mini"><span class="pill">${i + 1}</span><span><b>${esc(t)}</b> <span class="small muted block">${esc(d)}</span></span><a class="btn small ghost" href="${esc(href)}">${esc(where)}</a></div>`).join("")}</div>
    </div>
    <div class="panel" id="magic"><h2 class="panel-title">Magic number: enquiries you need a month</h2>
      <p class="small muted">Revenue goal ÷ average fee = projects (rounded up). Projects ÷ conversion = enquiries a year. ÷ 12 = enquiries a month (rounded up). Fees without GST. For turnkey work use your design fee plus margin, not the contract value.</p>
      <div class="form-grid">
        <label class="field half"><span class="lbl">Revenue goal for the year (₹)</span><input type="number" min="0" step="any" data-m="goal" value="${esc(m.goal)}"></label>
        <label class="field half"><span class="lbl">Average fee (₹) <em>${own.avgFee && !m.fee ? `from ${own.feeCount} accepted proposals` : ""}</em></span><input type="number" min="0" step="any" data-m="fee" value="${esc(useFee)}"></label>
        <label class="field half"><span class="lbl">Conversion (%) <em>${own.conversion !== null && !m.conversion ? `from ${own.decided} decided leads` : "guess 10 to 20 if you have never tracked it"}</em></span><input type="number" min="1" max="100" step="any" data-m="conversion" value="${esc(useConv)}"></label>
      </div>
      ${result ? `<div class="kpis"><div class="kpi"><span class="k">Projects a year</span><b>${result.projects}</b></div><div class="kpi"><span class="k">Enquiries a year</span><b>${result.perYear}</b></div><div class="kpi ${own.perMonth < result.perMonth ? "warn" : ""}"><span class="k">Enquiries a month</span><b>${result.perMonth}</b><span class="small muted">you get ${own.perMonth.toFixed(1)} (last ${own.days} days)</span></div></div><p class="small muted">${CHEAP(Number(m.goal))} at ${CHEAP(Number(useFee))} a project. Redo this every 3 months, or when fee, services or goal change.</p>` : '<p class="small muted">Enter a goal, fee and conversion to see the number.</p>'}
      <h3 class="subhead">Which lever is stuck</h3>
      <p class="small muted">Revenue = enquiries × conversion × average fee. Pull the one furthest from healthy (conversion 20 to 30%, fee growing about 10% a year, enquiries at or above the magic number every month, not just good ones).</p>
      ${warnings.length ? `<div class="mini-list">${warnings.map(([t, s]) => `<div class="mini"><span><b>${esc(t)}</b> <span class="small muted block">${esc(s)}</span></span></div>`).join("")}</div>` : '<p class="small muted">No lever flagged yet. Add your goal above, and log enquiries with a source and outcome in the CRM.</p>'}
      <h3 class="subhead">Where enquiries come from, and which sign</h3>
      ${own.sources.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Source</th><th class="num">Enquiries</th><th class="num">Signed</th></tr></thead><tbody>${own.sources.map(([s, x]) => `<tr><td>${esc(s)}</td><td class="num">${x.n}</td><td class="num">${x.won}</td></tr>`).join("")}</tbody></table></div><p class="small muted">Give more of your week to the source that signs, not the one that only enquires.</p>` : '<p class="small muted">No enquiries in the CRM in this period.</p>'}
    </div>`);

  root.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.m) {
      saveSettings({ magic: { ...g(), [el.dataset.m]: el.value === "" ? "" : Number(el.value) } });
      app.render({ keepScroll: true });
    }
    if (el.dataset.playbook !== undefined) {
      const v = el.value.trim();
      if (v && !/^https:\/\//i.test(v)) return toast("Use a link starting with https://");
      saveSettings({ resources: { ...(data.settings.resources || {}), playbookUrl: v } });
      toast("Saved.");
      app.render({ keepScroll: true });
    }
  });
};
