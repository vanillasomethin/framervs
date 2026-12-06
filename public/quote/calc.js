// Quote arithmetic, shared by the quote page (browser) and the booking function
// (netlify/functions/quote.js), so the amount a client pays is the amount they saw.
//
// Design fee = fee rate x area. The fee rate is fee.perSqft, or the rate of the highest
// fee.tiers entry whose `from` (construction cost per sq.ft) the selection reaches; if
// fee.percent is set, the fee is at least that share of construction cost (area x rate). Each scope item takes its weight's share (rounded to ₹10);
// an item with its own perSqft (e.g. the 3D elevation) is priced at that rate x area instead.
// Early booking takes booking.discount off the design fee; the booking advance is
// fee.advance of the (discounted) design fee, plus GST. Site visits are per visit.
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

  const weeksOf = (Q, has) => {
    const t = Q.timeline;
    return t.base + t.after.reduce((n, [id, w]) => n + (has(id) ? w : 0), 0) + Math.max(0, ...t.parallel.map(([id, w]) => (has(id) ? w : 0)));
  };

  const calc = (Q, sel, opts = {}) => {
    const s = normalise(Q, sel);
    const cost = s.area * s.rate;
    const tier = (Q.fee.tiers || []).filter((t) => s.rate >= t.from).sort((a, b) => b.from - a.from)[0] || null;
    const feeRate = tier ? tier.perSqft : Q.fee.perSqft;
    const byPercent = cost * (Q.fee.percent || 0);
    const bySqft = s.area * feeRate;
    const fullFee = Math.max(byPercent, bySqft);
    const share = (i) => (i.perSqft ? Math.round((s.area * i.perSqft) / 10) * 10 : Math.round((fullFee * i.weight) / 1000) * 10);
    const lines = Q.items.filter((i) => s.items.has(i.id)).map((i) => ({ item: i, amount: share(i) }));
    const design = lines.reduce((n, l) => n + l.amount, 0);
    const discount = opts.discount && Q.booking ? Math.round(design * Q.booking.discount) : 0;
    const designNet = design - discount;
    const visits = s.visits * Q.visits.rate;
    const subtotal = designNet + visits;
    const gst = Math.round(subtotal * Q.fee.gst);
    const advance = Math.round(designNet * Q.fee.advance);
    const advanceGst = Math.round(advance * Q.fee.gst);
    return {
      sel: s, share, cost, byPercent, bySqft, fullFee, feeRate, tier, basis: byPercent > bySqft ? "percent" : "sqft",
      lines, design, discount, designNet, visits, subtotal, gst, total: subtotal + gst,
      advance, advanceGst, advanceTotal: advance + advanceGst,
      weeks: weeksOf(Q, (id) => s.items.has(id)),
    };
  };

  return { calc, normalise, bookingOpen };
});
