// Settings: the design-fee schedule. Package parts priced per sq.ft of built-up area,
// which parts make up packages A–D, the high-end uplift, site-visit rate, advance and
// GST. Saved in the studio settings (settings.feeSchedule) and served to the website by
// /.netlify/functions/quote (action "fees"), so changes reach the estimator's architect
// fee calculator and its construction budgets within a minute, without publishing.
// Client quote pages (/quote/<name>/) keep the rates they were sent with.

import { $, $$ } from "../core.js";
import { data, saveSettings } from "./data.js";
import { esc, confirmBox } from "./ui.js";
import { hourBudget } from "./fee-check.js";

let defaults = null;
const loadDefaults = async () => {
  if (!defaults) defaults = await (await fetch("/quote/fee-schedule.json", { cache: "no-cache" })).json();
  return defaults;
};

// The saved schedule over the defaults (the server applies the same rules and limits).
const current = () => {
  const d = defaults;
  const s = data.settings.feeSchedule || {};
  const savedPart = (id) => (s.parts || []).find((p) => p.id === id) || {};
  const savedPkg = (id) => (s.packages || []).find((p) => p.id === id) || {};
  return {
    parts: d.parts.map((p) => ({ ...p, perSqft: Number.isFinite(Number(savedPart(p.id).perSqft)) ? Number(savedPart(p.id).perSqft) : p.perSqft, name: savedPart(p.id).name || p.name })),
    packages: d.packages.map((p) => ({ ...p, parts: Array.isArray(savedPkg(p.id).parts) ? savedPkg(p.id).parts : p.parts })),
    highEnd: { ...d.highEnd, ...(s.highEnd || {}) },
    visitRate: s.visitRate ?? d.visitRate,
    gst: s.gst ?? d.gst,
    advance: s.advance ?? d.advance,
    estimatorPackage: s.estimatorPackage || d.estimatorPackage,
  };
};

const rateOf = (sch, pkg) => pkg.parts.reduce((n, id) => n + (Number((sch.parts.find((p) => p.id === id) || {}).perSqft) || 0), 0);
const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const pctText = (f) => String(Math.round(f * 1000) / 10);

const html = (sch) => `
  <h2>Design fee schedule</h2>
  <p class="muted">Rates for the <a href="/estimator/architect-fee" target="_blank" rel="noopener">architect's fee calculator</a> and the architect's fee in the <a href="/estimator/calculate" target="_blank" rel="noopener">construction estimator</a>. Each part is priced per sq.ft of built-up area; a package's rate is the sum of its parts. Changes go live within a minute, no publishing needed. Quotes already sent to clients keep their own rates.</p>
  <div class="table-wrap"><table class="table compact fee-table">
    <thead><tr><th>Part</th><th class="r">₹ / sq.ft</th>${sch.packages.map((p) => `<th class="c" title="${esc(p.name)}">${esc(p.id)}</th>`).join("")}</tr></thead>
    <tbody>${sch.parts.map((p) => `<tr data-part="${esc(p.id)}">
      <td><input type="text" data-f="name" value="${esc(p.name)}" aria-label="Part name"></td>
      <td class="r"><input type="number" data-f="perSqft" min="0" max="1000" step="0.5" value="${esc(p.perSqft)}" aria-label="Rate per sq.ft for ${esc(p.name)}"></td>
      ${sch.packages.map((k) => `<td class="c"><input type="checkbox" data-pkg="${esc(k.id)}" ${k.parts.includes(p.id) || p.required ? "checked" : ""} ${p.required ? "disabled" : ""} aria-label="${esc(p.name)} in package ${esc(k.id)}"></td>`).join("")}
    </tr>`).join("")}</tbody>
    <tfoot><tr><td><b>Package rate</b></td><td></td>${sch.packages.map((k) => `<td class="c"><b data-pkg-rate="${esc(k.id)}">${inr(rateOf(sch, k))}</b></td>`).join("")}</tr></tfoot>
  </table></div>
  <div class="form-grid" style="margin-top:14px">
    <label class="field half"><span class="lbl">High-end uplift (%)</span><input type="number" min="0" max="200" step="1" data-g="uplift" value="${esc(Math.round((sch.highEnd.factor - 1) * 100))}"></label>
    <label class="field half"><span class="lbl">High-end from (construction ₹/sq.ft)</span><input type="number" min="1000" max="20000" step="50" data-g="from" value="${esc(sch.highEnd.from)}"></label>
    <label class="field half"><span class="lbl">Site visit (₹ each)</span><input type="number" min="0" max="100000" step="100" data-g="visitRate" value="${esc(sch.visitRate)}"></label>
    <label class="field half"><span class="lbl">Advance on appointment (%)</span><input type="number" min="0" max="100" step="1" data-g="advance" value="${esc(pctText(sch.advance))}"></label>
    <label class="field half"><span class="lbl">GST (%)</span><input type="number" min="0" max="50" step="1" data-g="gst" value="${esc(pctText(sch.gst))}"></label>
    <label class="field half"><span class="lbl">Package used in construction budgets</span><select data-g="estimatorPackage">${sch.packages.map((k) => `<option value="${esc(k.id)}" ${k.id === sch.estimatorPackage ? "selected" : ""}>${esc(k.name)}</option>`).join("")}</select></label>
  </div>
  <p class="small muted" data-fee-example></p>
  <div class="panel-actions"><button type="button" class="btn small ghost" data-fee-reset>Reset to default rates</button></div>`;

// Read the panel back into a schedule and save it.
const collect = (panel) => {
  const sch = current();
  const parts = sch.parts.map((p) => {
    const row = $(`tr[data-part="${p.id}"]`, panel);
    const rate = Number($('[data-f="perSqft"]', row).value);
    return { id: p.id, name: $('[data-f="name"]', row).value.trim() || p.name, perSqft: Number.isFinite(rate) && rate >= 0 ? Math.min(1000, rate) : p.perSqft };
  });
  const packages = sch.packages.map((k) => ({ id: k.id, parts: parts.filter((p) => { const box = $(`tr[data-part="${p.id}"] [data-pkg="${k.id}"]`, panel); return box && box.checked; }).map((p) => p.id) }));
  const g = (name) => $(`[data-g="${name}"]`, panel).value;
  const n = (v, lo, hi, fb) => { const x = Number(v); return Number.isFinite(x) && x >= lo && x <= hi ? x : fb; };
  return {
    parts,
    packages,
    highEnd: { factor: 1 + n(g("uplift"), 0, 200, 30) / 100, from: n(g("from"), 1000, 20000, sch.highEnd.from) },
    visitRate: n(g("visitRate"), 0, 100000, sch.visitRate),
    advance: n(g("advance"), 0, 100, 10) / 100,
    gst: n(g("gst"), 0, 50, 18) / 100,
    estimatorPackage: g("estimatorPackage"),
    updatedAt: new Date().toISOString(),
  };
};

const example = (panel) => {
  const sch = current();
  const k = sch.packages.find((p) => p.id === sch.estimatorPackage) || sch.packages[0];
  const r = rateOf(sch, k);
  $("[data-fee-example]", panel).textContent = `Example: a 2,500 sq.ft house on ${k.name} is ${inr(r * 2500)} (${inr(r)}/sq.ft), or ${inr(r * 2500 * sch.highEnd.factor)} for high-end construction, before GST.`;
  // Sense-check against the studio's own costs: how many team hours each package pays for.
  const budgets = sch.packages.map((p) => [p, hourBudget(rateOf(sch, p) * 2500, data.settings.studioCosts)]);
  if (budgets.some(([, h]) => h > 0)) $("[data-fee-example]", panel).textContent += ` At your studio costs and margin (Studio costs, below), a 2,500 sq.ft project pays for about ${budgets.map(([p, h]) => `${h.toLocaleString("en-IN")} team hours on ${p.id}`).join(", ")}, before direct costs such as the structural engineer. If a package takes longer than that, it loses money.`;
  sch.packages.forEach((p) => { $(`[data-pkg-rate="${p.id}"]`, panel).textContent = inr(rateOf(sch, p)); });
};

/** Fill (or refill) the fee-schedule panel inside the settings page. */
export const renderFeeSchedule = async (panel) => {
  if (!panel) return;
  try {
    await loadDefaults();
  } catch {
    panel.innerHTML = '<h2>Design fee schedule</h2><p class="muted">The default rates couldn\'t be loaded. Check your connection and reopen Settings.</p>';
    return;
  }
  panel.innerHTML = html(current());
  example(panel);
  if (panel.dataset.wired) return;
  panel.dataset.wired = "1";
  panel.addEventListener("change", (e) => {
    if (!e.target.closest("input, select")) return;
    saveSettings({ feeSchedule: collect(panel) });
    example(panel);
  });
  panel.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-fee-reset]")) return;
    if (!(await confirmBox({ title: "Reset the fee schedule?", message: "Every rate, package and setting here goes back to the defaults.", confirmLabel: "Reset" }))) return;
    saveSettings({ feeSchedule: null });
    renderFeeSchedule(panel);
  });
};

// For tests: the schedule as the panel shows it.
export const _feeScheduleForTest = () => (defaults ? current() : null);
