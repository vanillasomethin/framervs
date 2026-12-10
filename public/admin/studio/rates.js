// Rate book: the studio's private price book, built on the Master Rate Sheet
// method. Prices typed exactly as shops and contractors quote them become landed
// costs; items are built from real counts (5 sheets, 12 hinges, 8 days); finished
// cost rates are kept in a dated library, 1 row per item per grade, ready to paste
// into an estimate or BOQ. Margin appears only in an item's client rate.
//
// The arithmetic lives in rate-engine.js (tested by scripts/test-rate-engine.mjs).
// Nothing here is shown to clients.

import { $, $$, uid, app, toast } from "../core.js";
import { data, put, del, note, today, saveSettings } from "./data.js";
import { icon, esc, pill, fmtDate, optionsHTML, openDrawer, openMenu, emptyState, mount, confirmBox, copyText } from "./ui.js";
import {
  rateSettings, materialRow, labourRow, priceItem, libraryRow, copyBlock, marginSummary, runningCostPercent, fixedPerSold, wayUnit, itemQuantity,
  TRADES, CATEGORIES, SOLD_BY, UNITS, LABOUR_WAYS, INCLUDES, MEASURES, GRADES, RATE_TYPES, LIB_TYPES, KINDS, MAKERS, sizeLabels, measureHint, r2, isSample,
} from "./rate-engine.js";
import { SAMPLE_MATERIALS, SAMPLE_LABOUR, SAMPLE_LIBRARY, SAMPLE_ITEMS, SAMPLE_SOURCE } from "./rate-samples.js";

const TABS = [
  ["library", "Item library", "book"],
  ["items", "Item builder", "tasks"],
  ["materials", "Materials", "folder"],
  ["labour", "Labour", "users"],
  ["settings", "Settings & grades", "settings"],
];
const rs = () => rateSettings(data.settings.rateBook || {});
const book = () => ({ materials: data.rateMaterials, labour: data.rateLabour, library: data.rateLibrary, settings: rs(), today: today() });
const inr = (n, d = 2) => (n === null || n === undefined || Number.isNaN(n) ? "–" : `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const checkPill = (c) => `<span class="pill ${c.level === "ok" ? "ok" : c.level === "check" ? "warn" : "bad"}" title="${esc(c.msg)}">${esc(c.level === "ok" ? "OK" : c.level === "check" ? "Check" : "Fix")}</span>${c.level !== "ok" || c.msg !== "OK" ? `<div class="small muted">${esc(c.msg.replace(/^(FIX|CHECK): /, ""))}</div>` : ""}`;
const samplePill = (row) => (isSample(row) ? ' <span class="pill warn" title="Sample rate from the Master Rate Sheet (Mumbai, 2024-25). Never quote from it.">Sample</span>' : "");

// ---------------------------------------------------------------------------
// Sample rates (Master Rate Sheet 2026, Mumbai 2024-25): to learn the method, never to quote from

const SAMPLE_SETS = [["rateMaterials", SAMPLE_MATERIALS], ["rateLabour", SAMPLE_LABOUR], ["rateLibrary", SAMPLE_LIBRARY], ["rateItems", SAMPLE_ITEMS]];
const sampleCount = () => SAMPLE_SETS.reduce((n, [c]) => n + data[c].filter(isSample).length, 0);
const loadSamples = () => {
  let added = 0;
  SAMPLE_SETS.forEach(([c, rows]) => rows.forEach((row) => {
    if (data[c].some((x) => x.id === row.id)) return; // already there, or replaced by your own rate
    put(c, JSON.parse(JSON.stringify(row)));
    added += 1;
  }));
  saveSettings({ rateBook: { ...(data.settings.rateBook || {}), samplesLoaded: today() } });
  if (added) note(`loaded ${added} sample rates into the rate book (${SAMPLE_SOURCE})`);
  return added;
};
const removeSamples = () => {
  let removed = 0;
  SAMPLE_SETS.forEach(([c]) => data[c].filter(isSample).forEach((row) => { del(c, row.id); removed += 1; }));
  if (removed) note(`removed ${removed} sample rates from the rate book`);
  return removed;
};
// Seeded once into an empty rate book. After that, only the button loads them again.
const seedSamplesOnce = () => {
  const empty = SAMPLE_SETS.every(([c]) => !data[c].length);
  if (empty && !(data.settings.rateBook || {}).samplesLoaded) loadSamples();
};
const sampleBanner = () => {
  const n = sampleCount();
  if (!n) return "";
  return `<div class="banner warn">${icon("alert", 16)}<span><b>${n} sample rates</b> from the Master Rate Sheet (Mumbai quotes, 2024-25) are loaded so you can see how the book works. Never quote from them: replace each with your own quote (open it, type your price, set "Sample row" to No), or remove them all. They are left out of the copy block.</span><button class="btn small" data-remove-samples>Remove sample rates</button></div>`;
};
// Drawer field shown only on a sample row, so it can be marked as your own once replaced
const sampleField = (existing) => (isSample(existing) ? [{ key: "sample", label: "Sample row", type: "select", options: [{ id: "yes", label: "Yes: a sample. Never quote from it" }, { id: "no", label: "No: I've replaced it with my own rate" }] }] : []);
const sampleOut = (out) => (out.sample === "no" ? { ...out, sample: "" } : out);

const gradeLabel = (g) => (g === "All grades" ? g : `${g} · ${rs().grades[g] || ""}`);

// ---------------------------------------------------------------------------
// Materials

const MATERIAL_SPEC = () => [
  { key: "name", label: "Material", required: true, placeholder: "Commercial ply 18 mm, 8x4", hint: "with thickness and size" },
  { key: "category", label: "Category", type: "select", options: CATEGORIES.map((c) => ({ id: c[0], label: `${c[0]}${c[1] ? ` · ${c[1]}% wastage` : ""}` })), blank: "Pick…", half: true },
  { key: "brand", label: "Brand / spec", half: true, placeholder: "Local MR, IS 303" },
  { key: "soldBy", label: "Sold by", type: "select", options: SOLD_BY.map((s) => s[0]), blank: "Pick…", half: true, hint: "the unit on the quote" },
  { key: "price", label: "Price you'll use (₹ per sold unit)", type: "number", half: true },
  { key: "gstIncl", label: "GST in the price?", type: "select", options: [{ id: "incl", label: "Inclusive" }, { id: "excl", label: "Exclusive (plus GST)" }], blank: "Pick…", half: true },
  { key: "gst", label: "GST %", type: "number", half: true, placeholder: String(rs().gstMaterial), hint: "blank = usual" },
  { key: "delivery", label: "Delivery on the vendor's bill, per sold unit (₹)", type: "number", half: true },
  { key: "usedIn", label: "Used in (unit)", type: "select", options: UNITS, blank: "Pick…", half: true, hint: "what you measure on a drawing" },
  { key: "perSold", label: "How many used units in 1 sold unit", type: "number", half: true, hint: "blank = fixed size" },
  { key: "wastage", label: "Wastage %", type: "number", half: true, hint: "blank = category" },
  { key: "coats", label: "Coats (only if the cover is for 1 coat)", type: "number", half: true, placeholder: "1" },
  { key: "date", label: "Date of this price", type: "date", half: true },
  { key: "source", label: "Source", half: true, placeholder: "Actual bill, project, month" },
  { key: "mrp", label: "List price (MRP) ₹", type: "number", half: true, hint: "instead of a price" },
  { key: "discount", label: "My discount %", type: "number", half: true },
  { key: "quote1", label: "Other quote 1 (₹)", type: "number", half: true },
  { key: "quote2", label: "Other quote 2 (₹)", type: "number", half: true },
  { key: "notes", label: "Notes", type: "textarea", rows: 2 },
];

const openMaterial = (id, defaults = {}) => {
  const existing = id ? data.rateMaterials.find((m) => m.id === id) : null;
  openDrawer({
    title: existing ? existing.name : "New material",
    subtitle: "Type the price exactly as the shop quoted it. The sheet adds delivery, wastage and GST and gives the cost per sold unit and per used unit.",
    spec: [...sampleField(existing), ...MATERIAL_SPEC()],
    values: existing || { date: today(), coats: 1, gstIncl: "incl", ...defaults },
    after: '<div class="panel" style="margin-top:14px" data-preview></div>',
    bind: (el) => {
      const preview = () => {
        const v = {};
        $$("[data-key]", el).forEach((f) => { v[f.dataset.key] = f.type === "number" ? (f.value === "" ? "" : Number(f.value)) : f.value.trim(); });
        const r = materialRow(v, rs(), today());
        const fixedK = fixedPerSold(v.soldBy, v.usedIn);
        $("[data-preview]", el).innerHTML = `<p class="small"><b>Cost per sold unit:</b> ${inr(r.n)} per ${esc(v.soldBy || "–")} · <b>Cost per used unit (wastage in):</b> ${inr(r.o)} per ${esc(v.usedIn || "–")}</p>
          <p class="small muted">${fixedK ? `1 ${esc(v.soldBy)} = ${fixedK} ${esc(v.usedIn)} (fixed). ` : ""}Wastage ${r.wastage}% · GST ${r.gst}% · coats ${r.coats}</p>${checkPill(r.check)}`;
      };
      el.addEventListener("input", preview);
      el.addEventListener("change", preview);
      preview();
    },
    onSave: (out) => {
      put("rateMaterials", { ...(existing || { id: uid("rm_") }), ...sampleOut(out) });
      app.render();
    },
    onDelete: existing ? () => { del("rateMaterials", existing.id); app.render(); } : null,
  });
};

const materialsTab = (box) => {
  const s = rs();
  const list = [...data.rateMaterials].sort((a, b) => (a.category || "").localeCompare(b.category || "") || a.name.localeCompare(b.name));
  box.innerHTML = `<div class="panel"><div class="panel-row"><h2 class="panel-title">Materials</h2><button class="btn small primary" data-new-material>${icon("plus", 14)} Material</button></div>
    <p class="small muted">1 row for each thing you buy, at what you pay. No margin here. A new row whenever the price is different: another thickness, sheet size or brand.</p>
    ${list.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Material</th><th>Sold by</th><th class="num">Price</th><th class="num">Cost / sold unit</th><th class="num">Cost / used unit</th><th>Date</th><th>Check</th></tr></thead><tbody>${list.map((m) => {
      const r = materialRow(m, s, today());
      return `<tr class="clickable" data-material="${m.id}"><td><b>${esc(m.name)}</b>${samplePill(m)}<div class="small muted">${esc([m.category, m.brand].filter(Boolean).join(" · "))}</div></td><td class="small">${esc(m.soldBy || "")}</td><td class="num">${inr(m.price === "" || m.price === undefined ? null : m.price)}</td><td class="num">${inr(r.n)}</td><td class="num"><b>${inr(r.o)}</b><div class="small muted">per ${esc(m.usedIn || "")}</div></td><td class="small">${m.date ? fmtDate(m.date, { year: true }) : "–"}</td><td>${checkPill(r.check)}</td></tr>`;
    }).join("")}</tbody></table></div>` : emptyState({ iconName: "folder", title: "No materials yet", text: "Start with the 15 to 20 materials you buy most, from your latest quotes or bills.", action: '<button class="btn primary" data-new-material>Add a material</button>' })}</div>`;
};

// ---------------------------------------------------------------------------
// Labour

const LABOUR_SPEC = () => [
  { key: "name", label: "Work or worker", required: true, placeholder: "Light point", hint: "with size, position or skill" },
  { key: "trade", label: "Trade", type: "select", options: TRADES, blank: "Pick…", half: true },
  { key: "way", label: "How do they charge you?", type: "select", options: LABOUR_WAYS.map((w) => w[0]), blank: "Pick…", half: true },
  { key: "rate", label: "Rate (₹)", type: "number", half: true, hint: "as quoted" },
  { key: "unit", label: "Unit (only for Some other way)", type: "select", options: UNITS, blank: "–", half: true },
  { key: "helpers", label: "Helpers with this worker", type: "number", half: true, hint: "Per day only" },
  { key: "helperRate", label: "Helper's day rate (₹)", type: "number", half: true },
  { key: "includes", label: "What does the rate include?", type: "select", options: INCLUDES, blank: "Pick…" },
  { key: "pointIncludes", label: "1 point includes / 1 job is / his own way", placeholder: "Wire from the board to the light, conduit, box and a basic switch" },
  { key: "notIncluded", label: "Not included (in his words)", placeholder: "Light fittings, refilling of chases, debris removal" },
  { key: "gst", label: "GST %", type: "number", half: true, placeholder: String(rs().gstLabour), hint: "blank = usual" },
  { key: "gstIncl", label: "GST in the rate?", type: "select", options: [{ id: "incl", label: "Inclusive" }, { id: "excl", label: "Exclusive (plus GST)" }], blank: "–", half: true },
  { key: "date", label: "Date of this rate", type: "date", half: true },
  { key: "source", label: "Source (contractor, site)", half: true },
  { key: "measures", label: "How he measures, in his words", placeholder: "Full wall, openings not taken out" },
  { key: "notes", label: "Notes", type: "textarea", rows: 2 },
];

const openLabour = (id) => {
  const existing = id ? data.rateLabour.find((l) => l.id === id) : null;
  openDrawer({
    title: existing ? existing.name : "New labour rate",
    subtitle: "Record the rate in the words it was quoted in. Always ask \"per sq ft of what?\".",
    spec: [...sampleField(existing), ...LABOUR_SPEC()],
    values: existing || { date: today() },
    after: '<div class="panel" style="margin-top:14px" data-preview></div>',
    bind: (el) => {
      const preview = () => {
        const v = {};
        $$("[data-key]", el).forEach((f) => { v[f.dataset.key] = f.type === "number" ? (f.value === "" ? "" : Number(f.value)) : f.value.trim(); });
        const r = labourRow(v, rs(), today());
        $("[data-preview]", el).innerHTML = `<p class="small"><b>Cost to you:</b> ${inr(r.cost)} per ${esc(r.unit || "–")}</p>${checkPill(r.check)}`;
      };
      el.addEventListener("input", preview);
      el.addEventListener("change", preview);
      preview();
    },
    onSave: (out) => {
      put("rateLabour", { ...(existing || { id: uid("rl_") }), ...sampleOut(out) });
      app.render();
    },
    onDelete: existing ? () => { del("rateLabour", existing.id); app.render(); } : null,
  });
};

const labourTab = (box) => {
  const s = rs();
  const list = [...data.rateLabour].sort((a, b) => (a.trade || "").localeCompare(b.trade || "") || a.name.localeCompare(b.name));
  box.innerHTML = `<div class="panel"><div class="panel-row"><h2 class="panel-title">Labour</h2><button class="btn small primary" data-new-labour>${icon("plus", 14)} Labour rate</button></div>
    <p class="small muted">Every kind of work you pay for: workers, contractors, hire, debris trucks, carrying up, a supervisor. Read "Not included" before you compare 2 quotes.</p>
    ${list.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Work</th><th>Charges</th><th class="num">Rate</th><th class="num">Cost to you</th><th>Includes</th><th>Date</th><th>Check</th></tr></thead><tbody>${list.map((l) => {
      const r = labourRow(l, s, today());
      return `<tr class="clickable" data-labour="${l.id}"><td><b>${esc(l.name)}</b>${samplePill(l)}<div class="small muted">${esc(l.trade || "")}</div></td><td class="small">${esc(l.way || "")}</td><td class="num">${inr(l.rate === "" ? null : l.rate)}</td><td class="num"><b>${inr(r.cost)}</b><div class="small muted">per ${esc(r.unit)}</div></td><td class="small">${esc((INCLUDES.find((i) => i.id === l.includes) || {}).label?.split(" (")[0] || "–")}</td><td class="small">${l.date ? fmtDate(l.date, { year: true }) : "–"}</td><td>${checkPill(r.check)}</td></tr>`;
    }).join("")}</tbody></table></div>` : emptyState({ iconName: "users", title: "No labour rates yet", text: "Enter the workers and contractors you use most, in the words they quote in.", action: '<button class="btn primary" data-new-labour>Add a labour rate</button>' })}</div>`;
};

// ---------------------------------------------------------------------------
// Item builder

const blankLine = () => ({ from: "", name: "", qty: "", count: "", rate: "", wastage: "", kind: "", margin: "yes", pctOn: "", fromLine: "", toLine: "", note: false });
const blankItem = (extra = {}) => ({ id: uid("ri_"), name: "", trade: "", grade: "A3", measure: "", sizeUnit: "ftin", unit: "", count: 1, sides: 2, dims: {}, lines: Array.from({ length: 6 }, blankLine), ...extra });

const pricedItems = () => new Map(data.rateItems.map((item) => [item.id, { item, result: priceItem(item, book()) }]));

const itemsTab = (box) => {
  const list = [...data.rateItems].sort((a, b) => (a.trade || "").localeCompare(b.trade || "") || (a.name || "").localeCompare(b.name || ""));
  const b = book();
  box.innerHTML = `<div class="panel"><div class="panel-row"><h2 class="panel-title">Item builder</h2><button class="btn small primary" data-new-item>${icon("plus", 14)} New item</button></div>
    <p class="small muted">Build 1 finished item from what goes into 1 real piece: 5 sheets, 12 hinges, 8 days. The total ÷ the size is the cost rate. Prices follow the Materials and Labour lists live; the Library keeps the rate of the day you send it.</p>
    ${list.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Item</th><th>Grade</th><th class="num">Quantity</th><th class="num">Cost rate</th><th class="num">Client rate</th><th>Check</th></tr></thead><tbody>${list.map((item) => {
      const r = priceItem(item, b);
      return `<tr class="clickable" data-go="#/rates/items/${item.id}"><td><b>${esc(item.name || "Untitled item")}</b>${samplePill(item)}<div class="small muted">${esc(item.trade || "")}</div></td><td>${esc(item.grade || "")}</td><td class="num">${r.qty ?? "–"} ${esc(item.unit || "")}</td><td class="num"><b>${inr(r.costRate)}</b></td><td class="num">${inr(r.clientRate, 0)}</td><td>${checkPill(r.check)}</td></tr>`;
    }).join("")}</tbody></table></div>` : emptyState({ iconName: "tasks", title: "No items yet", text: "Build 1 item you sell often, such as a wardrobe or a tiled floor. Add materials and labour first so their prices can be picked.", action: '<button class="btn primary" data-new-item>Build an item</button>' })}</div>`;
};

const inputCell = (key, value, { type = "text", list, cls = "", ph = "" } = {}) => {
  if (Array.isArray(list)) return `<select data-f="${key}" class="${cls}">${optionsHTML(list, value ?? "", { blank: ph || "–" })}</select>`;
  return `<input data-f="${key}" type="${type}" ${type === "number" ? 'step="any" inputmode="decimal"' : ""} value="${esc(value ?? "")}" placeholder="${esc(ph)}" class="${cls}">`;
};

const FROM = [{ id: "material", label: "Material" }, { id: "labour", label: "Labour" }, { id: "library", label: "Library item" }, { id: "typed", label: "Typed line" }, { id: "pct", label: "% of lines above" }, { id: "discount", label: "Less discount %" }];
const PCT_ON = [{ id: "material", label: "Material lines" }, { id: "labour", label: "Labour lines" }, { id: "all", label: "All lines above" }, { id: "range", label: "Lines from and to" }];

const linesHTML = (item, result) => {
  const names = {
    material: [...new Set(data.rateMaterials.map((m) => m.name))].sort(),
    labour: [...new Set(data.rateLabour.map((l) => l.name))].sort(),
    library: [...new Set(data.rateLibrary.filter((r) => !r.labourOnly).map((r) => r.name))].sort(),
  };
  return `<div class="table-wrap"><table class="table compact rate-lines"><thead><tr><th>#</th><th>From</th><th>Name, or what the typed line is</th><th class="num">How many</th><th>You count</th><th>Unit</th><th class="num">Rate (₹) or %</th><th class="num">Wastage %</th><th>Kind</th><th>Margin?</th><th>% applies to</th><th class="num">Amount</th><th>Note?</th><th></th></tr></thead><tbody>
  ${item.lines.map((line, i) => {
    const r = result.lines[i] || {};
    const pct = line.from === "pct" || line.from === "discount";
    const pick = names[line.from];
    const rateAuto = ["material", "labour", "library"].includes(line.from) && line.rate === "";
    return `<tr data-line="${i}" class="${r.check?.level === "fix" ? "line-fix" : r.check?.level === "check" ? "line-check" : ""}" title="${esc(r.check && !r.empty ? r.check.msg : "")}">
      <td class="small muted">${i + 1}</td>
      <td>${inputCell("from", line.from, { list: FROM })}</td>
      <td>${pick ? `<input data-f="name" list="rl-${line.from}" value="${esc(line.name)}" placeholder="Pick or type the exact name">` : inputCell("name", line.name, { ph: pct ? "e.g. Carpenter's labour" : "What it is" })}</td>
      <td class="num">${pct ? "" : inputCell("qty", line.qty, { type: "number", cls: "num" })}</td>
      <td>${line.from === "material" ? inputCell("count", line.count || "buy", { list: [{ id: "buy", label: "What you buy" }, { id: "in", label: "What goes in" }] }) : line.from === "labour" ? inputCell("count", line.count || "in", { list: [{ id: "in", label: "What goes in" }, { id: "buy", label: "What you buy" }] }) : ""}</td>
      <td class="small">${line.from === "typed" ? inputCell("unit", line.unit, { list: UNITS }) : esc(r.unit || "")}</td>
      <td class="num">${inputCell("rate", line.rate, { type: "number", cls: "num", ph: rateAuto && r.rate !== null && r.rate !== undefined ? r2(r.rate).toString() : "" })}</td>
      <td class="num">${line.from === "material" && (line.count || "buy") === "in" ? inputCell("wastage", line.wastage, { type: "number", cls: "num", ph: r.wastage ?? "" }) : ""}</td>
      <td>${inputCell("kind", line.kind, { list: KINDS, ph: r.kind && !line.kind ? (KINDS.find((k) => k.id === r.kind) || {}).label : "–" })}</td>
      <td>${inputCell("margin", line.margin === false ? "no" : line.margin || "yes", { list: [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] })}</td>
      <td>${pct ? `${inputCell("pctOn", line.pctOn, { list: PCT_ON })}${line.pctOn === "range" ? `<div class="range">${inputCell("fromLine", line.fromLine, { type: "number", ph: "from" })}${inputCell("toLine", line.toLine, { type: "number", ph: "to" })}</div>` : ""}` : ""}</td>
      <td class="num">${r.empty ? "" : r.check?.level === "fix" ? '<b class="bad">FIX</b>' : inr(r.amount)}</td>
      <td><input type="checkbox" data-f="note" ${line.note ? "checked" : ""} aria-label="Show in Rate assumes"></td>
      <td><button type="button" class="icon-btn small" data-rm-line="${i}" aria-label="Remove line">${icon("x", 14)}</button></td></tr>`;
  }).join("")}</tbody></table></div>
  <datalist id="rl-material">${names.material.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
  <datalist id="rl-labour">${names.labour.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
  <datalist id="rl-library">${names.library.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
  <div class="panel-actions"><button class="btn small" data-add-line>${icon("plus", 14)} Add a line</button></div>`;
};

const resultHTML = (item, r) => {
  const s = rs();
  const lineNote = (l) => `<div class="small"><b>Line ${l.no}:</b> ${esc(l.check.msg)}</div>`;
  return `<div class="kpis">
      <div class="kpi"><span class="k">Total cost</span><b>${inr(r.check.level === "fix" ? null : r.total)}</b><span class="small muted">Material ${inr(r.totals.material, 0)} · Labour ${inr(r.totals.labour, 0)} · Other ${inr(r.totals.other, 0)}${r.totals.sf ? ` · Supply & fix ${inr(r.totals.sf, 0)}` : ""}</span></div>
      <div class="kpi"><span class="k">Cost rate per ${esc(item.unit || "unit")}</span><b>${inr(r.costRate)}</b><span class="small muted">${r.perUnit ? `material ${inr(r.perUnit.material)} · labour ${inr(r.perUnit.labour)} · other ${inr(r.perUnit.other + r.perUnit.sf)}` : "no rate while something says FIX"}</span></div>
      <div class="kpi"><span class="k">Client rate, before GST</span><b>${inr(r.clientRate, 0)}</b><span class="small muted">${r.before !== null ? `${inr(r.before)} before rounding up to ₹${r.step}. ` : ""}${(r.onCost * 100).toFixed(1)}% on cost = ${(r.ofPrice * 100).toFixed(1)}% of the client's price</span></div>
    </div>
    <div class="form-grid compact-grid">
      <label class="field half"><span class="lbl">Running cost % for this item</span>${inputCell("overhead", item.overhead, { type: "number", ph: String(s.overhead) })}</label>
      <label class="field half"><span class="lbl">Profit %</span>${inputCell("profit", item.profit, { type: "number", ph: String(s.profit) })}</label>
      <label class="field half"><span class="lbl">Round up to (₹)</span>${inputCell("round", item.round, { type: "number", ph: String(r.step) })}</label>
    </div>
    <div class="banner ${r.check.level === "ok" ? "ok" : r.check.level === "check" ? "warn" : "bad"}">${esc(r.check.msg)}</div>
    ${r.lines.filter((l) => !l.empty && l.check.level !== "ok").map(lineNote).join("")}
    ${r.share ? `<p class="small muted">${esc(r.share)}</p>` : ""}
    <p class="small"><b>Rate assumes:</b> ${esc(r.assumes)}</p>`;
};

const sizeHTML = (item) => {
  const labels = sizeLabels(item.measure);
  const d = item.dims || {};
  const ftin = (item.sizeUnit || "ftin") === "ftin";
  const keys = ["a", "b", "c"];
  return labels.map((lab, i) => `<label class="field half"><span class="lbl">${esc(lab)} (${ftin ? "ft + in" : esc(item.sizeUnit)})</span><span class="pair">${inputCell(`dims.${keys[i]}`, d[keys[i]], { type: "number", ph: ftin ? "ft" : item.sizeUnit })}${ftin ? inputCell(`dims.${keys[i]}i`, d[`${keys[i]}i`], { type: "number", ph: "in" }) : ""}</span></label>`).join("");
};

const sendToLibrary = async (item, r, labourOnly = false) => {
  if (r.check.level === "fix") { toast("This item still has something to fix.", { error: true }); return; }
  if (labourOnly && r.labourOnly === null) { toast("This item has no labour-only version (it needs labour and material lines, and no supply-and-fix line).", { error: true }); return; }
  const name = labourOnly ? `${item.name} — labour only` : item.name;
  const mine = data.rateLibrary.find((x) => x.itemId === item.id && Boolean(x.labourOnly) === labourOnly);
  const clash = data.rateLibrary.find((x) => x.name === name && x.grade === item.grade && x.id !== mine?.id);
  if (clash && !(await confirmBox({ title: "Replace the library row?", message: `The library already has “${name}” in grade ${item.grade} at ${inr(Number(clash.rate))} per ${clash.unit}${clash.itemId ? "" : " (typed in, not from this item)"}. Replace it with ${inr(labourOnly ? r.labourOnly : r.costRate)} per ${item.unit}?`, confirmLabel: "Replace" }))) return;
  const target = mine || clash;
  const row = {
    ...(target || { id: uid("rb_") }),
    name, trade: item.trade, grade: item.grade, unit: item.unit,
    type: labourOnly ? "Work Only" : r.type,
    rate: r2(labourOnly ? r.labourOnly : r.costRate),
    mat: labourOnly ? 0 : r2(r.perUnit.material), lab: r2(r.perUnit.labour), other: labourOnly ? 0 : r2(r.perUnit.other + r.perUnit.sf),
    rateType: target?.rateType || "Fixed",
    measured: item.measure === "My own way (write it)" ? item.ownWay : item.measure,
    assumes: r.assumes, notIncluded: item.notIncluded || "",
    source: "Item builder", date: today(), itemId: item.id, labourOnly,
    sample: r.lines.some((l) => /sample rate/.test(l.check?.msg || "")) ? "yes" : "",
  };
  if (labourOnly) row.mat = 0;
  if (Math.abs(row.mat + row.lab + row.other - row.rate) > 0.02) row.other = r2(row.rate - row.mat - row.lab);
  if (mine && clash && clash.id !== mine.id) del("rateLibrary", clash.id);
  put("rateLibrary", row);
  note(`${target ? "updated" : "added"} ${name} (${item.grade}) in the rate library at ${inr(row.rate)} per ${row.unit}`);
  toast(`${target ? "Updated" : "Added to"} the library: ${inr(row.rate)} per ${row.unit}.`);
};

const renderItemEditor = (root, id) => {
  const found = data.rateItems.find((x) => x.id === id);
  if (!found) {
    root.innerHTML = emptyState({ iconName: "tasks", title: "Item not found", text: "It may have been deleted.", action: '<a class="btn" href="#/rates/items">Back to items</a>' });
    return;
  }
  const item = JSON.parse(JSON.stringify(found));
  item.lines = item.lines || [];
  let timer = null;
  const save = () => { clearTimeout(timer); timer = setTimeout(() => put("rateItems", JSON.parse(JSON.stringify(item))), 500); };
  const result = () => priceItem(item, book());
  const s = rs();

  root.innerHTML = `
    <a class="back" href="#/rates/items">${icon("chevronLeft", 14)} Item builder</a>
    <div class="panel"><h2 class="panel-title">Step 1 · What are you building, and how is it measured?</h2>
      <div class="form-grid">
        <label class="field"><span class="lbl">Item name <em>no grade or finish in the name</em></span>${inputCell("name", item.name, { ph: "Wardrobe, hinged, 2 ft deep, 6 drawers" })}</label>
        <label class="field half"><span class="lbl">Trade</span>${inputCell("trade", item.trade, { list: TRADES })}</label>
        <label class="field half"><span class="lbl">Grade</span>${inputCell("grade", item.grade, { list: GRADES.map((g) => ({ id: g, label: gradeLabel(g) })) })}</label>
        <label class="field half"><span class="lbl">How is this item measured?</span>${inputCell("measure", item.measure, { list: MEASURES })}</label>
        <label class="field half"><span class="lbl">Unit of the rate</span>${inputCell("unit", item.unit, { list: UNITS })}</label>
        <label class="field half"><span class="lbl">Sizes are typed in</span>${inputCell("sizeUnit", item.sizeUnit || "ftin", { list: [{ id: "ftin", label: "ft and in" }, { id: "mm", label: "mm" }, { id: "m", label: "m" }] })}</label>
        <label class="field half"><span class="lbl">How many of this size</span>${inputCell("count", item.count, { type: "number", ph: "1" })}</label>
        <div data-sizes class="form-grid wide-span"></div>
        <label class="field half"><span class="lbl">Quantity this item is built for</span>${inputCell("qtyOverride", item.qtyOverride, { type: "number" })}<span class="small muted" data-qty-hint></span></label>
        <label class="field half"><span class="lbl">Who makes it? <em>optional, furniture</em></span>${inputCell("maker", item.maker, { list: MAKERS })}</label>
        <label class="field"><span class="lbl">Not included</span>${inputCell("notIncluded", item.notIncluded, { ph: "Loft, mirror, lights inside, PU or polish" })}</label>
      </div>
      <p class="small muted" data-measure-hint></p>
    </div>
    <div class="panel"><h2 class="panel-title">Step 2 · What goes into 1 real piece?</h2>
      <p class="small muted">Count whole pieces you buy (5 sheets: no wastage added), or measure what goes in from the drawing (120 sq ft of tile: wastage added). Labour is paid on what goes in.</p>
      <div data-lines></div></div>
    <div class="panel"><h2 class="panel-title">Step 3 · The result</h2><div data-result></div></div>
    <div class="panel"><h2 class="panel-title">Step 4 · Send this rate to the library</h2>
      <p class="small muted">The library stores the cost rate (no margin) with today's date. Send again after prices change; the library row turns orange when it falls behind this item.</p>
      <div class="panel-actions"><button class="btn primary" data-send>${icon("upload", 15)} Send to item library</button><button class="btn" data-send-labour>Send labour-only version too</button><button class="btn" data-duplicate>${icon("copy", 15)} Duplicate for another grade</button>${isSample(item) ? '<button class="btn" data-own-item title="Keeps it when sample rates are removed">This is my own item now</button>' : ""}<span class="grow"></span><button class="btn danger ghost" data-delete-item>${icon("trash", 15)} Delete item</button></div></div>`;

  const drawSizes = () => {
    $("[data-sizes]", root).innerHTML = `${sizeHTML(item)}${item.measure === "Front + sides" ? `<label class="field half"><span class="lbl">Sides counted (0, 1 or 2)</span>${inputCell("sides", item.sides, { type: "number", ph: "2" })}</label>` : ""}${item.measure === "My own way (write it)" ? `<label class="field"><span class="lbl">My own way of measuring</span>${inputCell("ownWay", item.ownWay, { ph: "Front, lofts counted at 50%" })}</label>` : ""}`;
    $("[data-measure-hint]", root).textContent = measureHint(item.measure);
  };
  const drawResult = () => {
    const r = result();
    const { worked } = itemQuantity(item);
    $("[data-qty-hint]", root).textContent = worked !== null ? `Worked out from the sizes: ${worked} ${item.unit || ""}. Type over it only if your way gives a different number.` : "Type the quantity for Weight or My own way.";
    $("[data-qty-hint]", root).previousElementSibling.placeholder = worked ?? "";
    $("[data-result]", root).innerHTML = resultHTML(item, r);
    // refresh amounts and line states without rebuilding the inputs
    $$("[data-line]", root).forEach((tr) => {
      const l = r.lines[Number(tr.dataset.line)];
      if (!l) return;
      tr.className = l.check?.level === "fix" && !l.empty ? "line-fix" : l.check?.level === "check" ? "line-check" : "";
      tr.title = l.empty ? "" : l.check.msg;
      const cells = tr.children;
      cells[11].innerHTML = l.empty ? "" : l.check.level === "fix" ? '<b class="bad">FIX</b>' : inr(l.amount);
    });
    return r;
  };
  const drawLines = () => { $("[data-lines]", root).innerHTML = linesHTML(item, result()); drawResult(); };
  drawSizes();
  drawLines();

  const setPath = (key, value) => {
    if (key.startsWith("dims.")) { item.dims = { ...(item.dims || {}), [key.slice(5)]: value }; return; }
    item[key] = value;
  };
  const read = (el) => (el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value);

  const onField = (e, structural) => {
    const el = e.target.closest("[data-f]");
    if (!el) return;
    const tr = el.closest("[data-line]");
    const key = el.dataset.f;
    if (tr) {
      const line = item.lines[Number(tr.dataset.line)];
      line[key] = read(el);
      if (key === "from") { line.name = ""; line.rate = ""; line.kind = ""; line.count = ""; line.pctOn = ""; }
      save();
      if (structural && ["from", "count", "pctOn"].includes(key)) drawLines(); else drawResult();
      return;
    }
    setPath(key, read(el));
    save();
    if (structural && ["measure", "sizeUnit", "grade"].includes(key)) { drawSizes(); drawLines(); } else drawResult();
  };
  root.addEventListener("input", (e) => onField(e, false));
  root.addEventListener("change", (e) => onField(e, true));
  root.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-add-line]")) { item.lines.push(blankLine()); save(); return drawLines(); }
    const rm = t.closest("[data-rm-line]");
    if (rm) { item.lines.splice(Number(rm.dataset.rmLine), 1); save(); return drawLines(); }
    if (t.closest("[data-send]")) { clearTimeout(timer); put("rateItems", JSON.parse(JSON.stringify(item))); return sendToLibrary(item, result(), false); }
    if (t.closest("[data-send-labour]")) { clearTimeout(timer); put("rateItems", JSON.parse(JSON.stringify(item))); return sendToLibrary(item, result(), true); }
    if (t.closest("[data-own-item]")) {
      clearTimeout(timer);
      item.sample = "";
      put("rateItems", JSON.parse(JSON.stringify(item)));
      toast("Marked as your own item. Removing the sample rates keeps it; swap its sample lines for your own materials and labour.");
      app.render();
      return;
    }
    if (t.closest("[data-duplicate]")) {
      clearTimeout(timer);
      put("rateItems", JSON.parse(JSON.stringify(item)));
      const copy = { ...JSON.parse(JSON.stringify(item)), id: uid("ri_"), grade: "", sample: "" };
      put("rateItems", copy);
      toast("Copy made. Pick its grade and change the lines that differ.");
      location.hash = `#/rates/items/${copy.id}`;
      return;
    }
    if (t.closest("[data-delete-item]")) {
      if (!(await confirmBox({ title: `Delete “${item.name || "this item"}”?`, message: "Rates already sent to the library stay there as fixed rates.", confirmLabel: "Delete", danger: true }))) return;
      clearTimeout(timer);
      del("rateItems", item.id);
      data.rateLibrary.filter((x) => x.itemId === item.id).forEach((x) => put("rateLibrary", { ...x, itemId: "" }));
      location.hash = "#/rates/items";
    }
  });
};

// ---------------------------------------------------------------------------
// Library

const LIBRARY_SPEC = () => [
  { key: "name", label: "Item name (same name for every grade)", required: true },
  { key: "trade", label: "Trade", type: "select", options: TRADES, blank: "Pick…", half: true },
  { key: "grade", label: "Grade", type: "select", options: GRADES.map((g) => ({ id: g, label: gradeLabel(g) })), blank: "Pick…", half: true },
  { key: "unit", label: "Unit", type: "select", options: UNITS, blank: "Pick…", half: true },
  { key: "type", label: "Type", type: "select", options: LIB_TYPES, blank: "–", half: true },
  { key: "rate", label: "Cost rate (₹ per unit), no margin", type: "number", half: true },
  { key: "rateType", label: "Rate type", type: "select", options: RATE_TYPES, half: true },
  { key: "mat", label: "Material per unit", type: "number", half: true },
  { key: "lab", label: "Labour per unit", type: "number", half: true },
  { key: "other", label: "Supply & fix / other per unit", type: "number", half: true },
  { key: "measured", label: "Measured how", type: "select", options: MEASURES, blank: "–", half: true },
  { key: "assumes", label: "Rate assumes", type: "textarea", rows: 2, placeholder: "Plain ceiling by room area. Drops and coves per running foot, separately" },
  { key: "notIncluded", label: "Not included", placeholder: "Paint, lights, cut-outs" },
  { key: "source", label: "Source", half: true, placeholder: "Contractor quote, or Actual bill, project" },
  { key: "date", label: "Date locked", type: "date", half: true },
  { key: "notes", label: "Notes", type: "textarea", rows: 2 },
];

const openLibraryRow = (id) => {
  const existing = id ? data.rateLibrary.find((x) => x.id === id) : null;
  openDrawer({
    title: existing ? existing.name : "New library rate",
    subtitle: existing?.itemId ? "This row came from the item builder. Change the item and send it again rather than typing over the rate; your own words go in Notes." : "For a contractor's all-in rate there is nothing to build: type it here, at what it costs you.",
    spec: [...sampleField(existing), ...LIBRARY_SPEC()],
    values: existing || { date: today(), rateType: "Fixed", grade: "A3" },
    onSave: (out) => { put("rateLibrary", { ...(existing || { id: uid("rb_") }), ...sampleOut(out) }); app.render(); },
    onDelete: existing ? () => { del("rateLibrary", existing.id); app.render(); } : null,
  });
};

const libUi = { trade: "" };

const toTSV = (rows) => [["Trade", "Item Name", "Type", "Unit", "A1", "A2", "A3", "A4", "Measured how", "Rate type note"], ...rows.map((r) => [r.trade, r.name, r.type, r.unit, r.A1 ?? "", r.A2 ?? "", r.A3 ?? "", r.A4 ?? "", r.measured, r.note])];

const libraryTab = (box) => {
  const b = book();
  const priced = pricedItems();
  const checks = new Map(data.rateLibrary.map((row) => [row.id, libraryRow(row, b, priced)]));
  const list = [...data.rateLibrary].filter((r) => !libUi.trade || r.trade === libUi.trade).sort((a, b2) => (a.trade || "").localeCompare(b2.trade || "") || a.name.localeCompare(b2.name) || (a.grade || "").localeCompare(b2.grade || ""));
  const block = copyBlock(data.rateLibrary, { trade: libUi.trade, skip: (r) => checks.get(r.id)?.level === "fix" || isSample(r) });
  const trades = [...new Set(data.rateLibrary.map((r) => r.trade).filter(Boolean))].sort();
  const counts = { fix: 0, check: 0 };
  checks.forEach((c) => { if (c.level !== "ok") counts[c.level] += 1; });
  box.innerHTML = `
    <div class="kpis">
      <div class="kpi"><span class="k">Library rates</span><b>${data.rateLibrary.length}</b><span class="small muted">${new Set(data.rateLibrary.map((r) => r.name)).size} items</span></div>
      <div class="kpi ${counts.check ? "warn" : ""}"><span class="k">To check</span><b>${counts.check}</b><span class="small muted">old, or behind their item</span></div>
      <div class="kpi ${counts.fix ? "warn" : ""}"><span class="k">To fix</span><b>${counts.fix}</b><span class="small muted">left out of the copy block</span></div>
    </div>
    <div class="panel"><div class="panel-row"><h2 class="panel-title">Item library</h2><span class="grow"></span><select data-lib-trade aria-label="Trade">${optionsHTML(trades, libUi.trade, { blank: "All trades" })}</select><button class="btn small primary" data-new-lib>${icon("plus", 14)} Typed rate</button></div>
      <p class="small muted">Your finished rates at cost, 1 row per item per grade. Never put margin, design fees or contingency here: the estimate adds them.</p>
      ${list.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Item</th><th>Grade</th><th>Unit</th><th class="num">Cost rate</th><th>Type</th><th>Date</th><th>Check</th></tr></thead><tbody>${list.map((r) => `<tr class="clickable" data-lib="${r.id}"><td><b>${esc(r.name)}</b>${samplePill(r)}<div class="small muted">${esc(r.trade || "")}${r.rateType && r.rateType !== "Fixed" ? ` · ${esc(r.rateType)}` : ""}</div></td><td>${esc(r.grade || "")}</td><td>${esc(r.unit || "")}</td><td class="num"><b>${r.rateType === "At actual" ? "At actual" : inr(r.rate === "" ? null : Number(r.rate))}</b></td><td class="small">${esc(r.type || "")}</td><td class="small">${r.date ? fmtDate(r.date, { year: true }) : "–"}</td><td>${checkPill(checks.get(r.id))}</td></tr>`).join("")}</tbody></table></div>` : emptyState({ iconName: "book", title: "The library is empty", text: "Build an item and send it here, or type a contractor's all-in rate.", action: '<a class="btn primary" href="#/rates/items">Build an item</a> <button class="btn" data-load-samples>Load sample rates</button>' })}
    </div>
    <div class="panel"><div class="panel-row"><h2 class="panel-title">Copy block · 4 grades side by side</h2><span class="grow"></span><button class="btn small" data-copy-block ${block.length ? "" : "disabled"}>${icon("copy", 14)} Copy for Sheets / Excel</button><button class="btn small" data-csv ${block.length ? "" : "disabled"}>${icon("download", 14)} CSV</button></div>
      <p class="small muted">Paste into the RATE LIBRARY of an estimate or BOQ, inside the trade's block, with Paste special → Values. An empty cell means that grade has no rate. Rows with a FIX, and sample rows, are left out.</p>
      ${block.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Trade</th><th>Item</th><th>Unit</th>${["A1", "A2", "A3", "A4"].map((g) => `<th class="num">${g}<div class="small muted">${esc(rs().grades[g])}</div></th>`).join("")}<th>Measured how</th></tr></thead><tbody>${block.map((r) => `<tr><td class="small">${esc(r.trade)}</td><td>${esc(r.name)}</td><td>${esc(r.unit)}</td>${["A1", "A2", "A3", "A4"].map((g) => `<td class="num ${r[g] === null ? "cell-empty" : ""}">${r[g] === null ? "" : typeof r[g] === "number" ? inr(r[g]) : esc(r[g])}</td>`).join("")}<td class="small muted">${esc(r.measured)}${r.note ? ` · ${esc(r.note)}` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Nothing to copy yet.</p>'}
    </div>`;
  box._block = block;
};

// ---------------------------------------------------------------------------
// Settings & grades

const settingsTab = (box) => {
  const s = rs();
  const m = marginSummary(s.overhead, s.profit);
  const h = runningCostPercent(s.helper);
  const f = (key, label, hint = "", type = "number") => `<label class="field half"><span class="lbl">${esc(label)}${hint ? ` <em>${esc(hint)}</em>` : ""}</span><input data-s="${key}" type="${type}" ${type === "number" ? 'step="any"' : ""} value="${esc(key.split(".").reduce((o, k) => (o || {})[k], s) ?? "")}"></label>`;
  box.innerHTML = `
    <div class="panel"><h2 class="panel-title">Your studio</h2><div class="form-grid">${f("city", "City these rates are for", "rates belong to a city", "text")}${f("keptBy", "Rates kept by", "", "text")}</div></div>
    <div class="panel"><h2 class="panel-title">Running cost and profit</h2>
      <p class="small muted">Used in exactly 1 place: an item's client rate. Never added into materials, labour or the library. If you only design and the client pays vendors directly, set both to 0 and use the book to check contractor quotes.</p>
      <div class="form-grid">${f("overhead", "Studio running cost %", "usually 10 to 15")}${f("profit", "Profit %", "usually 15 to 25")}</div>
      <p class="small"><b>Together:</b> ${(m.onCost * 100).toFixed(1)}% on your cost = ${(m.ofPrice * 100).toFixed(1)}% of the client's price.</p>
      <h3 class="subhead">Work out your running cost % <span class="small muted">use 1 full year, or 1 normal month, for every figure</span></h3>
      <div class="form-grid">${f("helper.office", "Office running cost (₹)", "rent, salaries, bills, software")}${f("helper.pay", "Your own pay (₹)")}${f("helper.travel", "Your own trips and samples (₹)")}${f("helper.paidOut", "Paid out to vendors, contractors, workers (₹)", "same period, not what you billed")}</div>
      <p class="small">Running cost ${inr(h.total, 0)} ${h.percent !== null ? `÷ paid out = <b>${h.percent.toFixed(1)}%</b> <button class="btn small" data-use-helper="${h.percent.toFixed(1)}">Use ${h.percent.toFixed(1)}%</button>` : "· fill what you paid out to see the %"}</p>
    </div>
    <div class="panel"><h2 class="panel-title">GST, rounding and old rates</h2><div class="form-grid">
      <label class="field half"><span class="lbl">Do you claim GST credit on purchases? <em>registered studios that charge GST: usually Yes</em></span><select data-s="gstCredit">${optionsHTML([{ id: "no", label: "No: purchase GST stays in every cost" }, { id: "yes", label: "Yes: purchase GST is left out of cost" }], s.gstCredit)}</select></label>
      ${f("gstMaterial", "Usual GST % on materials")}${f("gstLabour", "Usual GST % on labour", "many site contractors are unregistered")}
      ${f("roundSmall", "Round client rate up to (₹) below the cut-off")}${f("roundLarge", "Round up to (₹) at or above it")}${f("roundCutoff", "Cut-off (₹)")}
      ${f("oldDays", "Flag a rate as old after (days)", "hardware 60, appliances 30 by category")}
      ${f("shareSiteLow", "Labour share, site-made: low %")}${f("shareSiteHigh", "high %")}${f("shareFactoryLow", "Labour share, factory-made: low %")}${f("shareFactoryHigh", "high %")}
    </div></div>
    <div class="panel"><h2 class="panel-title">Grades</h2>
      <p class="small muted">Rates are stored under A1 (top) to A4 (budget). Write what each grade means in your studio as a specification that can be checked on site (brands and specs, no prices). A cheaper grade must never change marine ply in wet areas, wire size and brand, waterproofing, primer or load-bearing hardware.</p>
      <div class="form-grid">${["A1", "A2", "A3", "A4"].map((g) => `<label class="field half"><span class="lbl">${g} is called</span><input data-s="grades.${g}" type="text" value="${esc(s.grades[g])}"></label><label class="field half"><span class="lbl">${g} means</span><textarea data-s="gradeNotes.${g}" rows="2" placeholder="Ply, laminate, hinges, tiles, paint…">${esc(s.gradeNotes[g])}</textarea></label>`).join("")}</div>
    </div>
    <div class="panel"><h2 class="panel-title">Sample rates</h2>
      <p class="small muted">${esc(SAMPLE_SOURCE)}: ${SAMPLE_MATERIALS.length} materials, ${SAMPLE_LABOUR.length} labour rates, ${SAMPLE_LIBRARY.length} library rows and ${SAMPLE_ITEMS.length} built items (the wardrobe and the tiled floor from the guide). Every row is marked Sample, shows a CHECK, and is left out of the copy block. Use them to learn the method, then replace or remove them.</p>
      <div class="panel-actions"><button class="btn" data-load-samples>Load sample rates</button>${sampleCount() ? ' <button class="btn" data-remove-samples>Remove sample rates</button>' : ""}</div>
    </div>
    <div class="panel-actions"><button class="btn primary" data-save-settings>Save rate settings</button></div>`;
};

const readSettings = (box) => {
  const s = JSON.parse(JSON.stringify(rs()));
  $$("[data-s]", box).forEach((el) => {
    const path = el.dataset.s.split(".");
    const value = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value.trim();
    let o = s;
    path.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; });
    o[path[path.length - 1]] = value;
  });
  return s;
};

// ---------------------------------------------------------------------------
// Page

export const renderRates = (view, tab = "library", itemId = "") => {
  if (!TABS.some(([t]) => t === tab)) tab = "library";
  seedSamplesOnce();
  const root = mount(view, `
    <div class="page-head"><div><h1>Rate book</h1><p>The studio's private price book: what materials and labour really cost, finished item rates by grade, and the client rate with margin. ${rs().city ? `Rates for ${esc(rs().city)}.` : ""}</p></div></div>
    <nav class="tabs" role="tablist">${TABS.map(([t, label, ic]) => `<a role="tab" href="#/rates/${t}" class="${t === tab ? "on" : ""}">${icon(ic, 15)}<span>${label}</span></a>`).join("")}</nav>
    ${sampleBanner()}
    <div data-tab></div>`);
  const box = $("[data-tab]", root);
  if (tab === "items" && itemId) renderItemEditor(box, itemId);
  else if (tab === "items") itemsTab(box);
  else if (tab === "materials") materialsTab(box);
  else if (tab === "labour") labourTab(box);
  else if (tab === "settings") settingsTab(box);
  else libraryTab(box);

  root.addEventListener("click", async (e) => {
    if (e.target.closest("[data-load-samples]")) {
      const n = loadSamples();
      toast(n ? `Loaded ${n} sample rates. Learn from them; never quote from them.` : "The sample rates are already loaded.");
      app.render();
    }
    if (e.target.closest("[data-remove-samples]")) {
      if (!(await confirmBox({ title: "Remove the sample rates?", message: `This removes the ${sampleCount()} rows still marked as samples. Rows you set to "No: I've replaced it" stay. You can load the samples again from Settings & grades.`, confirmLabel: "Remove", danger: true }))) return;
      toast(`Removed ${removeSamples()} sample rates.`);
      if (itemId && !data.rateItems.some((x) => x.id === itemId)) location.hash = "#/rates/items";
      else app.render();
    }
  });
  if (tab === "items" && itemId) return;
  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-lib-trade]")) { libUi.trade = e.target.value; libraryTab(box); }
  });
  root.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest("[data-new-material]")) return openMaterial(null);
    if (t.closest("[data-new-labour]")) return openLabour(null);
    if (t.closest("[data-new-lib]")) return openLibraryRow(null);
    if (t.closest("[data-new-item]")) {
      const item = blankItem();
      put("rateItems", item);
      location.hash = `#/rates/items/${item.id}`;
      return;
    }
    const go = t.closest("[data-go]");
    if (go) { location.hash = go.dataset.go; return; }
    const m = t.closest("[data-material]");
    if (m) return openMaterial(m.dataset.material);
    const l = t.closest("[data-labour]");
    if (l) return openLabour(l.dataset.labour);
    const lib = t.closest("[data-lib]");
    if (lib) return openLibraryRow(lib.dataset.lib);
    if (t.closest("[data-copy-block]")) return copyText(toTSV(box._block).map((r) => r.join("\t")).join("\n"), "Copied. Paste special → Values into the estimate's rate library.");
    if (t.closest("[data-csv]")) {
      const csv = toTSV(box._block).map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `rate-library-${libUi.trade || "all"}-${today()}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }
    const useHelper = t.closest("[data-use-helper]");
    if (useHelper) { $('[data-s="overhead"]', box).value = useHelper.dataset.useHelper; return; }
    if (t.closest("[data-save-settings]")) {
      saveSettings({ rateBook: readSettings(box) });
      toast("Rate settings saved.");
      app.render();
    }
  });
  if (tab === "settings") box.addEventListener("input", () => {
    const s = readSettings(box);
    const mm = marginSummary(s.overhead, s.profit);
    const p = $$("p.small", box).find((x) => x.textContent.startsWith("Together"));
    if (p) p.innerHTML = `<b>Together:</b> ${(mm.onCost * 100).toFixed(1)}% on your cost = ${(mm.ofPrice * 100).toFixed(1)}% of the client's price.`;
  });
};
