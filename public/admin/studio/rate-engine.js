// Rate book engine: the arithmetic of the studio's price book, kept free of any
// UI or storage so it can be tested on its own (scripts/test-rate-engine.mjs).
//
// It follows the Master Rate Sheet method:
//   material  -> landed cost per sold unit (price + delivery, GST handled) and
//                per used unit (÷ units in 1 sold unit × wastage × coats)
//   labour    -> cost per unit (rate + helpers on a day rate, GST handled)
//   item      -> lines counted from 1 real piece, total ÷ quantity = cost rate;
//                client rate = cost × (1 + running cost) × (1 + profit), rounded up
//   library   -> cost rates only, 1 row per item per grade, dated
// Margin lives in exactly one place: the client rate of an item. Materials,
// labour and the library hold cost only.
//
// Every check returns { level: "ok" | "check" | "fix", msg }. A FIX means the
// number can't be trusted and no cost is shown; a CHECK is worth a look.

export const DEFAULT_RATE_SETTINGS = {
  city: "",
  keptBy: "",
  overhead: 10,
  profit: 20,
  gstCredit: "no",
  gstMaterial: 18,
  gstLabour: 0,
  roundSmall: 1,
  roundLarge: 25,
  roundCutoff: 500,
  oldDays: 90,
  grades: { A1: "Luxury", A2: "Premium", A3: "Standard", A4: "Budget" },
  gradeNotes: { A1: "", A2: "", A3: "", A4: "" },
  shareSiteLow: 25,
  shareSiteHigh: 40,
  shareFactoryLow: 10,
  shareFactoryHigh: 10,
  helper: { office: "", pay: "", travel: "", paidOut: "" },
};

export const rateSettings = (s = {}) => ({
  ...DEFAULT_RATE_SETTINGS,
  ...s,
  grades: { ...DEFAULT_RATE_SETTINGS.grades, ...(s.grades || {}) },
  gradeNotes: { ...DEFAULT_RATE_SETTINGS.gradeNotes, ...(s.gradeNotes || {}) },
  helper: { ...DEFAULT_RATE_SETTINGS.helper, ...(s.helper || {}) },
});

// ---------------------------------------------------------------------------
// Lists

export const TRADES = ["Civil Work", "Carpentry", "Electrical", "Plumbing", "False Ceiling", "Paint & Polish", "Marble & Stone Work", "Hardware & Accessories", "Glass & Mirror Work", "HVAC & Ventilation", "Furnishing & Soft Furnishing", "Loose Furniture", "Appliances & White Goods", "Lighting Fixtures", "Metal & Fabrication Work", "Windows & Aluminium Systems", "Wooden Flooring", "Pest Control Work", "Smart Home & Automation", "Waterproofing Work", "Structural & RCC Modifications", "Site Preparation & Protection", "Miscellaneous & Site Expenses", "Client Purchases", "Stone Polishing", "Machine & Scaffolding Hire", "Transport & Lifting", "Site Supervision", "Debris Removal", "Deep Cleaning", "CCTV & Networking", "Fire Fighting", "Signage", "Gas Piping", "Upholstery", "POP & Decorative Plaster", "Demolition & Dismantling", "Flooring & Tiling", "Doors & Door Frames", "Modular Kitchen (vendor)", "Wallpaper & Wall Finishes", "Curtains & Blinds", "Landscape & Balcony", "Decor & Artefacts", "Home Theatre & Acoustics", "Power Backup & Solar", "Masonry & Concrete", "Roofing", "Landscape (hard and soft)"];

// [name, usual wastage %, old after days (0 = settings)]
export const CATEGORIES = [["Plywood", 10], ["Blockboard", 10], ["MDF", 10], ["HDHMR", 10], ["Particle board", 10], ["WPC", 10], ["PVC board", 10], ["Solid wood", 10], ["Timber and beading", 10], ["Laminate", 10], ["Veneer", 10], ["Acrylic sheet", 0], ["PVC foil and membrane", 0], ["Edge band tape", 10], ["ACP", 0], ["Wall panels (charcoal, WPC, fluted)", 0], ["Adhesive", 0], ["Screws, nails and fasteners", 0], ["Hardware", 0, 60], ["Handles and knobs", 0, 60], ["Locks and door hardware", 0, 60], ["Kitchen baskets and accessories", 0, 60], ["Wardrobe accessories", 0, 60], ["Tiles, straight lay", 10], ["Tiles, diagonal or pattern", 15], ["Tiles, large format", 10], ["Mosaic and small tiles", 0], ["Tile adhesive and grout", 0], ["Stone slab on floor", 10], ["Stone for counters and cladding", 10], ["Quartz", 0], ["Cement and sand", 2], ["Aggregate", 2], ["Ready-mix concrete", 2], ["Brick and block", 5], ["Laterite stone", 5], ["Plaster, POP and gypsum powder", 25], ["Waterproofing chemical", 0], ["Steel bars (TMT)", 5], ["Structural steel", 5], ["Roofing sheets and tiles", 5], ["Paint", 0], ["Primer and putty", 0], ["Wood polish", 0], ["Texture and special finishes", 0], ["Wallpaper", 15], ["Wooden flooring", 10], ["Vinyl and SPC flooring", 0], ["Carpet and carpet tiles", 0], ["False ceiling board (gypsum)", 0], ["Ceiling channels and framing", 0], ["Grid ceiling tiles", 0], ["Glass and mirror", 0], ["Steel", 0], ["Aluminium", 0], ["Fabrication", 0], ["Windows, ready made (UPVC, aluminium)", 0], ["Doors and frames, ready made", 0], ["Fabric", 0], ["Foam", 0], ["Curtain rods and tracks", 0], ["Blinds, made to size", 0], ["Mattress and bedding", 0], ["Wire and cable", 20], ["Conduit and electrical accessories", 0], ["Switches", 0, 60], ["Switchgear (MCB, DB)", 0, 60], ["Lights", 0, 60], ["Fans", 0, 60], ["Pipes and plumbing fittings", 0], ["CP fittings (taps, showers)", 0, 60], ["Sanitaryware", 0, 60], ["AC piping and ducting", 0], ["Counted items, no wastage (lights, sanitary, doors)", 0, 60], ["Cut lengths, count pieces (louvers, profiles)", 0], ["Appliances", 0, 30], ["Smart home devices", 0, 30], ["Loose furniture, bought ready", 0], ["Decor and artefacts", 0], ["Plants and landscape material", 0], ["Site protection and consumables", 0]];
export const categoryOf = (name) => CATEGORIES.find((c) => c[0] === name);

// [sold by, fixed number of used units in 1 (or null), same-as unit code, unit the fixed number is in]
export const SOLD_BY = [["Sheet 8x4", 32, "SHEET", "SQFT"], ["Sheet 8x3", 24, "SHEET", "SQFT"], ["Sheet 7x4", 28, "SHEET", "SQFT"], ["Sheet 7x3", 21, "SHEET", "SQFT"], ["Sheet 6x4", 24, "SHEET", "SQFT"], ["Sheet 6x3", 18, "SHEET", "SQFT"], ["Sheet 10x4", 40, "SHEET", "SQFT"], ["Sheet (other size)", null, "SHEET"], ["Box", null, "BOX"], ["Slab", null], ["Roll", null, "ROLL"], ["Bucket", null], ["Bag", null, "BAG"], ["Brass", 100, "BRASS", "CFT"], ["Tempo", null], ["Truck", null], ["Kg", null, "KG"], ["Quintal", 100, null, "KG"], ["Litre", null, "LITER"], ["Piece", null, "NOS"], ["Pair", null, "PAIR"], ["Set", null, "SET"], ["Pack", null], ["Bundle", null, "BUNDLE"], ["Coil", null], ["Can or tin", null], ["Drum", null], ["Carton", null], ["Packet", null], ["Length (pipe or section)", null], ["Dozen", 12, null, "NOS"], ["Tonne", 1000, null, "KG"], ["Trolley", null], ["Metre", 3.28084, "METER", "RFT"], ["Running ft", 0.3048, "RFT", "METER"], ["Sq ft", null, "SQFT"], ["Cft", null, "CFT"], ["Cum", 35.3147, "CUM", "CFT"], ["Sq m", 10.7639, "SQM", "SQFT"]];
export const soldByOf = (name) => SOLD_BY.find((s) => s[0] === name);

export const UNITS = ["SQFT", "RFT", "METER", "NOS", "POINT", "PAIR", "SET", "LS", "KG", "LITER", "SHEET", "BAG", "BRASS", "LOT", "ROLL", "CFT", "BOX", "BUNDLE", "SQM", "CUM", "DAY", "MONTH", "TRIP", "VISIT"];

// [how they charge you, unit it gives]
export const LABOUR_WAYS = [["Per day", "DAY"], ["Per sq ft of front (furniture: width x height, no depth)", "SQFT"], ["Per sq ft of front + sides", "SQFT"], ["Per sq ft of all panels", "SQFT"], ["Per sq ft of floor, wall or ceiling done", "SQFT"], ["Per sq ft of the whole flat: carpet area", "SQFT"], ["Per sq ft of the whole flat: built-up (slab) area", "SQFT"], ["Per sq m", "SQM"], ["Per running foot (RFT)", "RFT"], ["Per running metre (Rm)", "METER"], ["Per point", "POINT"], ["Per piece", "NOS"], ["Per kg", "KG"], ["Per cubic foot (cft)", "CFT"], ["Per cubic metre (cum)", "CUM"], ["Per brass (100 cft)", "BRASS"], ["Per trip", "TRIP"], ["Per item carried up, per floor", "NOS"], ["Per visit", "VISIT"], ["Per month", "MONTH"], ["Per job (1 fixed amount)", "LS"], ["Some other way (write it)", ""]];
export const INCLUDES = [
  { id: "labour", label: "Labour only" },
  { id: "small", label: "Labour + small material (cement, sand, adhesive, grout, wire, pipe, screws)" },
  { id: "all", label: "Everything (supply and fix)" },
];

export const MEASURES = ["Front (width x height, no depth)", "Front + sides", "Floor or ceiling area", "Wall area", "Length along the wall", "Count (Nos)", "Weight", "Lump sum", "My own way (write it)"];
export const MEASURE_UNITS = {
  "Front (width x height, no depth)": ["SQFT", "SQM"],
  "Front + sides": ["SQFT", "SQM"],
  "Floor or ceiling area": ["SQFT", "SQM"],
  "Wall area": ["SQFT", "SQM"],
  "Length along the wall": ["RFT", "METER"],
  "Count (Nos)": ["NOS", "POINT", "PAIR", "SET"],
  Weight: ["KG"],
  "Lump sum": ["LS", "LOT"],
};
export const GRADES = ["A1", "A2", "A3", "A4", "All grades"];
export const RATE_TYPES = ["Fixed", "Budget up to (client picks later)", "At actual"];
export const LIB_TYPES = ["Material", "Work Only", "All-Incl"];
export const KINDS = [
  { id: "material", label: "Material" },
  { id: "labour", label: "Labour" },
  { id: "sf", label: "Supply and fix" },
  { id: "other", label: "Other" },
];
export const MAKERS = ["Carpenter on site", "Factory-made, fitted on site", "Bought ready"];

// ---------------------------------------------------------------------------
// Helpers

const has = (v) => v !== "" && v !== null && v !== undefined && !(typeof v === "number" && Number.isNaN(v));
const num = (v, fallback = 0) => (has(v) && Number.isFinite(Number(v)) ? Number(v) : fallback);
const ok = (msg = "OK") => ({ level: "ok", msg });
// Rows loaded from the Master Rate Sheet sample (Mumbai, 2024-25) carry sample: "yes".
export const isSample = (row) => !!row && (row.sample === "yes" || row.sample === true);
const SAMPLE_MSG = "sample rate (Mumbai, 2024-25). Replace it with your own quote before you use it";
const fix = (msg) => ({ level: "fix", msg: `FIX: ${msg}` });
const chk = (msg) => ({ level: "check", msg: `CHECK: ${msg}` });
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const daysSince = (iso, todayIso) => (iso ? Math.round((new Date(`${todayIso}T00:00:00Z`) - new Date(`${iso}T00:00:00Z`)) / 86400000) : null);
const fraction = (v) => has(v) && Number(v) > 0 && Number(v) < 1;

// Margin of running cost + profit, on cost and as a share of the client's price.
export const marginSummary = (overhead, profit) => {
  const onCost = (1 + num(overhead) / 100) * (1 + num(profit) / 100) - 1;
  return { onCost, ofPrice: onCost / (1 + onCost) };
};

// Running cost % from a year (or a month) of figures: running cost ÷ what was
// paid out to vendors, contractors and workers.
export const runningCostPercent = (h = {}) => {
  const total = num(h.office) + num(h.pay) + num(h.travel);
  const paid = num(h.paidOut);
  return { total, percent: paid > 0 ? (total / paid) * 100 : null };
};

export const roundUp = (value, step) => (step > 0 ? Math.ceil(value / step - 1e-9) * step : value);

// GST: inside the price and credit claimed -> taken out; outside and no credit -> added.
const withGst = (amount, gstPct, inclusive, credit) => {
  const g = gstPct / 100;
  if (inclusive) return credit ? amount / (1 + g) : amount;
  return credit ? amount : amount * (1 + g);
};

// ---------------------------------------------------------------------------
// Materials

// Used units in 1 sold unit when the size is a fixed fact.
export const fixedPerSold = (soldBy, usedIn) => {
  const s = soldByOf(soldBy);
  if (!s || !usedIn) return null;
  if (s[1] && s[3] === usedIn) return s[1];
  if (s[2] && s[2] === usedIn) return 1;
  return null;
};

export const materialRow = (m, settings, todayIso) => {
  const s = rateSettings(settings);
  const credit = s.gstCredit === "yes";
  const cat = categoryOf(m.category);
  const price = has(m.price) ? num(m.price) : has(m.mrp) ? num(m.mrp) * (1 - num(m.discount) / 100) : null;
  const gst = has(m.gst) ? num(m.gst) : num(s.gstMaterial);
  const fixedK = fixedPerSold(m.soldBy, m.usedIn);
  const k = has(m.perSold) ? num(m.perSold) : fixedK;
  const wastage = has(m.wastage) ? num(m.wastage) : cat ? cat[1] : 0;
  const coats = has(m.coats) ? num(m.coats) : 1;
  const oldAfter = (cat && cat[2]) || num(s.oldDays, 90);
  const age = daysSince(m.date, todayIso);

  let check = ok();
  const nums = [m.price, m.mrp, m.delivery, m.gst, m.wastage, m.perSold, m.coats, m.quote1, m.quote2].filter(has).map(Number);
  if (!String(m.name || "").trim()) check = fix("name the material");
  else if (price === null) check = fix("price missing");
  else if (nums.some((n) => n < 0) || num(m.discount) >= 100) check = fix("a number in this row is below 0, or the discount is 100 or more");
  else if (!m.soldBy) check = fix("pick how it is sold");
  else if (!m.usedIn) check = fix("pick the unit you use it in");
  else if (!m.gstIncl) check = fix("say if GST is inside the price");
  else if (!(k > 0)) check = fix(`fill how many ${m.usedIn} are in 1 ${m.soldBy}`);
  else if (!(coats > 0)) check = fix("Coats is empty or 0");
  else if (!m.category) check = chk("pick the category");
  else if ([m.gst, m.wastage].some(fraction)) check = chk("type whole numbers. 10 means 10%, or 18 means 18% on a GST cell");
  else if (gst > 40) check = chk("GST % looks too high");
  else if (wastage > 100) check = chk("Wastage % looks too high");
  else if (num(m.delivery) > price && price > 0) check = chk(`delivery is more than the price. Type the delivery for 1 ${m.soldBy}, not for the whole bill`);
  else if (has(m.perSold) && fixedK && num(m.perSold) !== fixedK) check = chk(`1 ${m.soldBy} is ${fixedK} ${m.usedIn}, not ${m.perSold}. Empty "how many in 1" or pick Sheet (other size)`);
  else if (k === 1 && !fixedK && soldByOf(m.soldBy)?.[2] !== m.usedIn && !String(m.notes || "").trim() && (!["NOS", "SET", "PAIR"].includes(m.usedIn) || ["Box", "Pack", "Carton", "Packet", "Bundle", "Dozen"].includes(m.soldBy))) check = chk(`1 ${m.soldBy} = 1 ${m.usedIn}? If that is right, say so in Notes`);
  else if (coats > 10) check = chk("Coats is above 10");
  else if (price === 0 && !String(m.notes || "").trim()) check = chk("the price is 0");
  else if (!m.date) check = chk("add the date of this price");
  else if (age < 0) check = chk("the date of this price is in the future");
  else if (age > oldAfter) check = chk(`old rate (${age} days)`);
  else if ([m.quote1, m.quote2].filter(has).some((q) => num(q) < price)) check = chk("another quote is lower than the price you use");

  if (check.level === "ok" && isSample(m)) check = chk(SAMPLE_MSG);
  if (check.level === "fix") return { check, n: null, o: null, k, wastage, gst, coats, price, oldAfter, age };
  const n = withGst(price + num(m.delivery), gst, m.gstIncl === "incl", credit);
  const o = (n / k) * (1 + wastage / 100) * coats;
  return { check, n, o, k, wastage, gst, coats, price, oldAfter, age };
};

// ---------------------------------------------------------------------------
// Labour

export const wayUnit = (way) => (LABOUR_WAYS.find((w) => w[0] === way) || [])[1] || "";
const WHOLE_FLAT = /whole flat/;

export const labourRow = (l, settings, todayIso) => {
  const s = rateSettings(settings);
  const credit = s.gstCredit === "yes";
  const gst = has(l.gst) ? num(l.gst) : num(s.gstLabour);
  const perDay = l.way === "Per day";
  const unit = l.way === "Some other way (write it)" ? String(l.unit || "").trim() : wayUnit(l.way);
  const age = daysSince(l.date, todayIso);
  const oldAfter = num(s.oldDays, 90);
  const needsWhat = ["Per point", "Per job (1 fixed amount)", "Some other way (write it)"].includes(l.way);
  const needsNotIncl = l.includes === "small" || ["Per point", "Per job (1 fixed amount)"].includes(l.way) || WHOLE_FLAT.test(l.way || "");

  let check = ok();
  const nums = [l.rate, l.helpers, l.helperRate, l.gst].filter(has).map(Number);
  if (!String(l.name || "").trim()) check = fix("name the work or worker");
  else if (!l.way) check = fix("pick how they charge you");
  else if (!has(l.rate)) check = fix("rate missing");
  else if (nums.some((n) => n < 0)) check = fix("a number in this row is below 0");
  else if (perDay && num(l.helpers) > 0 && !has(l.helperRate)) check = fix("fill the helper's day rate");
  else if (gst > 0 && !l.gstIncl) check = fix("say if GST is inside the rate");
  else if (!unit) check = fix("type the unit");
  else if (fraction(l.gst)) check = chk("type whole numbers. 18 means 18%");
  else if (gst > 40) check = chk("GST % looks too high");
  else if (perDay && !has(l.helpers)) check = chk("type how many helpers come with this worker, or 0");
  else if (!perDay && num(l.helpers) > 0) check = chk("helpers are added only to a Per day rate. On this row they are not counted");
  else if (num(l.helpers) > 10) check = chk("more than 10 helpers with 1 worker looks too high");
  else if (!l.includes) check = chk("pick what the rate includes");
  else if (needsWhat && !String(l.pointIncludes || "").trim()) check = chk("write what 1 point includes, or what 1 job is");
  else if (needsNotIncl && !String(l.notIncluded || "").trim()) check = chk("write what is not included");
  else if (num(l.rate) === 0 && !String(l.notes || "").trim()) check = chk("the rate is 0");
  else if (!l.date) check = chk("add the date of this rate");
  else if (age < 0) check = chk("the date of this rate is in the future");
  else if (age > oldAfter) check = chk(`old rate (${age} days)`);

  if (check.level === "ok" && isSample(l)) check = chk(SAMPLE_MSG);
  if (check.level === "fix") return { check, cost: null, unit, gst, age };
  const base = num(l.rate) + (perDay ? num(l.helpers) * num(l.helperRate) : 0);
  return { check, cost: withGst(base, gst, l.gstIncl === "incl", credit), unit, gst, age };
};

// ---------------------------------------------------------------------------
// Composite items

const toFeet = (value, inches, sizeUnit) => {
  if (!has(value) && !has(inches)) return null;
  if (sizeUnit === "mm") return num(value) / 304.8;
  if (sizeUnit === "m") return num(value) * 3.28084;
  return num(value) + num(inches) / 12;
};

export const sizeLabels = (measure) => ({
  "Front (width x height, no depth)": ["Width of front", "Height"],
  "Front + sides": ["Width of front", "Height", "Depth of a side"],
  "Floor or ceiling area": ["Length", "Width"],
  "Wall area": ["Wall length", "Height"],
  "Length along the wall": ["Length along the wall"],
}[measure] || []);

export const measureHint = (measure) => ({
  "Front (width x height, no depth)": "Measure only the front that the client sees: width x height. Do not add the depth.",
  "Front + sides": "Measure the front, plus each side that will be seen. Do not add the top, the bottom or the back.",
  "Floor or ceiling area": "Measure the floor or ceiling area: length x width. If drops, coves or edges are charged separately, write that in Not included.",
  "Wall area": "Measure the wall: length x height. Decide if door and window openings are taken out, and write your choice in Not included.",
  "Length along the wall": "Measure the length along the wall. Count each corner only once: where 2 runs meet, take the depth of the counter off 1 of them.",
  "Count (Nos)": "This item is counted in numbers. Type how many in How many of this size.",
  Weight: "Type the total weight in Quantity.",
  "Lump sum": "This is 1 job for 1 amount. The quantity is 1.",
  "My own way (write it)": "Write your way of measuring, then type the quantity yourself.",
}[measure] || "");

export const itemQuantity = (item) => {
  const d = item.dims || {};
  const su = item.sizeUnit || "ftin";
  const a = toFeet(d.a, d.ai, su);
  const b = toFeet(d.b, d.bi, su);
  const c = toFeet(d.c, d.ci, su);
  const count = has(item.count) ? num(item.count) : 1;
  const sides = has(item.sides) ? num(item.sides) : 2;
  let q = null;
  switch (item.measure) {
    case "Front (width x height, no depth)":
    case "Floor or ceiling area":
    case "Wall area":
      q = a !== null && b !== null ? a * b * count : null;
      break;
    case "Front + sides":
      q = a !== null && b !== null ? (a * b + sides * (c || 0) * b) * count : null;
      break;
    case "Length along the wall":
      q = a !== null ? a * count : null;
      break;
    case "Count (Nos)":
      q = count;
      break;
    case "Lump sum":
      q = 1;
      break;
    default:
      q = null;
  }
  if (q !== null && ["Front (width x height, no depth)", "Front + sides", "Floor or ceiling area", "Wall area"].includes(item.measure) && item.unit === "SQM") q /= 10.7639;
  if (q !== null && item.measure === "Length along the wall" && item.unit === "METER") q /= 3.28084;
  const worked = q === null ? null : r2(q);
  return { worked, qty: has(item.qtyOverride) ? num(item.qtyOverride) : worked };
};

const fmtSize = (v, i, su) => (su === "mm" ? `${v} mm` : su === "m" ? `${v} m` : `${num(v)} ft ${num(i)} in`);

const libraryRate = (lib, name, grade) => {
  const rows = lib.filter((r) => r.name === name);
  return rows.find((r) => r.grade === grade) || rows.find((r) => r.grade === "All grades") || null;
};
const LIB_KIND = { Material: "material", "Work Only": "labour", "All-Incl": "sf" };

// Price one item. book = { materials, labour, library, settings, today }.
export const priceItem = (item, book) => {
  const s = rateSettings(book.settings);
  const todayIso = book.today;
  const mats = new Map((book.materials || []).map((m) => [m.name, m]));
  const labs = new Map((book.labour || []).map((l) => [l.name, l]));
  const lib = book.library || [];
  const { worked, qty } = itemQuantity(item);
  const lines = [];
  const totals = { material: 0, labour: 0, other: 0, sf: 0 };
  let marginBase = 0;
  let noMargin = 0;

  (item.lines || []).forEach((line, idx) => {
    const no = idx + 1;
    const out = { no, unit: "", rate: null, amount: 0, kind: line.kind || "", check: ok(), wastage: null, source: null };
    const from = line.from;
    const empty = !from && !String(line.name || "").trim() && !has(line.qty);
    if (empty) { out.empty = true; lines.push(out); return; }
    const isPct = from === "pct" || from === "discount";
    if (!from) out.check = fix("pick From");
    else if (["material", "labour", "library"].includes(from) && !String(line.name || "").trim()) out.check = fix("pick the name");
    else if (!isPct && !has(line.qty)) out.check = fix("fill how many");
    else if (!isPct && num(line.qty) < 0) out.check = fix("How many is below 0. A credit goes on a Typed line, with a minus rate");

    if (out.check.level === "ok") {
      if (from === "material") {
        const m = mats.get(line.name);
        const r = m && materialRow(m, s, todayIso);
        const buy = (line.count || "buy") === "buy";
        if (!m) out.check = fix("this name is not in Materials");
        else if (r.check.level === "fix") out.check = fix(`material "${m.name}" has a FIX. Fix it there first`);
        else {
          out.unit = buy ? m.soldBy : m.usedIn;
          out.wastage = buy ? null : has(line.wastage) ? num(line.wastage) : r.wastage;
          const base = buy ? r.n : (r.n / r.k) * r.coats;
          out.rate = has(line.rate) ? num(line.rate) : base;
          out.amount = num(line.qty) * out.rate * (buy ? 1 : 1 + out.wastage / 100);
          out.kind = line.kind || "material";
          out.source = r;
          if (isSample(m) && !has(line.rate)) out.check = chk(`"${m.name}" is a sample rate. Use your own price`);
          else if (r.check.level === "check" && /old rate/.test(r.check.msg)) out.check = chk(`"${m.name}" is an old rate. Confirm the price`);
        }
      } else if (from === "labour") {
        const l = labs.get(line.name);
        const r = l && labourRow(l, s, todayIso);
        if (!l) out.check = fix("this name is not in Labour");
        else if (r.check.level === "fix") out.check = fix(`labour "${l.name}" has a FIX. Fix it there first`);
        else {
          out.unit = r.unit;
          out.rate = has(line.rate) ? num(line.rate) : r.cost;
          out.amount = num(line.qty) * out.rate;
          out.kind = line.kind || (l.includes === "all" ? "sf" : "labour");
          out.source = r;
          if (line.count === "buy") out.check = chk("labour is usually paid on what goes in, not on what you buy");
          else if (isSample(l) && !has(line.rate)) out.check = chk(`"${l.name}" is a sample rate. Use your own rate`);
          else if (r.check.level === "check" && /old rate/.test(r.check.msg)) out.check = chk(`"${l.name}" is an old rate. Confirm it`);
        }
      } else if (from === "library") {
        const row = libraryRate(lib, line.name, item.grade);
        if (!row) out.check = fix(`this name is not in the Library for grade ${item.grade || "?"}`);
        else if (row.rateType === "At actual") out.check = fix("this library item is billed at actual and has no rate. Use a Typed line instead");
        else if (!has(line.rate) && rowFix(row, book)) out.check = fix(`library row "${row.name}": ${rowFix(row, book)}. Fix it there first`);
        else {
          out.unit = row.unit;
          out.rate = has(line.rate) ? num(line.rate) : num(row.rate);
          out.amount = num(line.qty) * out.rate;
          out.kind = line.kind || LIB_KIND[row.type] || "sf";
          if (isSample(row) && !has(line.rate)) out.check = chk(`"${row.name}" is a sample rate. Use your own rate`);
        }
      } else if (from === "typed") {
        if (!has(line.rate)) out.check = fix("type the rate");
        else if (!line.kind) out.check = fix("pick the Kind");
        else { out.unit = line.unit || ""; out.rate = num(line.rate); out.amount = num(line.qty) * out.rate; }
      } else if (isPct) {
        const prior = lines.slice(0, idx).filter((p) => !p.empty);
        let pick = [];
        if (!has(line.rate)) out.check = fix("type the %");
        else if (!line.pctOn) out.check = fix("pick which lines the % applies to");
        else if (line.pctOn === "range" && (!has(line.fromLine) || !has(line.toLine))) out.check = fix("fill From line # and To line #");
        else if (line.pctOn === "range" && (num(line.fromLine) < 1 || num(line.toLine) >= no || num(line.fromLine) > num(line.toLine))) out.check = fix(`From and To must be line numbers from 1 to ${no - 1}, From not bigger than To`);
        else if (num(line.rate) < 0) out.check = fix(from === "pct" ? "a % below 0 takes money off. Use Less discount % for that" : "a discount must be from 0 to 100%");
        else if (from === "discount" && num(line.rate) > 100) out.check = fix("a discount must be from 0 to 100%");
        else {
          if (line.pctOn === "material") pick = prior.filter((p) => p.kind === "material");
          else if (line.pctOn === "labour") pick = prior.filter((p) => p.kind === "labour");
          else if (line.pctOn === "all") pick = prior;
          else pick = prior.filter((p) => p.no >= num(line.fromLine) && p.no <= num(line.toLine));
          const base = pick.reduce((t, p) => t + p.amount, 0);
          out.rate = num(line.rate);
          out.unit = "%";
          out.amount = (base * out.rate) / 100 * (from === "discount" ? -1 : 1);
          out.kind = line.kind || (from === "discount" && ["material", "labour"].includes(line.pctOn) ? line.pctOn : "");
          if (!out.kind) out.check = fix("pick the Kind");
          else if (base === 0) out.check = chk("this % works on ₹0. Move it below the lines it works on");
          else if (out.rate > 100) out.check = chk("this % is above 100");
        }
      }
    }
    if (out.check.level === "ok" && !isPct && out.amount === 0) out.check = chk("this line adds ₹0");
    if (out.check.level !== "fix") {
      const k = totals[out.kind] !== undefined ? out.kind : "other";
      totals[k] += out.amount;
      if (line.margin === false || line.margin === "no") noMargin += out.amount; else marginBase += out.amount;
    }
    out.margin = !(line.margin === false || line.margin === "no");
    out.showInNote = Boolean(line.note);
    out.name = line.name;
    lines.push(out);
  });

  const used = lines.filter((l) => !l.empty);
  const total = totals.material + totals.labour + totals.other + totals.sf;
  const overhead = has(item.overhead) ? num(item.overhead) : num(s.overhead);
  const profit = has(item.profit) ? num(item.profit) : num(s.profit);

  let check = ok();
  const lineFix = used.find((l) => l.check.level === "fix");
  const lineChk = used.find((l) => l.check.level === "check");
  const unitsFit = MEASURE_UNITS[item.measure];
  if (!String(item.name || "").trim()) check = fix("name the item");
  else if (!item.trade || !item.grade || !item.measure || !item.unit) check = fix("fill the trade, the grade, how it is measured and the unit of the rate");
  else if (item.measure === "My own way (write it)" && !String(item.ownWay || "").trim()) check = fix("you picked My own way. Write your way of measuring");
  else if (!(qty > 0)) check = fix("quantity is missing");
  else if (!used.length) check = fix("add the lines that go into 1 real piece");
  else if (lineFix) check = fix(`line ${lineFix.no}: ${lineFix.check.msg.replace(/^FIX: /, "")}`);
  else if (!(total > 0)) check = fix("the total cost of this item is ₹0 or less");
  else if (unitsFit && !unitsFit.includes(item.unit)) check = chk(`measured as "${item.measure}" but the unit is ${item.unit}. Do not mix area, length and count`);
  else if (has(item.qtyOverride) && worked !== null && Math.abs(num(item.qtyOverride) - worked) > 0.005) check = chk(`the quantity was typed over and is not what the sizes give (${worked})`);
  else if (used.some((l) => l.kind === "sf" && l.source) && used.some((l) => l.kind === "material")) check = chk("a supply-and-fix rate sits beside material lines. Make sure the material is for different work");
  else if (used.some((l) => !l.margin) && used.some((l) => l.margin)) check = chk("some lines have no margin. In an estimate, build the no-margin lines as their own item with 0% margin");
  else if (lineChk) check = chk(`line ${lineChk.no}: ${lineChk.check.msg.replace(/^CHECK: /, "")}`);
  else if (["SQFT", "RFT", "SQM", "METER"].includes(item.unit) && used.some((l) => l.unit === "Piece" || l.unit === "NOS" || l.unit === "Set" || l.unit === "Pair")) check = ok("OK. Has per-piece parts (handles, hinges, channels): this rate is right only near the size built.");

  const valid = check.level !== "fix";
  const costRate = valid ? total / qty : null;
  const before = valid ? (marginBase * (1 + overhead / 100) * (1 + profit / 100) + noMargin) / qty : null;
  const step = has(item.round) ? num(item.round) : before !== null && before < num(s.roundCutoff, 500) ? num(s.roundSmall, 1) : num(s.roundLarge, 25);
  const clientRate = valid ? roundUp(before, step) : null;
  const perUnit = valid ? { material: totals.material / qty, labour: totals.labour / qty, other: totals.other / qty, sf: totals.sf / qty } : null;

  let share = "";
  if (valid && item.maker) {
    if (item.maker === "Bought ready") share = "Bought ready: no usual labour share.";
    else if (totals.sf > 0) share = "Has supply-and-fix lines, so the labour share can't be shown.";
    else if (totals.material > 0) {
      const pct = Math.round((totals.labour / totals.material) * 100);
      const site = item.maker === "Carpenter on site";
      const lo = site ? s.shareSiteLow : s.shareFactoryLow;
      const hi = site ? s.shareSiteHigh : s.shareFactoryHigh;
      share = `Labour is ${pct}% of material. Usual for ${site ? "site-made" : "factory-made"}: ${lo === hi ? `about ${lo}%` : `${lo}% to ${hi}%`}.`;
    }
  }

  const d = item.dims || {};
  const su = item.sizeUnit || "ftin";
  const sizeText = sizeLabels(item.measure).length && has(d.a) ? [fmtSize(d.a, d.ai, su), has(d.b) ? fmtSize(d.b, d.bi, su) : ""].filter(Boolean).join(" x ") : "";
  const sidesText = item.measure === "Front + sides" ? `, ${has(item.sides) ? num(item.sides) : 2} side(s) ${has(d.c) ? fmtSize(d.c, d.ci, su) : ""} deep` : "";
  const notes = used.filter((l) => l.showInNote && l.rate !== null).map((l) => `${l.name} at ₹${r2(l.rate).toLocaleString("en-IN")} per ${l.unit}`);
  const assumes = [`Measured: ${item.measure === "My own way (write it)" ? item.ownWay : item.measure}${sizeText ? `, built at ${sizeText}${sidesText}` : ""}`, ...notes].join(" | ");

  const hasLab = totals.labour > 0;
  const labourOnly = valid && hasLab && totals.material > 0 && totals.sf === 0 ? totals.labour / qty : null;
  const type = totals.sf > 0 ? "All-Incl" : totals.material === 0 && totals.other === 0 ? "Work Only" : totals.labour === 0 && totals.other === 0 ? "Material" : "All-Incl";
  const { onCost, ofPrice } = marginSummary(overhead, profit);

  return { qty, worked, lines, totals, total, costRate, before, step, clientRate, perUnit, check, share, assumes, labourOnly, type, overhead, profit, onCost, ofPrice };
};

// ---------------------------------------------------------------------------
// Library

// The FIX message of a library row (without the "FIX: " prefix), or "".
const rowFix = (row, book) => {
  const c = libraryRow(row, book);
  return c && c.level === "fix" ? c.msg.replace(/^FIX: /, "") : "";
};

export const libraryRow = (row, book, priced) => {
  const s = rateSettings(book.settings);
  const lib = book.library || [];
  const age = daysSince(row.date, book.today);
  const twin = lib.filter((r) => r.id !== row.id && r.name === row.name);
  const atActual = row.rateType === "At actual";
  const unitsFit = MEASURE_UNITS[row.measured];
  const parts = [row.mat, row.lab, row.other].filter(has);
  if (!String(row.name || "").trim()) return fix("name the item");
  if (!row.trade) return fix("pick the trade");
  if (!row.grade) return fix("pick the grade");
  if (!row.unit) return fix("pick the unit");
  if (!atActual && !has(row.rate)) return fix("rate missing");
  if (num(row.rate) < 0) return fix("the rate is below 0");
  if (twin.some((r) => r.grade === row.grade)) return fix(`this name is here 2 times in grade ${row.grade}. Keep 1`);
  if (atActual && has(row.rate) && num(row.rate) > 0) return chk("an At actual row carries no rate");
  if (row.itemId && priced) {
    const p = priced.get(row.itemId);
    if (!p) return chk("the item this row came from no longer exists. Clear the link to keep it as a fixed rate");
    if (p.item.name === row.name.replace(/ — labour only$/, "") && p.item.grade === row.grade) {
      const now = row.labourOnly ? p.result.labourOnly : p.result.costRate;
      if (now !== null && Math.abs(now - num(row.rate)) > 0.005) return chk(`its item in the builder now gives ₹${r2(now).toLocaleString("en-IN")}. Send it again for the new rate`);
    }
  }
  if (unitsFit && !unitsFit.includes(row.unit)) return chk(`measured as "${row.measured}" but the unit is ${row.unit}`);
  if (parts.length === 3 && Math.abs(parts.reduce((t, v) => t + num(v), 0) - num(row.rate)) > 0.02) return chk("material + labour + other per unit do not add up to the cost rate");
  if (["LS", "SET", "POINT", "LOT"].includes(row.unit) && !String(row.assumes || "").trim()) return chk("write what this rate assumes");
  if (twin.some((r) => r.unit !== row.unit)) return chk("this item has another unit in another grade row");
  if (twin.some((r) => r.grade === "All grades") || (row.grade === "All grades" && twin.length)) return chk("this item has an All grades row and also a grade row");
  if (!row.date) return chk("add the date");
  if (age < 0) return chk("the date is in the future");
  if (age > num(s.oldDays, 90)) return chk(`old rate (${age} days)`);
  if (has(row.rate) && num(row.rate) === 0 && !String(row.notes || "").trim()) return chk("the rate is 0");
  if (isSample(row)) return chk(SAMPLE_MSG);
  return ok();
};

// The copy block: 1 row per item, the 4 grades side by side. An "All grades"
// row fills every grade that has no row of its own.
export const copyBlock = (library, { trade = "", skip = () => false } = {}) => {
  const byName = new Map();
  for (const r of library) {
    if (skip(r) || (trade && r.trade !== trade)) continue;
    if (!byName.has(r.name)) byName.set(r.name, []);
    byName.get(r.name).push(r);
  }
  return [...byName.entries()].map(([name, rows]) => {
    const first = rows[0];
    const all = rows.find((r) => r.grade === "All grades");
    const cell = (g) => {
      const r = rows.find((x) => x.grade === g) || all;
      if (!r) return null;
      if (r.rateType === "At actual") return "At actual";
      return num(r.rate);
    };
    const notes = rows.filter((r) => r.rateType && r.rateType !== "Fixed").map((r) => `${r.grade} ${r.rateType === "At actual" ? "At actual" : "Budget"}`).join(", ");
    return { trade: first.trade, name, type: first.type || "", unit: first.unit, A1: cell("A1"), A2: cell("A2"), A3: cell("A3"), A4: cell("A4"), measured: first.measured || "", note: notes };
  }).sort((a, b) => (a.trade || "").localeCompare(b.trade || "") || a.name.localeCompare(b.name));
};
