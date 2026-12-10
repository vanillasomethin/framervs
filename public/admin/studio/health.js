// Studio health: the business side of the studio on one page, in the order a
// project runs (marketing -> sales -> finance -> operations -> growth), worked
// out from the studio's own records wherever they can answer:
//   - backward math: from the projects wanted per month back to the enquiries
//     needed per week, using the studio's own conversion ratios
//   - where enquiries come from, and which sources sign
//   - the rules that save deals, checked live (same-day reply, qualify before
//     travelling, no work on a verbal yes)
//   - the studio's own budget in 5 buckets -> revenue and projects needed
//   - a 12-question health check, scored, with the pillar to fix first

import { app, toast } from "../core.js";
import { data, today, addDays, saveSettings, activeProjects } from "./data.js";
import { icon, esc, pill, mount } from "./ui.js";
import { materialRow, labourRow, rateSettings } from "./rate-engine.js";
import { gateSummary } from "./gates.js";

const EXAMPLE = { callRate: 1 / 3, proposalRate: 1 / 2, closeRate: 1 / 3 };
const MIN_SAMPLE = 5;
const CALL_TYPES = ["call", "meeting", "discovery_call", "site"];
const rupees = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString("en-IN")}`);
const pct = (r) => (r === null ? "–" : `${Math.round(r * 100)}%`);

const growth = () => ({ projectsPerMonth: 2, niche: "", budget: {}, ...(data.settings.growth || {}) });
const health = () => ({ answers: {}, ...(data.settings.health || {}) });

// --- the studio's own numbers ------------------------------------------------

const funnel = (days = 180) => {
  const since = addDays(today(), -days);
  const leads = data.leads.filter((l) => (l.createdAt || "").slice(0, 10) >= since);
  const called = leads.filter((l) => (l.activities || []).some((a) => CALL_TYPES.includes(a.type)) || ["pitched", "negotiating", "won"].includes(l.stage));
  const proposals = data.proposals.filter((p) => p.sentAt && p.sentAt >= since);
  const won = data.proposals.filter((p) => p.status === "accepted" && (p.acceptedAt || p.sentAt || "") >= since);
  const ratio = (a, b) => (b >= MIN_SAMPLE ? a / b : null);
  return {
    days,
    enquiries: leads.length,
    calls: called.length,
    proposals: proposals.length,
    won: won.length,
    callRate: ratio(called.length, leads.length),
    proposalRate: ratio(proposals.length, called.length),
    closeRate: ratio(won.length, proposals.length),
    leads,
  };
};

const backwardMath = (target, f) => {
  const close = f.closeRate || EXAMPLE.closeRate;
  const prop = f.proposalRate || EXAMPLE.proposalRate;
  const call = f.callRate || EXAMPLE.callRate;
  const proposals = target / close;
  const calls = proposals / prop;
  const enquiries = calls / call;
  return { proposals, calls, enquiries, perWeek: enquiries / 4.33, own: { close: Boolean(f.closeRate), prop: Boolean(f.proposalRate), call: Boolean(f.callRate) } };
};

const firstReplyAt = (l) => (l.activities || []).filter((a) => a.by !== "Website").map((a) => a.at).sort()[0] || "";
const QUAL = [["city", "location"], ["propertyStatus", "possession / site status"], ["budgetRange", "rough budget"], ["timeline", "timeline"], ["decisionMakers", "who decides"]];

const salesRules = () => {
  const since = addDays(today(), -90);
  const web = data.leads.filter((l) => l.webEnquiry && (l.createdAt || "").slice(0, 10) >= since);
  const replied = web.filter((l) => firstReplyAt(l));
  const sameDay = replied.filter((l) => firstReplyAt(l).slice(0, 10) === (l.createdAt || "").slice(0, 10));
  const within24 = replied.filter((l) => new Date(firstReplyAt(l)) - new Date(l.createdAt) <= 864e5);
  const visited = data.leads.filter((l) => (l.activities || []).some((a) => a.type === "site") && (l.createdAt || "").slice(0, 10) >= addDays(today(), -180));
  const unqualified = visited.map((l) => ({ l, missing: QUAL.filter(([k]) => !String(l[k] || "").trim()).map(([, label]) => label) })).filter((x) => x.missing.length);
  const signed = new Set((data.agreements || []).filter((a) => a.status === "signed").map((a) => a.clientId).filter(Boolean));
  const verbal = activeProjects().filter((p) => {
    if (p.gates && p.gates.advance) return false;
    const c = data.clients.find((x) => x.id === p.clientId);
    const checks = (c && c.checks) || {};
    const agreed = checks.agreement_signed || signed.has(p.clientId);
    return !(agreed && checks.advance_paid);
  });
  return { web, sameDay, within24, unqualified, visited, verbal };
};

const rateBookState = () => {
  const s = rateSettings(data.settings.rateBook || {});
  const rows = [...data.rateMaterials.map((m) => materialRow(m, s, today())), ...data.rateLabour.map((l) => labourRow(l, s, today()))];
  const old = rows.filter((r) => /old rate/.test(r.check.msg)).length;
  const fromBills = data.rateLibrary.filter((r) => /bill/i.test(r.source || "")).length + data.rateMaterials.filter((m) => /bill/i.test(m.source || "")).length;
  return { count: rows.length, library: data.rateLibrary.length, old, fromBills };
};

// --- the 12 questions --------------------------------------------------------

const PILLARS = { marketing: "Marketing", sales: "Sales", finance: "Finance", operations: "Operations", growth: "People, R&D" };
const FIX_FIRST = [
  ["marketing", "Not enough enquiries coming in?"],
  ["sales", "Enquiries come, but few sign?"],
  ["finance", "Projects sign, but no money is left?"],
  ["operations", "Sites run late or over budget?"],
  ["growth", "Doing every single thing yourself?"],
];

const questions = (ctx) => {
  const { g, f, rules, rb, gates } = ctx;
  const proposalsStaged = data.proposals.filter((p) => p.status === "accepted");
  return [
    { id: "niche", pillar: "marketing", text: "I can say my niche in one line.", auto: g.niche ? true : null, evidence: g.niche ? `“${g.niche}”` : "Write it in the box above the backward math." },
    { id: "target", pillar: "marketing", text: "I know how many enquiries I need a month.", auto: Number(g.projectsPerMonth) > 0 ? true : null, evidence: `${Math.ceil(backwardMath(Number(g.projectsPerMonth) || 0, f).enquiries)} a month for ${g.projectsPerMonth} projects` },
    { id: "tracker", pillar: "marketing", text: "Every enquiry sits in one tracker.", auto: null, evidence: `${f.enquiries} enquiries in the CRM in the last ${f.days} days. Tick it if none live only in WhatsApp or a notebook.` },
    { id: "live", pillar: "sales", text: "I present my price live, never as a PDF first.", auto: null, evidence: "Price is step 7, not step 1: solution first, then the investment, then send the PDF." },
    { id: "signed", pillar: "sales", text: "Nothing starts without a signed agreement and advance.", auto: activeProjects().length ? rules.verbal.length === 0 : null, evidence: rules.verbal.length ? `${rules.verbal.length} live project(s) without a signed agreement and advance on record: ${rules.verbal.slice(0, 3).map((p) => p.name).join(", ")}` : "Every live project has both on record." },
    { id: "ballpark", pillar: "sales", text: "I can give a ballpark figure in the 1st meeting.", auto: null, evidence: "The public estimator and the fee schedule give a range in minutes." },
    { id: "ownrates", pillar: "finance", text: "My rates come from my own past projects.", auto: rb.count >= 10 ? rb.old / rb.count < 0.25 : null, evidence: rb.count ? `${rb.count} rates in the rate book, ${rb.old} old, ${rb.fromBills} from actual bills.` : "The rate book is empty." },
    { id: "staged", pillar: "finance", text: "Every payment is tied to a stage.", auto: proposalsStaged.length || (data.agreements || []).length ? true : null, evidence: "Proposals and agreements split the fee by stage; collect before a stage starts." },
    { id: "salary", pillar: "finance", text: "I pay myself a fixed salary.", auto: null, evidence: "Profit is what's left after your salary, not your salary." },
    { id: "signoff", pillar: "operations", text: "The client signs off the design before site starts.", auto: gates.onSite.length ? gates.startedWithoutSignoff.length === 0 : null, evidence: gates.onSite.length ? `${gates.onSite.length - gates.startedWithoutSignoff.length} of ${gates.onSite.length} projects on site have the sign-off gate ticked.` : "No project on site yet." },
    { id: "qc", pillar: "operations", text: "I run quality checks at fixed stages on site.", auto: gates.onSite.length ? gates.withQc.length === gates.onSite.length : null, evidence: gates.onSite.length ? `${gates.withQc.length} of ${gates.onSite.length} projects on site are up to date on QC gates (handed over: all 5).` : "No project on site yet." },
    { id: "review", pillar: "growth", text: "I review every project after handover.", auto: gates.completed.length ? gates.reviewed.length === gates.completed.length : null, evidence: gates.completed.length ? `${gates.reviewed.length} of ${gates.completed.length} completed projects reviewed.` : "No completed project yet." },
  ];
};

// --- page --------------------------------------------------------------------

export const renderHealth = (view) => {
  const g = growth();
  const h = health();
  const f = funnel(180);
  const rules = salesRules();
  const rb = rateBookState();
  const gates = gateSummary(data.projects);
  const target = Number(g.projectsPerMonth) || 0;
  const bm = backwardMath(target, f);
  const actualPerWeek = data.leads.filter((l) => (l.createdAt || "").slice(0, 10) >= addDays(today(), -90)).length / (90 / 7);
  const qs = questions({ g, f, rules, rb, gates });
  const answer = (q) => (q.auto !== null && h.answers[q.id] === undefined ? q.auto : Boolean(h.answers[q.id]));
  const score = qs.filter(answer).length;
  const band = score >= 10 ? ["Strong. Now build systems so it runs without you.", "ok"] : score >= 6 ? ["You're leaking money. Fix your lowest pillar first.", "warn"] : ["Working hard on a weak base. Start with marketing.", "bad"];
  const byPillar = Object.keys(PILLARS).map((p) => ({ p, gap: qs.filter((q) => q.pillar === p && !answer(q)).length, total: qs.filter((q) => q.pillar === p).length }));
  const weakest = [...byPillar].sort((a, b) => b.gap / b.total - a.gap / a.total)[0];

  // sources
  const sources = new Map();
  for (const l of f.leads) {
    const k = l.source || "Unknown";
    const s = sources.get(k) || { n: 0, won: 0 };
    s.n += 1;
    if (l.stage === "won") s.won += 1;
    sources.set(k, s);
  }
  const srcRows = [...sources.entries()].sort((a, b) => b[1].n - a[1].n);

  // studio budget
  const b = { operating: "", salaries: "", ownPay: "", marketing: "", overheads: "", profit: "", ...(g.budget || {}) };
  const monthly = ["operating", "salaries", "ownPay", "marketing", "overheads", "profit"].reduce((t, k) => t + (Number(b[k]) || 0), 0);
  const fees = data.proposals.filter((p) => p.status === "accepted").map((p) => Number(((p.levels || []).find((l) => l.name === p.acceptedLevel) || {}).feeRupees) || 0).filter((n) => n > 0);
  const avgFee = fees.length ? fees.reduce((t, n) => t + n, 0) / fees.length : Number(b.avgFee) || 0;
  const newPerMonth = avgFee > 0 && monthly > 0 ? (monthly * 12) / avgFee / 12 : null;

  const ratioCell = (own, value, example) => `${pct(value || example)} <span class="small muted">${own ? "your own" : "example"}</span>`;
  const root = mount(view, `
    <div class="page-head"><div><h1>Studio health</h1><p>The business on one page, in the order a project runs. Worked out from your CRM, proposals, agreements, projects and rate book wherever they can answer.</p></div></div>
    <div class="kpis">
      <div class="kpi ${band[1] === "ok" ? "" : "warn"}"><span class="k">Health check</span><b>${score} / 12</b><span class="small muted">${esc(band[0])}</span></div>
      <div class="kpi ${actualPerWeek + 0.01 < bm.perWeek ? "warn" : ""}"><span class="k">Enquiries a week</span><b>${actualPerWeek.toFixed(1)}</b><span class="small muted">need ${bm.perWeek.toFixed(1)} for ${target} project${target === 1 ? "" : "s"} a month</span></div>
      <div class="kpi ${rules.verbal.length ? "warn" : ""}"><span class="k">Started on a verbal yes</span><b>${rules.verbal.length}</b><span class="small muted">live projects without agreement + advance</span></div>
      <div class="kpi"><span class="k">Fix first</span><b>${esc(PILLARS[weakest.p])}</b><span class="small muted">${weakest.gap} of ${weakest.total} not yet true</span></div>
    </div>

    <div class="panel"><h2 class="panel-title">1 · Marketing: be known for something, by someone</h2>
      <div class="form-grid">
        <label class="field"><span class="lbl">Your niche in one line <em>combine 2 lenses: property type, budget, location, specialty</em></span><input data-g="niche" type="text" value="${esc(g.niche)}" placeholder="Climate-responsive G+1 homes in Mangaluru, ₹50 L to ₹1.5 Cr"></label>
        <label class="field half"><span class="lbl">Projects you want to sign a month</span><input data-g="projectsPerMonth" type="number" step="0.5" min="0" value="${esc(g.projectsPerMonth)}"></label>
      </div>
      <h3 class="subhead">Backward math</h3>
      <div class="table-wrap"><table class="table compact"><thead><tr><th>Step</th><th class="num">A month</th><th>Ratio used</th><th class="num">Your last ${f.days} days</th></tr></thead><tbody>
        <tr><td>Projects signed</td><td class="num"><b>${target}</b></td><td class="small muted">target</td><td class="num">${f.won}</td></tr>
        <tr><td>Proposals sent</td><td class="num"><b>${bm.proposals.toFixed(1)}</b></td><td>${ratioCell(bm.own.close, f.closeRate, EXAMPLE.closeRate)} close</td><td class="num">${f.proposals}</td></tr>
        <tr><td>Briefing calls</td><td class="num"><b>${bm.calls.toFixed(1)}</b></td><td>${ratioCell(bm.own.prop, f.proposalRate, EXAMPLE.proposalRate)} get a proposal</td><td class="num">${f.calls}</td></tr>
        <tr><td>Enquiries</td><td class="num"><b>${bm.enquiries.toFixed(1)}</b></td><td>${ratioCell(bm.own.call, f.callRate, EXAMPLE.callRate)} book a call</td><td class="num">${f.enquiries}</td></tr>
        <tr><td><b>Enquiries a week: your real target</b></td><td class="num"><b>${bm.perWeek.toFixed(1)}</b></td><td></td><td class="num">${actualPerWeek.toFixed(1)} now</td></tr>
      </tbody></table></div>
      <p class="small muted">Your own ratios replace the example ones once a step has ${MIN_SAMPLE} or more records. Log every enquiry in the CRM with its source and the calls you hold.</p>
      <h3 class="subhead">Where enquiries come from (last ${f.days} days)</h3>
      ${srcRows.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Source</th><th class="num">Enquiries</th><th class="num">Won</th></tr></thead><tbody>${srcRows.map(([k, s]) => `<tr><td>${esc(k)}</td><td class="num">${s.n}</td><td class="num">${s.won}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No enquiries logged yet.</p>'}
      <p class="small muted">Start with 2 channels you can keep up: referral partners (builders, engineers, past clients), real projects shot well, process posts on a fixed schedule, PR. 7 half-done channels bring nothing.</p>
    </div>

    <div class="panel"><h2 class="panel-title">2 · Sales: from "Hi" to a signed project</h2>
      <div class="table-wrap"><table class="table compact"><tbody>
        <tr><td><b>Reply the same day. Call within 24 hours.</b></td><td>${rules.web.length ? `${rules.sameDay.length} of ${rules.web.length} website enquiries answered the same day, ${rules.within24.length} within 24 h (last 90 days)` : '<span class="muted">No website enquiries in the last 90 days.</span>'}</td></tr>
        <tr><td><b>Qualify before you travel:</b> location, possession, budget, timeline, who decides.</td><td>${rules.visited.length ? (rules.unqualified.length ? `${rules.unqualified.length} of ${rules.visited.length} site visits made before qualifying: ${rules.unqualified.slice(0, 3).map((x) => `${esc(x.l.company || x.l.contactName || "lead")} (no ${esc(x.missing.join(", "))})`).join("; ")}` : `All ${rules.visited.length} site visits were qualified first.`) : '<span class="muted">No site visits logged in 180 days.</span>'}</td></tr>
        <tr><td><b>Never email the price as a PDF first.</b></td><td class="small muted">Present it live, then send it. Price is step 7, solution first.</td></tr>
        <tr><td><b>No work on a verbal yes.</b></td><td>${rules.verbal.length ? `${rules.verbal.length} live project(s) without a signed agreement and advance on record: ${rules.verbal.slice(0, 5).map((p) => `<a href="#/projects/${p.id}">${esc(p.name)}</a>`).join(", ")}` : '<span class="ok">Every live project has both on record.</span>'}</td></tr>
      </tbody></table></div>
      <p class="small muted">The 4 stages: foundation (targets, tracker, price range ready) → briefing call (greet, set expectations, understand, confirm) → proposal → presentation and closing (solution, doubts, investment, alignment). Only a signed agreement + advance starts the project.</p>
    </div>

    <div class="panel"><h2 class="panel-title">3 · Finance: price it right, bill it right, keep it</h2>
      <p class="small muted">Block estimate in the 1st meeting (a range) → running BOQ through design → final BOQ before sign-off. Rates are material + labour + wastage + overheads + margin, from your own projects: that's the <a href="#/rates">rate book</a> (${rb.count} rates, ${rb.old} old, ${rb.library} in the library).</p>
      <h3 class="subhead">The studio's own budget, a month</h3>
      <div class="form-grid">
        ${[["operating", "Operating costs (rent, software, bills)"], ["salaries", "Team salaries"], ["ownPay", "Your own fixed salary"], ["marketing", "Marketing"], ["overheads", "Other overheads"], ["profit", "Profit target"]].map(([k, label]) => `<label class="field half"><span class="lbl">${label} (₹)</span><input data-b="${k}" type="number" min="0" step="any" value="${esc(b[k])}"></label>`).join("")}
        <label class="field half"><span class="lbl">Average design fee (₹) <em>${fees.length ? `from ${fees.length} accepted proposals` : "no accepted proposals yet: type one"}</em></span><input data-b="avgFee" type="number" min="0" step="any" value="${esc(fees.length ? Math.round(avgFee) : b.avgFee || "")}" ${fees.length ? "disabled" : ""}></label>
      </div>
      <p class="small">${monthly ? `Revenue needed: <b>${rupees(monthly)}</b> a month, ${rupees(monthly * 12)} a year.` : "Fill the buckets to see the revenue the studio needs."} ${newPerMonth !== null ? `At an average fee of ${rupees(avgFee)}, that is <b>${newPerMonth.toFixed(1)} new projects a month</b>. <button class="btn small" data-use-target="${Math.round(newPerMonth * 2) / 2}">Use as the target above</button>` : ""}</p>
      ${!Number(b.ownPay) && monthly ? '<p class="small warn">Your own salary is 0. Pay yourself a fixed salary; profit is what is left after it.</p>' : ""}
      <p class="small muted">GST: registration is compulsory once service turnover crosses ₹20 lakh a year; many studios register earlier because bigger clients ask for a GST invoice.</p>
    </div>

    <div class="panel"><h2 class="panel-title">4 · Operations: from signed client to a happy handover</h2>
      <p class="small muted">Every project carries stage gates (onboarding, design sign-off, before site starts, QC 1 to 5, handover, review) on its page. ${gates.onSite.length ? `${gates.onSite.length} project(s) on site; ${gates.startedWithoutSignoff.length} without the design sign-off gate, ${gates.onSite.length - gates.withQc.length} without any QC gate ticked.` : "No project on site yet."}</p>
      <div class="table-wrap"><table class="table compact"><thead><tr><th>What makes a site run late</th><th>The fix</th></tr></thead><tbody>
        <tr><td>Long-lead items ordered late</td><td>Order stone, modular and special fittings the week the design is signed off.</td></tr>
        <tr><td>No permission</td><td>Apply in week 1: local body permits and society permission take time.</td></tr>
        <tr><td>Changes after sign-off</td><td>A written <a href="#/contracts">change note</a> with cost and time, signed before the work.</td></tr>
        <tr><td>Trades in the wrong order</td><td>Follow the phases: civil and services → joinery → finishes. No joinery before plaster and tiling.</td></tr>
        <tr><td>A client who hears nothing</td><td>A weekly update with site photos, the same day every week.</td></tr>
      </tbody></table></div>
    </div>

    <div class="panel"><h2 class="panel-title">5 · Growth: management, people, R&D</h2>
      <p class="small muted">Note where your hours go for 2 weeks; the 1st hire takes the biggest chunk you don't need to do yourself, with a written role, agreement and 30-day plan. After every project, a 30-minute review (the last gate on each project): what went over budget, what ran late, rates and vendors to update, 1 new material to try on a small item.</p>
    </div>

    <div class="panel"><div class="panel-row"><h2 class="panel-title">Studio health check</h2><span class="grow"></span>${pill(`${score} / 12`, band[1])}</div>
      <p class="small muted">Ticks marked “from your data” are worked out from your records; you can still change any tick. Be honest.</p>
      <div class="mini-list">${qs.map((q, i) => {
        const on = answer(q);
        const manual = h.answers[q.id] !== undefined;
        return `<div class="mini ${on ? "is-done" : ""}"><button type="button" class="check ${on ? "on" : ""}" data-q="${q.id}" aria-label="${esc(q.text)}">${icon("check", 13)}</button><span><b>${i + 1}.</b> ${esc(q.text)} <span class="small muted block">${esc(PILLARS[q.pillar])} · ${esc(q.evidence)}${q.auto !== null ? ` · ${manual ? "you changed this" : "from your data"}` : ""}</span></span>${manual && q.auto !== null ? `<button type="button" class="btn small ghost" data-reset="${q.id}">Use data</button>` : ""}</div>`;
      }).join("")}</div>
      <h3 class="subhead">Which pillar to fix first</h3>
      <div class="table-wrap"><table class="table compact"><tbody>${FIX_FIRST.map(([p, s]) => { const x = byPillar.find((y) => y.p === p); return `<tr><td>${esc(s)}</td><td><b>${esc(PILLARS[p])}</b></td><td class="num">${x.total - x.gap} / ${x.total}</td></tr>`; }).join("")}</tbody></table></div>
    </div>`);

  const saveGrowth = (patch) => {
    saveSettings({ growth: { ...growth(), ...patch(growth()) } });
    app.render({ keepScroll: true });
  };
  root.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.g) saveGrowth(() => ({ [el.dataset.g]: el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value }));
    if (el.dataset.b) saveGrowth((cur) => ({ budget: { ...(cur.budget || {}), [el.dataset.b]: el.value === "" ? "" : Number(el.value) } }));
  });
  root.addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]");
    if (q) {
      const item = qs.find((x) => x.id === q.dataset.q);
      saveSettings({ health: { ...h, answers: { ...h.answers, [item.id]: !answer(item) }, updatedAt: today() } });
      return app.render({ keepScroll: true });
    }
    const reset = e.target.closest("[data-reset]");
    if (reset) {
      const answers = { ...h.answers };
      delete answers[reset.dataset.reset];
      saveSettings({ health: { ...h, answers } });
      return app.render({ keepScroll: true });
    }
    const use = e.target.closest("[data-use-target]");
    if (use) {
      saveSettings({ growth: { ...growth(), projectsPerMonth: Number(use.dataset.useTarget) } });
      toast("Target updated.");
      app.render({ keepScroll: true });
    }
  });
};

