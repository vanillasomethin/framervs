// Online booking for client quote pages (/quote/<slug>/).
//
// The client books their selected scope with an early-booking discount by paying the
// booking advance through Razorpay. The amount is worked out here from the published
// quote settings (public/quote/<slug>/quote.json) with the same arithmetic as the page
// (public/quote/calc.js), never taken from the browser, and only while the offer is open.
//
// Actions (POST JSON):
//   config  { slug }                       -> { onlinePayment, open, until }
//   book    { slug, selection, name, phone, email } -> Razorpay order to open checkout
//   verify  { razorpay_order_id, razorpay_payment_id, razorpay_signature } -> booking
//   fees    {}                             -> the design-fee schedule (packages, rates) for the estimator
//
// A paid booking is recorded in "quote-bookings" and added to the CRM (c/leads) as a
// won lead with a "Start the project" action, so the studio sees it in the admin.

const crypto = require("crypto");
const { json, safeEqual, parseBody } = require("./lib/auth");
const { getStudioStore, readDoc, mutate } = require("./lib/store");
const { siteFile } = require("./lib/site-file");
const { calc, bookingOpen } = require("../../public/quote/calc.js");
const { loadSchedule } = require("./lib/fee-schedule");

const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;
const clean = (v, max = 160) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const digits = (v) => String(v || "").replace(/\D/g, "");
const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const razorpayOn = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
const istNow = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString();
const istToday = () => istNow().slice(0, 10);
const id = (p) => `${p}${crypto.randomBytes(6).toString("hex")}`;

const loadQuote = async (event, slug) => {
  if (!SLUG.test(String(slug || ""))) throw Object.assign(new Error("Unknown quote."), { status: 404 });
  const response = await siteFile(event, `/quote/${slug}/quote.json`);
  if (!response.ok) throw Object.assign(new Error("Unknown quote."), { status: 404 });
  return response.json();
};

const razorpay = async (path, body) => {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch(`https://api.razorpay.com/v1${path}`, { method: "POST", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error("The payment window could not be opened. Please try again, or message us on WhatsApp."), { status: 502, detail: data.error && data.error.description });
  return data;
};

// Add a paid booking to the CRM (c/leads) so the studio sees it in the admin. Tracked per
// booking (crmSynced) and skipped when the lead already has it, so it can be retried safely.
const syncCrm = async (store, booking) => {
  if (booking.crmSynced) return;
  const at = new Date().toISOString();
  const notes = `Booked online from quote ${booking.ref}: paid booking advance ${inr(booking.advanceTotal)} (Razorpay ${booking.paymentId}). Scope${booking.package ? ` (${booking.package})` : ""}: ${booking.lines.map((l) => l.name).join(", ")}; ${booking.visitsIncluded ? "site visits included in project management" : `${booking.selection.visits} site visits`}; ${booking.selection.area} sq.ft. Design fee after the early-booking discount ${inr(booking.designNet)}; total with visits and GST ${inr(booking.total)}.`;
  const activity = { id: id("ac_"), type: "note", notes: notes.slice(0, 600), at, by: "Website" };
  await mutate(store, "c/leads", (doc) => {
    const items = (doc && doc.items) || [];
    if (items.some((l) => l.quoteBooking === booking.id)) return undefined;
    // The same person (phone or email), else the lead the admin made for this quote page
    const match = items.find((l) => (digits(l.phone) && digits(l.phone) === digits(booking.phone)) || (booking.email && String(l.email || "").toLowerCase() === booking.email))
      || items.find((l) => booking.quote && l.quoteSlug === booking.quote && !l.quoteBooking);
    const contact = match ? { contactName: match.contactName || booking.name, phone: match.phone || booking.phone, email: match.email || booking.email, quoteSlug: match.quoteSlug || booking.quote } : {};
    const update = { stage: "won", stageAt: at, closedAt: istToday(), nextActionAt: istToday(), nextAction: "Booked online: confirm and start the project", quoteBooking: booking.id, updatedAt: at };
    if (match) return { rev: doc.rev + 1, items: items.map((l) => (l.id === match.id ? { ...l, ...contact, ...update, activities: [...(l.activities || []), activity].slice(-40) } : l)) };
    const lead = { id: id("ld_"), company: booking.name, contactName: booking.name, phone: booking.phone, email: booking.email, kind: "Client (home owner)", projectType: "New home (architecture)", source: "Quote page booking", webEnquiry: true, quoteSlug: booking.quote, quoteRef: booking.ref, ...update, activities: [activity], createdAt: at };
    return { rev: ((doc && doc.rev) || 0) + 1, items: [...items, lead] };
  });
  await mutate(store, "quote-bookings", (doc) => {
    if (!doc || !doc.items.some((b) => b.id === booking.id)) return undefined;
    return { rev: doc.rev + 1, items: doc.items.map((b) => (b.id === booking.id ? { ...b, crmSynced: true } : b)) };
  });
};

// Retry any paid booking whose CRM step failed earlier (runs on later quote-page calls).
const syncPending = async (store) => {
  const doc = await readDoc(store, "quote-bookings");
  for (const b of ((doc && doc.items) || []).filter((x) => x.status === "paid" && !x.crmSynced).slice(0, 5)) await syncCrm(store, b);
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return json(204, {});
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
  const body = parseBody(event);
  if (!body) return json(400, { error: "Invalid request" });

  try {
    if (body.action === "fees") {
      // Public: the studio's current design-fee schedule (admin: Settings, Design fee schedule).
      return json(200, { schedule: await loadSchedule(getStudioStore(event)) });
    }

    if (body.action === "config") {
      const Q = await loadQuote(event, body.slug);
      if (razorpayOn()) await syncPending(getStudioStore(event)).catch((e) => console.error("quote CRM retry failed", e));
      return json(200, { onlinePayment: razorpayOn(), open: bookingOpen(Q), until: (Q.booking && Q.booking.until) || "" });
    }

    if (body.action === "book") {
      const Q = await loadQuote(event, body.slug);
      if (!bookingOpen(Q)) return json(410, { error: "The early-booking offer has ended. Message us and we'll update your quote." });
      if (!razorpayOn()) return json(503, { error: "Online booking isn't available right now. Please message us on WhatsApp to book." });
      const name = clean(body.name, 120);
      const phone = clean(body.phone, 40);
      const email = clean(body.email, 160).toLowerCase();
      if (!name) return json(400, { error: "Please add your name." });
      if (digits(phone).length < 8) return json(400, { error: "Please add your phone number, with the full number." });
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "That email address doesn't look right." });

      const c = calc(Q, body.selection || {}, { discount: true });
      if (c.advanceTotal < 100) return json(400, { error: "Please choose a scope first." });
      const booking = {
        id: `BK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        quote: body.slug, ref: Q.ref, name, phone, email, createdAt: new Date().toISOString(), status: "awaiting_payment",
        selection: { area: c.sel.area, rate: c.sel.rate, items: [...c.sel.items], visits: c.sel.visits },
        lines: c.lines.map((l) => ({ id: l.item.id, name: l.item.name, amount: l.amount })),
        package: c.package ? c.package.name : "", visitsIncluded: c.visitsIncluded,
        design: c.design, discount: c.discount, designNet: c.designNet, visits: c.visits, subtotal: c.subtotal, gst: c.gst, total: c.total,
        advance: c.advance, advanceGst: c.advanceGst, advanceTotal: c.advanceTotal,
      };
      const rz = await razorpay("/orders", { amount: booking.advanceTotal * 100, currency: "INR", receipt: booking.id, notes: { quote: Q.ref, booking: booking.id } });
      booking.razorpayOrderId = rz.id;
      const store = getStudioStore(event);
      await mutate(store, "quote-bookings", (doc) => ({ rev: ((doc && doc.rev) || 0) + 1, items: [booking, ...((doc && doc.items) || [])].slice(0, 500) }));
      return json(200, { booking: booking.id, razorpay: { key: process.env.RAZORPAY_KEY_ID, orderId: rz.id, amount: booking.advanceTotal * 100 } });
    }

    if (body.action === "verify") {
      if (!razorpayOn()) return json(400, { error: "Online payment is not available." });
      const orderId = String(body.razorpay_order_id || "");
      const paymentId = clean(body.razorpay_payment_id, 60);
      const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
      if (!orderId || !safeEqual(expected, String(body.razorpay_signature || ""))) return json(400, { error: "The payment could not be verified. If money left your account, message us with your payment reference." });

      const store = getStudioStore(event);
      let booking = null;
      await mutate(store, "quote-bookings", (doc) => {
        const items = (doc && doc.items) || [];
        const found = items.find((b) => b.razorpayOrderId === orderId);
        if (!found) return undefined;
        if (found.status === "paid") { booking = found; return undefined; }
        booking = { ...found, status: "paid", paymentId, paidAt: new Date().toISOString() };
        return { rev: doc.rev + 1, items: items.map((b) => (b.id === found.id ? booking : b)) };
      });
      if (!booking) return json(404, { error: "Booking not found. Please message us with your payment reference." });

      // The payment is recorded; adding the lead is retried later if it fails now.
      await syncCrm(store, booking).catch((e) => console.error("quote CRM sync failed; will retry", e));
      return json(200, { booking: { id: booking.id, ref: booking.ref, advanceTotal: booking.advanceTotal, total: booking.total, paymentId: booking.paymentId } });
    }

    return json(400, { error: "Unknown action" });
  } catch (error) {
    if (error.detail) console.error("quote razorpay", error.detail);
    else if (!error.status) console.error("quote function error", error);
    return json(error.status || 500, { error: error.status ? error.message : "Something went wrong on our side. Please message us on WhatsApp." });
  }
};
