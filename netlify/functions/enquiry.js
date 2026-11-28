// Public endpoint behind the guided contact form on /contact/ (site/src/.../contact).
//
// Turns a website enquiry into a lead in the studio CRM (the same "leads"
// collection the admin edits), with the visitor's answers as qualification data
// and a "reply" action due today, so no enquiry depends on someone checking an
// inbox, and a visitor who never presses send in WhatsApp is not lost. A repeat
// enquiry from the same phone or email adds to the open lead instead of creating
// a duplicate. The form is WhatsApp-first, so a number is optional there.
//
// Abuse controls: hidden honeypot field, minimum fill time, size limits, and
// rate limits per IP (hashed, never stored raw) and overall.

const crypto = require("crypto");
const { getStudioStore, mutate } = require("./lib/store");

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  body: JSON.stringify(body),
});

const MAX_BODY_BYTES = 8 * 1024;
const MIN_FILL_MS = 3000;
const PER_IP_PER_HOUR = 5;
const ALL_PER_HOUR = 60;
const DEDUPE_DAYS = 30;
const OPEN_STAGES = ["new", "contacted", "pitched", "negotiating"];

// The contact form's answers, mapped onto the CRM's own qualification options.
const INTENTS = {
  "Building my dream home": "New home",
  "Renovating or preserving a home": "Renovation",
  "Designing interiors": "Interiors",
  "A commercial space (office, cafe, retail)": "Commercial interiors",
  "Something else": "Other",
  "Just looking around": "Just looking",
};
const STAGES = { "Just an idea": "Exploring ideas", "I have the land or property": "Own a plot / property", "I have drawings already": "Planning / design started", "Ready to start building": "Planning / design started" };
const TIMELINES = { "Within 3 months": "Within 3 months", "3 to 6 months": "3–6 months", "6 to 12 months": "6–12 months", "Not sure yet": "Flexible / exploring" };
const BUDGETS = { "Under ₹25 lakh": "Below ₹25 lakh", "₹25 to 50 lakh": "₹25–50 lakh", "₹50 lakh to 1 crore": "₹50 lakh–₹1 crore", "Above ₹1 crore": "Above ₹1 crore", "Not sure yet": "Not decided" };
const CHANNELS = ["form", "whatsapp"];

const clean = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const cleanMultiline = (value, max) => String(value ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
const digits = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);
// Lead dates are studio-local (India) calendar days.
const istToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const id = (prefix) => `${prefix}${crypto.randomBytes(6).toString("hex")}`;

const clientIp = (event) => {
  const h = event.headers || {};
  return String(h["x-nf-client-connection-ip"] || (h["x-forwarded-for"] || "").split(",")[0] || h["client-ip"] || "unknown").trim();
};
const ipHash = (ip) => crypto.createHash("sha256").update(`${process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "vs"}::${ip}`).digest("hex").slice(0, 24);

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });
  if (Buffer.byteLength(event.body || "") > MAX_BODY_BYTES) return json(413, { error: "That's too much text. Please shorten your message." });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return json(400, { error: "Invalid request." }); }

  // Bots fill the hidden field or submit instantly. Answer "ok" so they don't retry.
  if (body.website) return json(200, { ok: true });
  if (!Number.isFinite(Number(body.startedAt)) || Date.now() - Number(body.startedAt) < MIN_FILL_MS) return json(200, { ok: true });

  const name = clean(body.name, 120);
  const phone = clean(body.phone, 40);
  const email = clean(body.email, 160).toLowerCase();
  const location = clean(body.location, 160);
  const intent = INTENTS[body.intent] || "Other";
  const stage = STAGES[body.stage] || "";
  const timeline = TIMELINES[body.timeline] || "";
  const budgetRange = BUDGETS[body.budget] || "";
  const channel = CHANNELS.includes(body.channel) ? body.channel : "form";
  const message = cleanMultiline(body.message, 600);

  if (!name) return json(400, { error: "Please add your name." });
  // WhatsApp brings the visitor's number with their message, so it's optional there.
  if (channel !== "whatsapp" && !phone && !email) return json(400, { error: "Please add a phone or WhatsApp number, or an email address, so we can reply." });
  if (phone && digits(phone).length < 8) return json(400, { error: "That phone number looks too short. Please include the full number." });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "That email address doesn't look right." });

  try {
    const store = getStudioStore(event);
    const now = Date.now();
    const hour = now - 3600 * 1000;
    const who = ipHash(clientIp(event));
    let limited = false;
    await mutate(store, "enquiry-rate", (doc) => {
      const recent = (doc?.recent || []).filter((r) => r.t > hour);
      if (recent.length >= ALL_PER_HOUR || recent.filter((r) => r.ip === who).length >= PER_IP_PER_HOUR) { limited = true; return undefined; }
      return { recent: [...recent, { ip: who, t: now }] };
    });
    if (limited) return json(429, { error: "We've received several enquiries from this connection. Please message us on WhatsApp instead." });

    const at = new Date(now).toISOString();
    const today = istToday();
    const answered = (label, v) => (v ? `${label}: ${clean(v, 80)}` : "");
    const summary = [`Website enquiry (${channel === "whatsapp" ? "contact form, then WhatsApp" : "contact form"})`, answered("Looking for", body.intent), answered("Where", location), answered("Stage", body.stage), answered("Start", body.timeline), answered("Budget", body.budget), message && `Notes: ${message}`].filter(Boolean).join(" · ");
    const activity = { id: id("ac_"), type: "note", notes: summary.slice(0, 400), at, by: "Website" };
    let leadId = "";
    let duplicate = false;

    await mutate(store, "c/leads", (doc) => {
      const items = doc ? doc.items : [];
      const since = new Date(now - DEDUPE_DAYS * 86400 * 1000).toISOString();
      const match = (phone || email) && items.find((l) => OPEN_STAGES.includes(l.stage) && (l.createdAt || "") >= since &&
        ((phone && digits(l.phone) && digits(l.phone) === digits(phone)) || (email && String(l.email || "").toLowerCase() === email)));
      if (match) {
        duplicate = true;
        leadId = match.id;
        const updated = { ...match, activities: [...(match.activities || []), activity].slice(-40), nextActionAt: today, nextAction: "Reply to repeat website enquiry", updatedAt: at };
        return { rev: (doc ? doc.rev : 0) + 1, items: items.map((l) => (l.id === match.id ? updated : l)) };
      }
      leadId = id("ld_");
      const lead = {
        id: leadId, company: name, contactName: name, phone, email, city: location,
        kind: /Commercial/.test(intent) ? "Other" : "Client (home owner)", projectType: intent,
        projectStage: stage, timeline, budgetRange, stage: "new", stageAt: at, source: "Website enquiry", webEnquiry: true, enquiryChannel: channel,
        clientConcerns: message, nextActionAt: today,
        nextAction: phone || email ? "Reply within 1 hour" : "Watch WhatsApp for their message (no number given)",
        activities: [activity], createdAt: at, updatedAt: at,
      };
      return { rev: (doc ? doc.rev : 0) + 1, items: [...items, lead] };
    });

    return json(200, { ok: true, duplicate, ref: leadId.slice(-6).toUpperCase() });
  } catch (error) {
    console.error("enquiry function error", error);
    return json(500, { error: "Something went wrong on our side. Please message us on WhatsApp or email hello@vanillasometh.in." });
  }
};
