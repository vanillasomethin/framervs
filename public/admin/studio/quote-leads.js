// Every client quote page (/quote/<slug>/, listed in /quote/index.json) has a lead in
// the CRM. The first time the admin sees a quote page with no lead, it adds one at
// "Pitched" (the quote was sent), with the link, the ref and the people who booked
// through it. settings.quoteLeads remembers each slug, so a lead you delete for a
// quote page is never added back.

import { uid, app, studioApi } from "../core.js";
import { data, put, note, today, saveSettings } from "./data.js";

let running = null;

const fetchJson = async (url) => {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
};

const leadFor = (q, cfg, bookings) => {
  const sentAt = q.sentOn ? new Date(`${q.sentOn}T10:00:00`).toISOString() : new Date().toISOString();
  const [place, city] = String(q.client || "").split(",").map((s) => s.trim());
  const link = `${location.origin}/quote/${q.slug}/`;
  const booked = bookings.filter((b) => b.quote === q.slug);
  const first = booked[0] || {};
  const activities = [{ id: uid("ac_"), type: "proposal", notes: `Sent the quote page ${cfg.ref || ""} (${q.title || q.slug}): ${link}`.slice(0, 400), at: sentAt, by: "" }];
  booked.forEach((b) => activities.push({ id: uid("ac_"), type: "decision", notes: `Booked through the quote page: ${b.package || ""} · ${b.status || ""}`.slice(0, 400), at: b.createdAt || sentAt, by: "" }));
  const paid = booked.some((b) => b.status === "paid");
  return {
    id: uid("ld_"),
    company: q.title || q.client || q.slug,
    contactName: first.name || "",
    phone: first.phone || "",
    email: first.email || "",
    city: city || place || "",
    kind: "Client (home owner)",
    projectType: q.title || "",
    source: "Quote page",
    stage: paid ? "negotiating" : "pitched",
    stageAt: sentAt,
    owner: "",
    activities,
    lastContactAt: activities[activities.length - 1].at,
    nextAction: paid ? "Send the design agreement" : "Follow up on the quote",
    nextActionAt: today(),
    notes: `Quote page: ${link}${cfg.ref ? `\nRef: ${cfg.ref}` : ""}${q.client ? `\nSite: ${q.client}` : ""}`,
    quoteSlug: q.slug,
    quoteRef: cfg.ref || "",
  };
};

// Adds the missing leads; resolves to how many were added. Safe to call on every render.
export const syncQuoteLeads = () => {
  if (running) return running;
  running = (async () => {
    try {
      const index = await fetchJson("/quote/index.json");
      const known = { ...(data.settings.quoteLeads || {}) };
      // Remember quote pages that already have a lead (e.g. one made by a paid booking),
      // so deleting that lead later doesn't bring a new one back
      let remembered = false;
      data.leads.forEach((l) => { if (l.quoteSlug && !known[l.quoteSlug]) { known[l.quoteSlug] = l.id; remembered = true; } });
      if (remembered) saveSettings({ quoteLeads: known });
      const todo = (index.quotes || []).filter((q) => q.slug && !known[q.slug] && !data.leads.some((l) => l.quoteSlug === q.slug));
      if (!todo.length) return 0;
      let bookings = [];
      try { bookings = (await studioApi({ action: "quotes.bookings" })).bookings || []; } catch { /* no bookings list on older servers */ }
      for (const q of todo) {
        let cfg = {};
        try { cfg = await fetchJson(`/quote/${encodeURIComponent(q.slug)}/quote.json`); } catch { /* the lead still gets the link */ }
        if (data.leads.some((l) => l.quoteSlug === q.slug)) continue;
        // A paid booking already made a lead on the server: link that one instead of adding a 2nd
        const digits = (v) => String(v || "").replace(/\D/g, "").slice(-10);
        const booked = bookings.filter((b) => b.quote === q.slug);
        const existing = data.leads.find((l) => booked.some((b) => (digits(b.phone) && digits(l.phone) === digits(b.phone)) || (b.email && String(l.email || "").toLowerCase() === String(b.email).toLowerCase())));
        if (existing) {
          put("leads", { ...existing, quoteSlug: q.slug, quoteRef: cfg.ref || existing.quoteRef || "" });
          known[q.slug] = existing.id;
          continue;
        }
        const lead = put("leads", leadFor(q, cfg, bookings));
        known[q.slug] = lead.id;
        note(`added ${lead.company} to the CRM from its quote page`, { type: "lead", id: lead.id });
      }
      saveSettings({ quoteLeads: known });
      app.render();
      return todo.length;
    } catch {
      return 0;
    } finally {
      setTimeout(() => { running = null; }, 0);
    }
  })();
  return running;
};

export const leadForQuote = (slug) => data.leads.find((l) => l.quoteSlug === slug) || null;
