// Checks the rate book engine against the worked examples of the Master Rate
// Sheet guide. Run: node scripts/test-rate-engine.mjs
import { materialRow, labourRow, priceItem, libraryRow, copyBlock, marginSummary, runningCostPercent, itemQuantity, isSample } from "../public/admin/studio/rate-engine.js";
import { SAMPLE_MATERIALS, SAMPLE_LABOUR, SAMPLE_LIBRARY, SAMPLE_ITEMS } from "../public/admin/studio/rate-samples.js";

let pass = 0;
let fail = 0;
const near = (a, b, label, tol = 0.006) => {
  if (a !== null && Math.abs(a - b) <= tol) pass += 1;
  else { fail += 1; console.error(`FAIL ${label}: got ${a}, want ${b}`); }
};
const eq = (a, b, label) => {
  if (JSON.stringify(a) === JSON.stringify(b)) pass += 1;
  else { fail += 1; console.error(`FAIL ${label}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); }
};

const today = "2026-12-09";
const settings = {}; // guide defaults: 10% running cost, 20% profit, no GST credit
const M = (name, extra) => ({ name, date: "2026-12-01", gstIncl: "incl", ...extra });

const materials = [
  M("Commercial ply 18 mm, 8x4", { category: "Plywood", soldBy: "Sheet 8x4", usedIn: "SQFT", price: 2720, gst: 0 }),
  M("Commercial ply 12 mm, 8x4", { category: "Plywood", soldBy: "Sheet 8x4", usedIn: "SQFT", price: 2080, gst: 0 }),
  M("Commercial ply 6 mm, 8x3", { category: "Plywood", soldBy: "Sheet 8x3", usedIn: "SQFT", price: 840, gst: 0 }),
  M("Blockboard 25 mm, 8x3", { category: "Blockboard", soldBy: "Sheet 8x3", usedIn: "SQFT", price: 2160, gst: 0 }),
  M("Wood beading", { category: "Timber and beading", soldBy: "Running ft", usedIn: "RFT", price: 12, gst: 0 }),
  M("Laminate 0.8 mm, inside", { category: "Laminate", soldBy: "Sheet 8x4", usedIn: "SQFT", price: 650, gst: 0 }),
  M("Laminate 1 mm, outside", { category: "Laminate", soldBy: "Sheet 8x4", usedIn: "SQFT", price: 2000, gst: 0 }),
  M("Fevicol", { category: "Adhesive", soldBy: "Kg", usedIn: "KG", price: 250, gst: 0 }),
  M("Hinge", { category: "Hardware", soldBy: "Piece", usedIn: "NOS", price: 170, gst: 0 }),
  M("Drawer channel", { category: "Hardware", soldBy: "Set", usedIn: "SET", price: 350, gst: 0 }),
  M("Vitrified tile 4x2", { category: "Tiles, straight lay", soldBy: "Box", usedIn: "SQFT", price: 1440, delivery: 50, perSold: 16 }),
  M("Quartz slab", { category: "Quartz", soldBy: "Slab", usedIn: "SQFT", price: 50000, gst: 18, gstIncl: "excl", perSold: 50 }),
  M("Emulsion", { category: "Paint", soldBy: "Litre", usedIn: "SQFT", price: 350, perSold: 100, coats: 2 }),
  M("Soft-close hinge", { category: "Hardware", soldBy: "Piece", usedIn: "NOS", mrp: 516, discount: 25 }),
];
const labour = [
  { name: "Carpenter with helper", way: "Per day", rate: 1200, helpers: 1, helperRate: 600, includes: "labour", date: "2026-12-01" },
  { name: "Light point", way: "Per point", rate: 685, gst: 18, gstIncl: "excl", includes: "small", pointIncludes: "wire, conduit, box, switch", notIncluded: "fittings", date: "2026-12-01" },
  { name: "Tile laying 4x2", way: "Per sq ft of floor, wall or ceiling done", rate: 110, includes: "small", notIncluded: "tiles", date: "2026-12-01" },
];

// Materials
const find = (n) => materials.find((m) => m.name === n);
near(materialRow(find("Commercial ply 18 mm, 8x4"), settings, today).o, 93.5, "ply per sq ft");
near(materialRow(find("Vitrified tile 4x2"), settings, today).n, 1490, "tile per box");
near(materialRow(find("Vitrified tile 4x2"), settings, today).o, 102.44, "tile per sq ft", 0.01);
near(materialRow(find("Quartz slab"), settings, today).n, 59000, "quartz per slab");
near(materialRow(find("Quartz slab"), settings, today).o, 1180, "quartz per sq ft");
near(materialRow(find("Emulsion"), settings, today).o, 7, "emulsion 2 coats");
near(materialRow(find("Soft-close hinge"), settings, today).n, 387 * 1.0, "list less discount (GST inside)");
near(materialRow({ ...find("Vitrified tile 4x2"), price: 17990, delivery: 0, gst: 18, perSold: 1 }, { gstCredit: "yes" }, today).n, 15245.76, "inclusive divided out with credit", 0.01);
eq(materialRow({ ...find("Vitrified tile 4x2"), perSold: "" }, settings, today).check.level, "fix", "box needs units in 1");
eq(materialRow({ ...find("Hinge"), date: "2026-08-01" }, settings, today).check.msg.startsWith("CHECK: old rate"), true, "hardware old after 60 days");
eq(materialRow({ ...find("Commercial ply 18 mm, 8x4"), quote1: 2650 }, settings, today).check.msg, "CHECK: another quote is lower than the price you use", "lower quote");

// Labour
near(labourRow(labour[0], settings, today).cost, 1800, "carpenter with helper");
near(labourRow(labour[1], settings, today).cost, 808.3, "light point + GST");
eq(labourRow({ ...labour[0], helpers: "" }, settings, today).check.level, "check", "helpers empty");
eq(labourRow({ ...labour[1], gstIncl: "" }, settings, today).check.level, "fix", "GST in rate missing");

// Wardrobe (section 1 of the sample)
const wardrobe = {
  name: "Wardrobe, hinged, 2 ft deep, 6 drawers", trade: "Carpentry", grade: "A3", measure: "Front (width x height, no depth)", unit: "SQFT", sizeUnit: "ftin",
  dims: { a: 6, ai: 0, b: 8, bi: 6 }, maker: "Carpenter on site",
  lines: [
    { from: "material", name: "Commercial ply 18 mm, 8x4", qty: 5 },
    { from: "material", name: "Commercial ply 12 mm, 8x4", qty: 2 },
    { from: "material", name: "Commercial ply 6 mm, 8x3", qty: 3 },
    { from: "material", name: "Blockboard 25 mm, 8x3", qty: 2 },
    { from: "material", name: "Wood beading", qty: 100 },
    { from: "material", name: "Laminate 0.8 mm, inside", qty: 12 },
    { from: "material", name: "Laminate 1 mm, outside", qty: 3, note: true },
    { from: "material", name: "Fevicol", qty: 15 },
    { from: "material", name: "Hinge", qty: 12 },
    { from: "material", name: "Drawer channel", qty: 6 },
    { from: "typed", name: "Handles, lock, stoppers, latch, magnets", qty: 1, rate: 6000, kind: "material" },
    { from: "typed", name: "Nails, screws, tape", qty: 1, rate: 2500, kind: "material" },
    { from: "pct", name: "Carpenter's labour", rate: 40, pctOn: "material", kind: "labour" },
    { from: "pct", name: "Contractor's own profit", rate: 15, pctOn: "all", kind: "other" },
  ],
};
const book = { materials, labour, library: [], settings, today };
const w = priceItem(wardrobe, book);
near(w.qty, 51, "wardrobe quantity");
near(w.totals.material, 55990, "wardrobe material");
near(w.totals.labour, 22396, "wardrobe labour");
near(w.totals.other, 11757.9, "wardrobe other");
near(w.costRate, 1767.53, "wardrobe cost rate", 0.005);
near(w.clientRate, 2350, "wardrobe client rate");
near(w.perUnit.material, 1097.84, "wardrobe material per unit", 0.005);
eq(w.check.level, "ok", "wardrobe check");
eq(w.share, "Labour is 40% of material. Usual for site-made: 25% to 40%.", "labour share line");
eq(w.assumes.includes("Laminate 1 mm, outside at ₹2,000 per Sheet 8x4"), true, "rate assumes note");
near(w.labourOnly, 439.14, "labour-only rate", 0.005);

// Tiled floor (section 2)
const floor = { name: "Floor tiling 4x2", trade: "Flooring & Tiling", grade: "A3", measure: "Floor or ceiling area", unit: "SQFT", dims: { a: 12, b: 10 },
  lines: [{ from: "material", name: "Vitrified tile 4x2", qty: 120, count: "in" }, { from: "labour", name: "Tile laying 4x2", qty: 120 }] };
const f = priceItem(floor, book);
near(f.costRate, 212.44, "floor cost rate", 0.005);
near(f.clientRate, 281, "floor client rate");

// Metres (section 3)
eq(itemQuantity({ measure: "Length along the wall", unit: "METER", sizeUnit: "m", dims: { a: 10 } }).qty, 10, "metres stay metres");

// Pass-through line (section 5): margin only on the lines marked yes
const site = { name: "Site running costs", trade: "Miscellaneous & Site Expenses", grade: "All grades", measure: "Lump sum", unit: "LS",
  lines: [{ from: "typed", name: "Temporary lighting", qty: 1, rate: 41300, kind: "other" }, { from: "typed", name: "Debris truck", qty: 3, rate: 10000, kind: "other", margin: "no" },
    { from: "typed", name: "Covering and cleaning", qty: 1, rate: 16000, kind: "other" }, { from: "typed", name: "Carrying sheets up", qty: 200, rate: 12, kind: "labour" }] };
const st = priceItem(site, book);
near(st.costRate, 89700, "site cost");
near(st.clientRate, 108825, "site client rate");
eq(st.check.level, "check", "mixed margin flagged");

// Broken line
const broken = priceItem({ ...floor, lines: [{ from: "material", name: "No such tile", qty: 1 }] }, book);
eq(broken.check.level, "fix", "unknown name is a FIX");
eq(broken.costRate, null, "no rate while FIX");

// Library
const lib = [
  { id: "a", name: wardrobe.name, trade: "Carpentry", grade: "A3", unit: "SQFT", type: "All-Incl", rate: 1700, date: "2026-12-01", itemId: "w1", measured: "Front (width x height, no depth)" },
  { id: "b", name: "Light point", trade: "Electrical", grade: "A1", unit: "POINT", rate: 1050, date: "2026-12-01", assumes: "wire + switch" },
  { id: "c", name: "Light point", trade: "Electrical", grade: "A3", unit: "POINT", rate: 800, date: "2026-12-01", assumes: "wire + switch" },
  { id: "d", name: "Breaking old tiles", trade: "Civil Work", grade: "All grades", unit: "SQFT", rate: 18, date: "2026-12-01" },
];
const priced = new Map([["w1", { item: { ...wardrobe, id: "w1" }, result: w }]]);
eq(libraryRow(lib[0], { ...book, library: lib }, priced).msg.startsWith("CHECK: its item in the builder now gives ₹1,767.53"), true, "stale library row");
eq(libraryRow({ ...lib[2], id: "x", grade: "A1" }, { ...book, library: lib }, priced).level, "fix", "duplicate name and grade");
const block = copyBlock(lib);
const lp = block.find((r) => r.name === "Light point");
eq([lp.A1, lp.A2, lp.A3], [1050, null, 800], "copy block grades");
eq(block.find((r) => r.name === "Breaking old tiles").A4, 18, "All grades fills every grade");

// Settings helpers
near(marginSummary(10, 20).onCost, 0.32, "margin on cost");
near(marginSummary(10, 20).ofPrice, 0.2424, "margin of price", 0.0005);
near(runningCostPercent({ office: 300000, pay: 300000, travel: 50000, paidOut: 6500000 }).percent, 10, "running cost helper");

// A library line must not price a row that has a FIX (e.g. no rate) at ₹0.
{
  const libNoRate = [{ id: "n1", name: "False ceiling", trade: "Ceiling", grade: "A3", unit: "SQFT", rate: "" }];
  const it = { name: "Room", trade: "Ceiling", grade: "A3", unit: "SQFT", qtyOverride: 100,
    lines: [{ from: "typed", name: "Paint", qty: 100, rate: 20, kind: "material" }, { from: "library", name: "False ceiling", qty: 100 }] };
  const r = priceItem(it, { ...book, library: libNoRate });
  eq(r.lines[1].check.level, "fix", "library row without a rate is a FIX on the line");
  eq(r.check.level, "fix", "and blocks the item");
  eq(priceItem(it, { ...book, library: [{ ...libNoRate[0], rate: 85 }] }).lines[1].amount, 8500, "library row with a rate prices normally");
}

// Sample rates (Master Rate Sheet SAMPLE file): never a FIX, always a CHECK, same numbers as the sheet
{
  const sb = { materials: SAMPLE_MATERIALS, labour: SAMPLE_LABOUR, library: SAMPLE_LIBRARY, settings: {}, today: "2026-12-10" };
  eq(SAMPLE_MATERIALS.every((m) => materialRow(m, {}, sb.today).check.level === "check"), true, "every sample material is a CHECK");
  eq(SAMPLE_LABOUR.every((l) => labourRow(l, {}, sb.today).check.level === "check"), true, "every sample labour rate is a CHECK");
  eq(SAMPLE_LIBRARY.every((r) => libraryRow(r, sb).level === "check"), true, "every sample library row is a CHECK");
  near(materialRow(SAMPLE_MATERIALS.find((m) => m.name === "Quartz counter slab"), {}, sb.today).o, 1180, "sample quartz per sq ft");
  near(labourRow(SAMPLE_LABOUR.find((l) => l.name === "Light point"), {}, sb.today).cost, 808.3, "sample light point");
  const sw = priceItem(SAMPLE_ITEMS[0], sb);
  near(sw.costRate, 1767.53, "sample wardrobe cost rate", 0.005);
  near(sw.labourOnly, 439.14, "sample wardrobe labour only", 0.005);
  eq(sw.check.level, "check", "an item built on sample rates is a CHECK");
  near(priceItem(SAMPLE_ITEMS[1], sb).costRate, 212.44, "sample floor cost rate", 0.005);
  eq(isSample({ sample: "" }), false, "a replaced row is no longer a sample");
  eq(new Set([...SAMPLE_MATERIALS, ...SAMPLE_LABOUR, ...SAMPLE_LIBRARY, ...SAMPLE_ITEMS].map((r) => r.id)).size, 90, "sample ids are unique");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
