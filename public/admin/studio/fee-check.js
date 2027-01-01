// The design-fee check: what a proposal costs the studio to deliver, the fee that
// covers that cost at the studio's margin, and the checklist to clear before a
// proposal is sent. Cost-plus method, as in the Design Fee Checklist worksheet:
//
//   F (total cost)      = hours × hourly cost + direct costs + overheads + contingency
//   H (fee that covers) = F ÷ (1 − margin)
//
// Hourly cost comes from Settings, Studio costs: an average monthly cost per role
// (never individual salaries: everyone signed in to the admin can read settings)
// divided by the productive hours a person bills in a month. Studio overheads are
// spread over the same hours. Hours and direct costs are estimated per stage in each
// proposal, so each scope level is costed from the stages it includes.
//
// Pure functions with no DOM, shared by Proposals, Settings and the fee schedule,
// and tested by scripts/test-fee-check.mjs.

export const DEFAULT_COSTS = {
  roles: [
    { id: "principal", name: "Principal architect", count: 2, monthlyCost: 0, principal: true },
    { id: "architect", name: "Architect / interior designer", count: 2, monthlyCost: 0 },
    { id: "viz", name: "3D visualiser / draughtsperson", count: 1, monthlyCost: 0 },
    { id: "site", name: "Site engineer", count: 0, monthlyCost: 0 },
  ],
  overheads: [
    { id: "rent", name: "Rent, power and internet", monthly: 0 },
    { id: "software", name: "Software licences and hardware", monthly: 0 },
    { id: "ops", name: "Accounts, marketing, phone and other running costs", monthly: 0 },
  ],
  productiveHours: 120,
  contingencyPct: 10,
  marginPct: 25,
};

const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

/** Saved studio costs over the defaults, with every value in range. */
export const normCosts = (saved) => {
  const s = saved && typeof saved === "object" ? saved : {};
  const roles = (Array.isArray(s.roles) && s.roles.length ? s.roles : DEFAULT_COSTS.roles).map((r, i) => ({
    id: String(r.id || `role${i}`),
    name: String(r.name || "Role").slice(0, 60),
    count: num(r.count, 0, 100, 0),
    monthlyCost: num(r.monthlyCost, 0, 10000000, 0),
    principal: !!r.principal,
  }));
  const overheads = (Array.isArray(s.overheads) ? s.overheads : DEFAULT_COSTS.overheads).map((o, i) => ({
    id: String(o.id || `oh${i}`),
    name: String(o.name || "Overhead").slice(0, 80),
    monthly: num(o.monthly, 0, 100000000, 0),
  }));
  return {
    roles,
    overheads,
    productiveHours: num(s.productiveHours, 20, 250, DEFAULT_COSTS.productiveHours),
    contingencyPct: num(s.contingencyPct, 0, 50, DEFAULT_COSTS.contingencyPct),
    marginPct: num(s.marginPct, 0, 80, DEFAULT_COSTS.marginPct),
  };
};

/** Hourly cost per role, overheads per hour and the blended, fully loaded rate. */
export const rates = (saved) => {
  const c = normCosts(saved);
  const hours = c.productiveHours;
  const heads = c.roles.reduce((n, r) => n + r.count, 0);
  const overheadMonthly = c.overheads.reduce((n, o) => n + o.monthly, 0);
  const payroll = c.roles.reduce((n, r) => n + r.count * r.monthlyCost, 0);
  const overheadPerHour = heads ? overheadMonthly / (hours * heads) : 0;
  const roleRate = Object.fromEntries(c.roles.map((r) => [r.id, r.monthlyCost / hours]));
  return {
    costs: c,
    roleRate,
    overheadPerHour,
    overheadMonthly,
    payroll,
    heads,
    blendedRate: heads ? (payroll + overheadMonthly) / (hours * heads) : 0,
    ready: c.roles.some((r) => r.monthlyCost > 0),
  };
};

/**
 * The hourly rate to charge for additional services: the role's cost plus its
 * share of overheads, grossed up to the margin and rounded up to ₹50.
 */
export const chargeRate = (saved, roleId) => {
  const r = rates(saved);
  const loaded = (r.roleRate[roleId] || 0) + r.overheadPerHour;
  return loaded ? Math.ceil(loaded / (1 - r.costs.marginPct / 100) / 50) * 50 : 0;
};

/**
 * Cost one scope level. costing = { hours: { [stageId]: { [roleId]: n } },
 * expenses: { [stageId]: rupees }, marginPct?, contingencyPct? } from the proposal.
 */
export const levelCost = ({ costing = {}, stageIds = [], costs, fee = 0 }) => {
  const r = rates(costs);
  const marginPct = num(costing.marginPct, 0, 80, r.costs.marginPct);
  const contingencyPct = num(costing.contingencyPct, 0, 50, r.costs.contingencyPct);
  let hours = 0, labour = 0, direct = 0;
  const byRole = {};
  for (const sid of stageIds) {
    for (const [rid, v] of Object.entries((costing.hours || {})[sid] || {})) {
      const h = num(v, 0, 100000, 0);
      hours += h;
      labour += h * (r.roleRate[rid] || 0);
      byRole[rid] = (byRole[rid] || 0) + h;
    }
    direct += num((costing.expenses || {})[sid], 0, 100000000, 0);
  }
  const overheads = hours * r.overheadPerHour;
  const contingency = ((labour + direct + overheads) * contingencyPct) / 100;
  const total = labour + direct + overheads + contingency;
  const exact = total / (1 - marginPct / 100);
  const quoted = num(fee, 0, 1e10, 0);
  return {
    hours,
    byRole,
    labour,
    direct,
    overheads,
    contingency,
    total,
    marginPct,
    contingencyPct,
    exact,
    recommended: Math.ceil(exact / 1000) * 1000,
    quoted,
    difference: exact - quoted,
    marginAtQuote: quoted > 0 ? ((quoted - total) / quoted) * 100 : null,
  };
};

/**
 * Team hours a fee pays for at the studio's blended rate, after contingency and
 * margin and before direct costs. Used to sense-check the per-sq.ft schedule.
 */
export const hourBudget = (fee, saved) => {
  const r = rates(saved);
  if (!r.blendedRate) return 0;
  const c = r.costs;
  return Math.floor((fee * (1 - c.marginPct / 100)) / (1 + c.contingencyPct / 100) / r.blendedRate);
};

// ---------------------------------------------------------------------------
// The checklist. Items with `auto` are read from the proposal and the studio costs;
// the rest are ticked by hand and saved on the proposal (costing.checks).

const lines = (s) => String(s || "").split("\n").map((l) => l.trim()).filter(Boolean);
const hasSite = (stage) => /site|observation|execution|fit-out/i.test(`${stage.id} ${stage.name}`);

export const CHECKLIST = [
  { id: "time", title: "Time", items: [
    { id: "t_stages", text: "Hours estimated for every stage in the proposal, design and site stages separately", auto: (x) => x.included.length > 0 && x.included.every((s) => x.stageHours(s.id) > 0) },
    { id: "t_meetings", text: "Client meetings, presentations and coordination counted in those hours" },
    { id: "t_team", text: "Who on the team works on it, and for how long", auto: (x) => x.totalHours > 0 },
    { id: "t_principal", text: "The principal's own time included", auto: (x) => x.principalHours > 0 },
  ] },
  { id: "expenses", title: "Studio expenses", items: [
    { id: "e_salary", text: "A monthly cost set for every role with hours", auto: (x) => x.totalHours > 0 && x.rolesUsed.every((id) => (x.rates.roleRate[id] || 0) > 0) },
    { id: "e_overheads", text: "Rent, software and running costs allocated", auto: (x) => x.rates.overheadMonthly > 0 },
    { id: "e_travel", text: "Travel for the whole project, including every site visit" },
    { id: "e_direct", text: "Project costs listed: prints, renders, surveys, consultants" },
  ] },
  { id: "scope", title: "Scope of work", items: [
    { id: "s_deliverables", text: "Deliverables listed for every stage", auto: (x) => x.included.length > 0 && x.included.every((s) => lines(s.deliverables).length > 0) },
    { id: "s_revisions", text: "The number of revisions fixed", auto: (x) => /revision/i.test(x.p.terms || "") },
    { id: "s_visits", text: "Site visits and vendor coordination defined", auto: (x) => x.priced.every((l) => !x.p.stages.some((s) => l.stageIds.includes(s.id) && hasSite(s)) || String(l.visits || "").trim()) },
    { id: "s_exclusions", text: "Exclusions written down", auto: (x) => lines(x.p.exclusions).length > 0 },
  ] },
  { id: "value", title: "Expertise and value", items: [
    { id: "v_experience", text: "The fee reflects the studio's experience" },
    { id: "v_complexity", text: "The project's complexity is allowed for: site, approvals, client, timeline" },
    { id: "v_specialist", text: "Specialist work is priced in: hospitality, heritage, coastal or hill sites" },
    { id: "v_explain", text: "You can tell the client what this work is worth to them in one sentence" },
  ] },
  { id: "profit", title: "Profitability", items: [
    { id: "m_cost", text: "The total cost of every scope level is known", auto: (x) => x.priced.length > 0 && x.rates.ready && x.levels.every((c) => c.total > 0) },
    { id: "m_margin", text: "A profit margin decided", auto: (x) => x.marginPct > 0 },
    { id: "m_contingency", text: "A contingency for the unexpected", auto: (x) => x.contingencyPct > 0 },
    { id: "m_profit", text: "Every level still makes a profit at the quoted fee", auto: (x) => x.priced.length > 0 && x.levels.every((c) => c.total > 0 && c.quoted > c.total) },
  ] },
  { id: "payment", title: "Payment terms", items: [
    { id: "p_advance", text: "An advance payable before work begins", auto: (x) => x.priced.length > 0 },
    { id: "p_stages", text: "Each payment linked to a clear stage", auto: (x) => x.priced.length > 0 },
    { id: "p_rates", text: "The charge for additional services stated (an hourly or per-visit rate)", auto: (x) => /(₹|rs\.?|inr)\s*[\d,]+\s*(\/|per|an|a)\s*(hour|hr|visit)/i.test(x.p.terms || "") },
    { id: "p_due", text: "Every payment has a due date", auto: (x) => /within\s+\d+\s+days/i.test(x.p.terms || "") },
  ] },
];

const AUTO_NOTE = {
  p_advance: "The first stage is payable on appointment.",
  p_stages: "The payment schedule follows the stages.",
};

/** Evaluate the checklist for a proposal. Returns sections, items with done/auto, and the open count. */
export const runChecklist = (p, saved) => {
  const r = rates(saved);
  const costing = p.costing || {};
  const priced = (p.levels || []).filter((l) => Number(l.feeRupees) > 0 && (l.stageIds || []).length);
  const includedIds = new Set(priced.flatMap((l) => l.stageIds));
  const included = (p.stages || []).filter((s) => includedIds.has(s.id));
  const stageHours = (sid) => Object.values((costing.hours || {})[sid] || {}).reduce((n, v) => n + (Number(v) || 0), 0);
  const rolesUsed = [...new Set(included.flatMap((s) => Object.entries((costing.hours || {})[s.id] || {}).filter(([, v]) => Number(v) > 0).map(([id]) => id)))];
  const principals = new Set(r.costs.roles.filter((x) => x.principal).map((x) => x.id));
  const levels = priced.map((l) => levelCost({ costing, stageIds: l.stageIds, costs: saved, fee: l.feeRupees }));
  const x = {
    p: { ...p, stages: p.stages || [] },
    rates: r,
    priced,
    included,
    stageHours,
    rolesUsed,
    levels,
    totalHours: included.reduce((n, s) => n + stageHours(s.id), 0),
    principalHours: included.reduce((n, s) => n + Object.entries((costing.hours || {})[s.id] || {}).filter(([id]) => principals.has(id)).reduce((m, [, v]) => m + (Number(v) || 0), 0), 0),
    marginPct: num(costing.marginPct, 0, 80, r.costs.marginPct),
    contingencyPct: num(costing.contingencyPct, 0, 50, r.costs.contingencyPct),
  };
  const checks = costing.checks || {};
  let open = 0;
  const sections = CHECKLIST.map((sec) => ({
    ...sec,
    items: sec.items.map((it) => {
      const done = it.auto ? !!it.auto(x) : !!checks[it.id];
      if (!done) open += 1;
      return { id: it.id, text: it.text, auto: !!it.auto, done, note: it.auto && done ? AUTO_NOTE[it.id] || "" : "" };
    }),
  }));
  return { sections, open, total: CHECKLIST.reduce((n, s) => n + s.items.length, 0) };
};
