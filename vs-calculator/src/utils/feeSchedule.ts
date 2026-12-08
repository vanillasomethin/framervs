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
