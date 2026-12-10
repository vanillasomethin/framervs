// The studio's design-fee schedule: package parts priced per sq.ft of built-up area,
// grouped into packages A–D, with a high-end uplift. Defaults come from
// public/quote/fee-schedule.json (bundled here as the fallback); the live schedule,
// with any changes saved in the admin (Settings, Design fee schedule), is served by
// /.netlify/functions/quote (action "fees").
import { useEffect, useState } from "react";
import defaults from "../../../public/quote/fee-schedule.json";

export interface FeePart {
  id: string;
  short: string;
  name: string;
  perSqft: number;
  required?: boolean;
  visitsIncluded?: boolean;
  includes: string[];
}
export interface FeePackage { id: string; name: string; note: string; parts: string[] }
export interface FeeSchedule {
  parts: FeePart[];
  packages: FeePackage[];
  highEnd: { from: number; factor: number };
  qualities: { label: string; rate: number }[];
  visitRate: number;
  gst: number;
  advance: number;
  estimatorPackage: string;
}

export const DEFAULT_FEE_SCHEDULE = defaults as unknown as FeeSchedule;

let cached: Promise<FeeSchedule> | null = null;
export const loadFeeSchedule = (): Promise<FeeSchedule> => {
  if (!cached) {
    cached = fetch("/.netlify/functions/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "fees" }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => (j && j.schedule && Array.isArray(j.schedule.parts) ? (j.schedule as FeeSchedule) : DEFAULT_FEE_SCHEDULE))
      .catch(() => DEFAULT_FEE_SCHEDULE);
  }
  return cached;
};

/** The live schedule (the bundled defaults until it loads, or if it can't). */
export function useFeeSchedule(): FeeSchedule {
  const [schedule, setSchedule] = useState<FeeSchedule>(DEFAULT_FEE_SCHEDULE);
  useEffect(() => {
    let live = true;
    loadFeeSchedule().then((s) => { if (live) setSchedule(s); });
    return () => { live = false; };
  }, []);
  return schedule;
}

/** The uplift for a construction rate (₹ per sq.ft): the high-end factor, or 1. */
export const qualityFactor = (s: FeeSchedule, constructionRate: number) =>
  constructionRate >= s.highEnd.from ? s.highEnd.factor : 1;

/** A package's rate per sq.ft (before any high-end uplift). */
export const packageRate = (s: FeeSchedule, pkg: FeePackage) =>
  pkg.parts.reduce((n, id) => n + (s.parts.find((p) => p.id === id)?.perSqft || 0), 0);

export interface FeeQuote {
  lines: { part: FeePart; amount: number }[];
  factor: number;
  design: number;
  ratePerSqft: number;
  visitsIncluded: boolean;
  visits: number;
  subtotal: number;
  gst: number;
  total: number;
  advance: number;
  pkg: FeePackage | null;
}

/** The fee for a built-up area, a construction rate and a set of parts. */
export function feeQuote(s: FeeSchedule, area: number, constructionRate: number, partIds: Set<string>, visitCount: number): FeeQuote {
  const factor = qualityFactor(s, constructionRate);
  const lines = s.parts
    .filter((p) => partIds.has(p.id) || p.required)
    .map((part) => ({ part, amount: Math.round((area * part.perSqft * factor) / 10) * 10 }));
  const design = lines.reduce((n, l) => n + l.amount, 0);
  const visitsIncluded = lines.some((l) => l.part.visitsIncluded);
  const visits = visitsIncluded ? 0 : Math.max(0, visitCount) * s.visitRate;
  const subtotal = design + visits;
  const gst = Math.round(subtotal * s.gst);
  const ids = new Set(lines.map((l) => l.part.id));
  const pkg = s.packages.find((p) => p.parts.length === ids.size && p.parts.every((id) => ids.has(id))) || null;
  return {
    lines, factor, design, ratePerSqft: area ? design / area : 0, visitsIncluded, visits, subtotal, gst,
    total: subtotal + gst, advance: Math.round(design * s.advance), pkg,
  };
}

/** The architect's fee in a construction budget: the estimator package for the area. */
export const budgetArchitectFee = (s: FeeSchedule, areaSqft: number, highEnd: boolean) => {
  const pkg = s.packages.find((p) => p.id === s.estimatorPackage) || s.packages[s.packages.length - 2] || s.packages[0];
  const rate = packageRate(s, pkg) * (highEnd ? s.highEnd.factor : 1);
  return { pkg, rate, fee: areaSqft * rate };
};

/** The design fee split into payment stages (like the studio's written proposals). */
const STAGES: { label: string; when: string; parts: string[]; share?: number }[] = [
  { label: 'Concept, 3D elevations and renders', when: 'Concept and renders approved', parts: ['plan', 'elev'] },
  { label: 'Sanction and structural drawings', when: 'Sanction and structural sets issued', parts: ['permit', 'str'] },
  { label: 'Working drawings, services and finishes', when: 'Drawing sets issued', parts: ['gfc', 'mep', 'spec'] },
  { label: 'Interiors, landscape and BOQ', when: 'Sets issued', parts: ['int', 'land', 'boq'] },
  { label: 'Project management: structure', when: 'At structure completion', parts: ['pm'], share: 0.5 },
  { label: 'Project management: finishes and interiors', when: 'At practical completion', parts: ['pm'], share: 0.5 },
  { label: 'Handover, as-builts and handover pack', when: 'Handover pack issued', parts: ['handover'] },
];

export interface PaymentStage { label: string; when: string; amount: number; pct: number }

/** Each stage's payment including GST: the advance first, then each stage's parts less their share of it. */
export function paymentStages(s: FeeSchedule, q: FeeQuote): PaymentStage[] {
  const withGst = (n: number) => Math.round(n * (1 + s.gst));
  const total = q.total || 1;
  const rows: PaymentStage[] = [];
  if (q.design > 0 && s.advance > 0) rows.push({ label: 'Advance', when: 'When you appoint us', amount: withGst(q.design * s.advance), pct: 0 });
  const amountOf = new Map(q.lines.map((l) => [l.part.id, l.amount]));
  const known = new Set(STAGES.flatMap((st) => st.parts));
  for (const st of STAGES) {
    const net = st.parts.reduce((n, id) => n + (amountOf.get(id) || 0), 0) * (st.share ?? 1);
    if (net > 0) rows.push({ label: st.label, when: st.when, amount: withGst(net * (1 - s.advance)), pct: 0 });
  }
  // Any part the stages above don't name (a part added later in the admin).
  const other = q.lines.filter((l) => !known.has(l.part.id)).reduce((n, l) => n + l.amount, 0);
  if (other > 0) rows.push({ label: 'Other parts', when: 'On delivery', amount: withGst(other * (1 - s.advance)), pct: 0 });
  if (q.visits > 0) rows.push({ label: 'Site visits', when: 'After each visit', amount: withGst(q.visits), pct: 0 });
  // Rounding: put any difference on the last row so the stages add up to the total.
  const diff = q.total - rows.reduce((n, r) => n + r.amount, 0);
  if (rows.length) rows[rows.length - 1].amount += diff;
  return rows.map((r) => ({ ...r, pct: Math.round((r.amount / total) * 1000) / 10 }));
}
