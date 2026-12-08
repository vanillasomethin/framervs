// The design-fee schedule: package parts with their ₹/sq.ft rates, the A–D packages,
// the high-end uplift, site-visit rate, GST and advance. Defaults live in
// public/quote/fee-schedule.json; the admin saves edits in the studio settings
// (settings.feeSchedule), and this merges them over the defaults, keeping only
// sane values, so a bad edit can never break the estimator.

const DEFAULTS = require("../../../public/quote/fee-schedule.json");
const { readDoc } = require("./store");

const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};
const text = (v, max, fallback) => (typeof v === "string" && v.trim() ? v.replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max) : fallback);

const mergeSchedule = (saved) => {
  const s = saved && typeof saved === "object" ? saved : {};
  const savedParts = new Map((Array.isArray(s.parts) ? s.parts : []).filter((p) => p && typeof p.id === "string").map((p) => [p.id, p]));
  const parts = DEFAULTS.parts.map((d) => {
    const p = savedParts.get(d.id) || {};
    return { ...d, perSqft: num(p.perSqft, 0, 1000, d.perSqft), name: text(p.name, 80, d.name), short: text(p.short, 40, d.short) };
  });
  const ids = new Set(parts.map((p) => p.id));
  const savedPkgs = new Map((Array.isArray(s.packages) ? s.packages : []).filter((p) => p && typeof p.id === "string").map((p) => [p.id, p]));
  const packages = DEFAULTS.packages.map((d) => {
    const p = savedPkgs.get(d.id) || {};
    const list = Array.isArray(p.parts) ? p.parts.filter((id) => ids.has(id)) : d.parts;
    return { ...d, name: text(p.name, 60, d.name), note: text(p.note, 140, d.note), parts: [...new Set(["plan", ...list])] };
  });
  const h = s.highEnd || {};
  return {
    parts,
    packages,
    highEnd: { from: num(h.from, 1000, 20000, DEFAULTS.highEnd.from), factor: num(h.factor, 1, 3, DEFAULTS.highEnd.factor) },
    qualities: DEFAULTS.qualities,
    visitRate: num(s.visitRate, 0, 100000, DEFAULTS.visitRate),
    gst: num(s.gst, 0, 0.5, DEFAULTS.gst),
    advance: num(s.advance, 0, 1, DEFAULTS.advance),
    estimatorPackage: packages.some((p) => p.id === s.estimatorPackage) ? s.estimatorPackage : DEFAULTS.estimatorPackage,
    updatedAt: typeof s.updatedAt === "string" ? s.updatedAt.slice(0, 40) : null,
  };
};

const loadSchedule = async (store) => {
  const doc = await readDoc(store, "settings");
  return mergeSchedule(doc && doc.value ? doc.value.feeSchedule : null);
};

module.exports = { DEFAULTS, mergeSchedule, loadSchedule };
