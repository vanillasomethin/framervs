// Settings: studio costs for the proposal cost check (fee-check.js). Average monthly
// cost per role, how many people fill it, productive hours a month, monthly
// overheads, and the default margin and contingency. Saved in settings.studioCosts,
// which only the signed-in admin reads; the website's fee schedule never includes it.

import { $, $$, uid } from "../core.js";
import { data, saveSettings } from "./data.js";
import { esc, icon } from "./ui.js";
import { normCosts, rates, chargeRate } from "./fee-check.js";
import { renderFeeSchedule } from "./fees.js";

const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const html = (c) => {
  const r = rates(c);
  return `
  <h2>Studio costs (for the proposal cost check)</h2>
  <p class="muted">What an hour of the studio's time costs. Proposals use it to work out what each scope level costs to deliver and the fee that covers it at your margin. Enter an <b>average</b> monthly cost per role, not individual salaries: everyone signed in to the admin can see this. Include the principals at the salary you would pay someone to do their job.</p>
  <div class="table-wrap"><table class="table compact cost-table">
    <thead><tr><th>Role</th><th class="r">People</th><th class="r">Avg. monthly cost (₹)</th><th class="c" title="Counts as the principal's own time">Principal</th><th class="r" title="Salary cost plus overheads">Cost / hour</th><th class="r">Charge / hour</th><th></th></tr></thead>
    <tbody>${c.roles.map((x) => `<tr data-role="${esc(x.id)}">
      <td><input type="text" data-f="name" value="${esc(x.name)}" aria-label="Role name"></td>
      <td class="r"><input type="number" data-f="count" min="0" max="100" step="1" value="${esc(x.count)}" aria-label="People in ${esc(x.name)}" style="width:64px"></td>
      <td class="r"><input type="number" data-f="monthlyCost" min="0" step="1000" value="${esc(x.monthlyCost || "")}" placeholder="0" aria-label="Average monthly cost for ${esc(x.name)}"></td>
      <td class="c"><input type="checkbox" data-f="principal" ${x.principal ? "checked" : ""} aria-label="${esc(x.name)} is a principal"></td>
      <td class="r small">${x.monthlyCost ? inr(r.roleRate[x.id] + r.overheadPerHour) : "–"}</td>
      <td class="r small"><b>${x.monthlyCost ? inr(chargeRate(c, x.id)) : "–"}</b></td>
      <td><button type="button" class="icon-btn small" data-rm-role="${esc(x.id)}" aria-label="Remove role">${icon("x", 14)}</button></td>
    </tr>`).join("")}</tbody>
  </table></div>
  <div class="panel-actions"><button type="button" class="btn small" data-add-role>${icon("plus", 14)} Add role</button></div>
  <h3 style="margin-top:14px">Monthly overheads (excluding salaries)</h3>
  <div class="rows-edit">${c.overheads.map((o) => `<div class="row-edit" data-oh="${esc(o.id)}"><input type="text" data-f="name" value="${esc(o.name)}" aria-label="Overhead"><input type="number" data-f="monthly" min="0" step="500" value="${esc(o.monthly || "")}" placeholder="₹ a month" aria-label="${esc(o.name)} per month" style="width:140px;flex:none"><button type="button" class="icon-btn small" data-rm-oh="${esc(o.id)}" aria-label="Remove">${icon("x", 14)}</button></div>`).join("")}</div>
  <div class="panel-actions"><button type="button" class="btn small" data-add-oh>${icon("plus", 14)} Add overhead</button></div>
  <div class="form-grid" style="margin-top:14px">
    <label class="field half"><span class="lbl">Productive hours a person bills each month</span><input type="number" min="20" max="250" step="5" data-g="productiveHours" value="${esc(c.productiveHours)}"></label>
    <label class="field half"><span class="lbl">Default profit margin (%)</span><input type="number" min="0" max="80" step="1" data-g="marginPct" value="${esc(c.marginPct)}"></label>
    <label class="field half"><span class="lbl">Default contingency (%)</span><input type="number" min="0" max="50" step="1" data-g="contingencyPct" value="${esc(c.contingencyPct)}"></label>
  </div>
  <p class="small muted">${r.ready
    ? `Payroll ${inr(r.payroll)} and overheads ${inr(r.overheadMonthly)} a month over ${r.heads} people × ${c.productiveHours} hours: a blended ${inr(r.blendedRate)} an hour. "Cost / hour" includes overheads. "Charge / hour" is that cost at your margin: use it for additional services in proposal terms.`
    : "Enter a monthly cost for at least one role to turn on the cost check."}</p>`;
};

const collect = (panel) => {
  const before = normCosts(data.settings.studioCosts);
  const roles = $$("tr[data-role]", panel).map((row) => ({
    id: row.dataset.role,
    name: $('[data-f="name"]', row).value.trim() || "Role",
    count: Number($('[data-f="count"]', row).value) || 0,
    monthlyCost: Number($('[data-f="monthlyCost"]', row).value) || 0,
    principal: $('[data-f="principal"]', row).checked,
  }));
  const overheads = $$("[data-oh]", panel).map((row) => ({ id: row.dataset.oh, name: $('[data-f="name"]', row).value.trim() || "Overhead", monthly: Number($('[data-f="monthly"]', row).value) || 0 }));
  const g = (k) => $(`[data-g="${k}"]`, panel).value;
  return normCosts({ ...before, roles, overheads, productiveHours: g("productiveHours"), marginPct: g("marginPct"), contingencyPct: g("contingencyPct") });
};

const save = (panel, next) => {
  saveSettings({ studioCosts: next });
  panel.innerHTML = html(next);
  renderFeeSchedule(document.getElementById("fee-panel")); // its hour budgets use these costs
};

/** Fill (or refill) the studio-costs panel inside the settings page. */
export const renderStudioCosts = (panel) => {
  if (!panel) return;
  panel.innerHTML = html(normCosts(data.settings.studioCosts));
  if (panel.dataset.wired) return;
  panel.dataset.wired = "1";
  panel.addEventListener("change", (e) => { if (e.target.closest("input")) save(panel, collect(panel)); });
  panel.addEventListener("click", (e) => {
    const c = collect(panel);
    if (e.target.closest("[data-add-role]")) save(panel, { ...c, roles: [...c.roles, { id: uid("role_"), name: "New role", count: 1, monthlyCost: 0 }] });
    else if (e.target.closest("[data-add-oh]")) save(panel, { ...c, overheads: [...c.overheads, { id: uid("oh_"), name: "Overhead", monthly: 0 }] });
    else if (e.target.closest("[data-rm-role]")) save(panel, { ...c, roles: c.roles.filter((r) => r.id !== e.target.closest("[data-rm-role]").dataset.rmRole) });
    else if (e.target.closest("[data-rm-oh]")) save(panel, { ...c, overheads: c.overheads.filter((o) => o.id !== e.target.closest("[data-rm-oh]").dataset.rmOh) });
  });
};
