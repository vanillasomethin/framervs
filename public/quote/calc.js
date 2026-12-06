// Quote arithmetic, shared by the quote page (browser) and the booking function
// (netlify/functions/quote.js), so the amount a client pays is the amount they saw.
//
// Each scope item is priced one of two ways:
//   - perSqft: its own rate x built-up area (rounded to ₹10). Packages (Q.packages) are
//     sets of items, so a package's rate is the sum of its items' rates.
//   - weight: a share of a whole design fee (fee.perSqft x area, or at least fee.percent
//     of construction cost when fee.percent is set).
// fee.tiers raise the fee once the construction rate reaches `from` (₹ per sq.ft): a tier
// with `factor` multiplies every item's rate; a tier with `perSqft` replaces fee.perSqft.
// Early booking takes booking.discount off the design fee; the booking advance is
// fee.advance of the (discounted) design fee, plus GST. Site visits are per visit, unless
// a selected item includes them (visitsIncluded).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.quoteCalc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  /** Clean a selection { a, r, x, v } against the quote's limits. */
  const normalise = (Q, sel) => {
    const ids = new Set(Q.items.map((i) => i.id));
    const items = new Set((Array.isArray(sel.x) ? sel.x : String(sel.x || "").split(",")).filter((id) => ids.has(id)));
    Q.items.filter((i) => i.required).forEach((i) => items.add(i.id));
    return {
      area: Math.round(clamp(Number(sel.a) || Q.area.default, Q.area.min, Q.area.max)),
      rate: Math.round(clamp(Number(sel.r) || Q.rates.find((r) => r.default).rate, 1000, 10000)),
      items,
      visits: Math.round(clamp(Number.isFinite(Number(sel.v)) && sel.v !== "" && sel.v != null ? Number(sel.v) : Q.visits.default, 0, Q.visits.max)),
    };
  };

  /** Booking is open until the end of booking.until (Indian time). */
  const bookingOpen = (Q, now = Date.now()) => Boolean(Q.booking && Q.booking.until && now <= Date.parse(`${Q.booking.until}T23:59:59+05:30`));

  /** The fee tier that applies at a construction rate (₹ per sq.ft), or null. */
  const tierFor = (Q, rate) => (Q.fee.tiers || []).filter((t) => rate >= t.from).sort((a, b) => b.from - a.from)[0] || null;

  /** A package's rate per sq.ft at a construction rate: the sum of its items' rates. */
  const packageRate = (Q, pkg, rate) => {
    const t = tierFor(Q, rate);
    return Math.round(pkg.items.reduce((n, id) => n + ((Q.items.find((i) => i.id === id) || {}).perSqft || 0), 0) * ((t && t.factor) || 1) * 100) / 100;
  };

  /** The package whose items are exactly the selection, or null (a custom mix). */
  const packageOf = (Q, items) => (Q.packages || []).find((p) => p.items.length === items.size && p.items.every((id) => items.has(id))) || null;

  const weeksOf = (Q, has) => {
    const t = Q.timeline;
    return t.base + t.after.reduce((n, [id, w]) => n + (has(id) ? w : 0), 0) + Math.max(0, ...t.parallel.map(([id, w]) => (has(id) ? w : 0)));
  };

  const calc = (Q, sel, opts = {}) => {
    const s = normalise(Q, sel);
    const tier = tierFor(Q, s.rate);
    const factor = (tier && tier.factor) || 1;
    const cost = s.area * s.rate;
    const feeRate = ((tier && tier.perSqft) || Q.fee.perSqft || 0) * factor;
    const byPercent = cost * (Q.fee.percent || 0);
    const bySqft = s.area * feeRate;
    const fullFee = Math.max(byPercent, bySqft);
    const share = (i) => (i.perSqft ? Math.round((s.area * i.perSqft * factor) / 10) * 10 : Math.round((fullFee * (i.weight || 0)) / 1000) * 10);
    const lines = Q.items.filter((i) => s.items.has(i.id)).map((i) => ({ item: i, amount: share(i) }));
    const design = lines.reduce((n, l) => n + l.amount, 0);
    const discount = opts.discount && Q.booking ? Math.round(design * Q.booking.discount) : 0;
    const designNet = design - discount;
    const visitsIncluded = lines.some((l) => l.item.visitsIncluded);
    const visits = visitsIncluded ? 0 : s.visits * Q.visits.rate;
    const subtotal = designNet + visits;
    const gst = Math.round(subtotal * Q.fee.gst);
    const advance = Math.round(designNet * Q.fee.advance);
    const advanceGst = Math.round(advance * Q.fee.gst);
    return {
      sel: s, share, cost, tier, factor, byPercent, bySqft, fullFee, feeRate, basis: byPercent > bySqft ? "percent" : "sqft",
      lines, design, discount, designNet, visitsIncluded, visits, subtotal, gst, total: subtotal + gst,
      advance, advanceGst, advanceTotal: advance + advanceGst,
      package: packageOf(Q, s.items),
      ratePerSqft: Math.round((design / s.area) * 100) / 100,
      weeks: weeksOf(Q, (id) => s.items.has(id)),
    };
  };

  return { calc, normalise, bookingOpen, tierFor, packageRate, packageOf };
});
