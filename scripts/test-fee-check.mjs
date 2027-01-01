// Checks the design-fee cost check against the Design Fee Checklist worked example.
//   node scripts/test-fee-check.mjs
import { levelCost, rates, chargeRate, hourBudget, runChecklist, normCosts } from "../public/admin/studio/fee-check.js";

let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}${c ? "" : "  -> " + JSON.stringify(x)}`); };
const near = (a, b) => Math.abs(a - b) < 0.01;

// Worked example: 200 hours at ₹600, ₹15,000 direct, ₹30,000 overheads, 10% contingency, 25% margin.
// One person: ₹72,000 a month over 120 hours is ₹600 an hour; ₹18,000 of overheads is ₹150 an hour.
const example = { roles: [{ id: "a", name: "Team", count: 1, monthlyCost: 72000, principal: true }], overheads: [{ id: "o", name: "All", monthly: 18000 }], productiveHours: 120, contingencyPct: 10, marginPct: 25 };
const c = levelCost({ costing: { hours: { s1: { a: 120 }, s2: { a: 80 } }, expenses: { s1: 10000, s2: 5000 } }, stageIds: ["s1", "s2"], costs: example, fee: 200000 });
ok("labour: 200 h × ₹600 = ₹1,20,000", near(c.labour, 120000) && c.hours === 200, c);
ok("overheads allocated by hours: ₹30,000", near(c.overheads, 30000), c);
ok("contingency: 10% of ₹1,65,000 = ₹16,500", near(c.contingency, 16500), c);
ok("total cost ₹1,81,500", near(c.total, 181500), c);
ok("fee at 25% margin ₹2,42,000", near(c.exact, 242000) && c.recommended === 242000, c);
ok("a ₹2,00,000 quote is ₹42,000 short", near(c.difference, 42000), c);
ok("margin at the ₹2,00,000 quote is about 9%", Math.round(c.marginAtQuote) === 9, c);

// Levels only count the stages they include.
const one = levelCost({ costing: { hours: { s1: { a: 120 }, s2: { a: 80 } }, expenses: { s2: 5000 } }, stageIds: ["s1"], costs: example });
ok("a level without stage 2 leaves out its hours and costs", one.hours === 120 && one.direct === 0, one);

// Per-proposal margin and contingency override the studio defaults.
const over = levelCost({ costing: { hours: { s1: { a: 100 } }, marginPct: 40, contingencyPct: 0 }, stageIds: ["s1"], costs: example });
ok("proposal margin overrides the default", near(over.exact, (100 * 750) / 0.6), over);

// Rates
const r = rates(example);
ok("blended rate includes overheads: ₹750/h", near(r.blendedRate, 750), r);
ok("additional-services rate: ₹750 ÷ 0.75 = ₹1,000/h", chargeRate(example, "a") === 1000);
ok("hour budget: ₹3,00,000 × 0.75 ÷ 1.1 ÷ ₹750 = 272 h", hourBudget(300000, example) === 272);
ok("no costs set: nothing to divide by", hourBudget(300000, null) === 0 && rates(null).ready === false);
ok("out-of-range values fall back", normCosts({ marginPct: 150, productiveHours: 1 }).marginPct === 25 && normCosts({ productiveHours: 1 }).productiveHours === 120);

// Checklist
const proposal = {
  stages: [
    { id: "s1", name: "Concept design", deliverables: "Two options" },
    { id: "site", name: "Construction-stage design observation", deliverables: "Visits" },
  ],
  levels: [{ name: "Full", stageIds: ["s1", "site"], feeRupees: 300000, visits: "6 visits" }],
  exclusions: "Structural design",
  terms: "Two rounds of revisions are included.\nEach stage is payable within 7 days.\nAdditional services at ₹1,000 per hour plus GST.",
  costing: { hours: { s1: { a: 150 }, site: { a: 50 } }, checks: { t_meetings: true } },
};
let cl = runChecklist(proposal, example);
const item = (id) => cl.sections.flatMap((s) => s.items).find((i) => i.id === id);
ok("24 checks in 6 sections", cl.total === 24 && cl.sections.length === 6, cl.total);
ok("hours on every stage ticks itself", item("t_stages").done && item("t_principal").done);
ok("revisions, due date and hourly rate read from the terms", item("s_revisions").done && item("p_due").done && item("p_rates").done);
ok("site visits set on the level with a site stage", item("s_visits").done);
ok("a manual tick is kept", item("t_meetings").done && !item("v_experience").done);
ok("profit at the quoted fee", item("m_profit").done, cl.sections[4]);
cl = runChecklist({ ...proposal, levels: [{ ...proposal.levels[0], visits: "", feeRupees: 100000 }], costing: { hours: { s1: { a: 150 } } } }, example);
ok("missing site-stage hours, visits and profit stay open", !item("t_stages").done && !item("s_visits").done && !item("m_profit").done);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
