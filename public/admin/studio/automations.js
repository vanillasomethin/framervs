// Automations: the studio's repetitive client messages, drafted from its own data.
//
// Nothing is sent on its own. Each automation drafts a message into the outbox; a
// person reads it, edits it if needed, and sends it in one click through WhatsApp or
// email (or copies it). Drafts are keyed, so each one is created once: one reply per
// enquiry, one reminder per invoice per stage, one update per project per week.
//
//  - Lead Responder      first reply to a new website enquiry, with a fit check
//  - Proposal Follow-up  day 2, 5, 10 and 21 after a proposal is sent
//  - Weekly Client Update every Friday from 4 pm: the week's site visits, finished
//                         tasks, milestones and open snags for each active project
//  - Payment Collector   1, 7 and 14 days after an invoice falls due
//  - Review Requester    when a project reaches handover
//
// Templates only, no AI service: free, predictable and private.

import { $, $$, uid, app, toast } from "../core.js";
import { data, put, note, today, addDays, meName, clientById, saveSettings } from "./data.js";
import { nextFollowUp } from "./crm.js";
import { icon, esc, pill, fmtDate, timeAgo, emptyState, mount } from "./ui.js";
import { inr } from "./finance.js";
import { GBP } from "./gbp.js";

const AUTOMATIONS = [
  { id: "leadResponder", name: "Lead Responder", iconName: "send", text: "Drafts the first reply to every new website enquiry, with the visitor's answers and a fit check, so you can answer within the hour." },
  { id: "proposalFollowUp", name: "Proposal Follow-up", iconName: "clock", text: "Drafts a short follow-up 2, 5, 10 and 21 days after a proposal is sent, until the client decides." },
  { id: "weeklyUpdate", name: "Weekly Client Update", iconName: "calendar", text: "Every Friday from 4 pm, drafts an update for each active project from the week's site visits, finished tasks, milestones and open snags." },
  { id: "paymentCollector", name: "Payment Collector", iconName: "file", text: "Drafts a polite reminder 1, 7 and 14 days after an invoice falls due, with the amount and how to pay." },
  { id: "reviewRequester", name: "Review Requester", iconName: "sparkle", text: "When a project reaches handover, drafts a thank-you that asks the client for a Google review, so every finished job can become a review." },
];
const ON_BY_DEFAULT = true;
const settingsOf = () => data.settings.automations || {};
const isOn = (id) => (settingsOf()[id]?.on ?? ON_BY_DEFAULT) !== false;

// ---------------------------------------------------------------------------
// Helpers

// First name for a greeting, skipping titles: "Mr. Rahim K" -> "Rahim", "Dr Meera Nayak" -> "Meera".
const TITLES = /^(mr|mrs|ms|miss|mx|dr|ar|er|prof|sri|shri|smt)\.?$/i;
const first = (name) => String(name || "").trim().split(/\s+/).find((w) => w && !TITLES.test(w)) || "there";
const digits = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};
const studio = () => data.settings.company || {};
const contactOfLead = (l) => ({ name: l.contactName || l.company || "", phone: l.phone || "", email: l.email || "" });
const contactOfClient = (c) => (c ? { name: c.name || c.company || "", phone: c.phone || "", email: c.email || "" } : null);
// Monday of the week containing `iso` (studio-local dates are plain YYYY-MM-DD strings).
const mondayOf = (iso) => {
  const d = new Date(`${iso}T00:00:00`);
  const day = (d.getDay() + 6) % 7;
  return addDays(iso, -day);
};
const SERVICE_AREA = /mangal|dakshina|udupi|kasarag|kerala|kochi|kozhikode|calicut|kannur|coastal|karnataka|puttur|bantwal|surathkal|manipal|kundapur/i;

const exists = (key) => data.outbox.some((m) => m.key === key);
const draft = (m) => {
  if (exists(m.key)) return 0;
  // The id comes from the key, so two people opening Admin at once write the same draft, not two.
  put("outbox", { id: `ob_${m.key.replace(/[^a-z0-9]/gi, "_")}`, status: "pending", createdAt: new Date().toISOString(), ...m });
  return 1;
};

// ---------------------------------------------------------------------------
// The automations

const leadResponder = () => {
  let n = 0;
  for (const l of data.leads) {
    if (!l.webEnquiry || l.stage !== "new" || (l.activities || []).some((a) => a.by !== "Website")) continue;
    const to = contactOfLead(l);
    const what = String(l.projectType || "project").toLowerCase().replace(/^other$/, "project").replace(/^just looking$/, "home plans");
    const where = l.city ? ` in ${l.city}` : "";
    const fit = [
      l.city ? (SERVICE_AREA.test(l.city) ? "Area: within our usual area" : `Area: ${l.city}, check travel`) : "Area: not given",
      l.budgetRange ? `Budget: ${l.budgetRange}` : "Budget: not given",
      l.timeline ? `Start: ${l.timeline}` : "",
      !to.phone && !to.email ? "No number given: watch WhatsApp for their message" : "",
    ].filter(Boolean);
    n += draft({
      automation: "leadResponder", key: `lead:${l.id}`, ref: { type: "lead", id: l.id }, to, fit,
      subject: "Your enquiry to Vanilla & Somethin'",
      text: `Hi ${first(to.name)}, thank you for getting in touch about your ${what}${where}. ${meName() === "Someone" ? "This is the team at Vanilla & Somethin'." : `I'm ${meName()}, an architect at Vanilla & Somethin'.`}\n\nThe best next step is a free 30-minute call to understand your plans, site and budget, and to tell you honestly how we can help. Would tomorrow or the day after suit you? It can be a phone or video call.`,
    });
  }
  return n;
};

const FOLLOW_UPS = [
  [2, (n) => `Hi ${n}, just checking the proposal reached you and opens properly. Happy to walk you through it on a short call.`],
  [5, (n) => `Hi ${n}, do you have any questions on the proposal, or would it help to look at one of the scope levels in more detail?`],
  [10, (n) => `Hi ${n}, if the timing or scope needs adjusting, we can tailor the proposal. What would make it easier to decide?`],
  [21, (n) => `Hi ${n}, I don't want to keep messaging if the timing isn't right. Shall I close this for now? We're always happy to pick it up again whenever you're ready.`],
];
const proposalFollowUp = () => {
  let n = 0;
  for (const l of data.leads) {
    if (!l.proposalSentAt || !["pitched", "negotiating"].includes(l.stage)) continue;
    // Only the latest step that is due, so a late check doesn't draft a backlog.
    const due = FOLLOW_UPS.filter(([d]) => addDays(l.proposalSentAt, d) <= today()).pop();
    if (!due) continue;
    const to = contactOfLead(l);
    n += draft({ automation: "proposalFollowUp", key: `prop:${l.id}:${l.proposalSentAt}:${due[0]}`, ref: { type: "lead", id: l.id }, to, subject: "Your proposal from Vanilla & Somethin'", text: due[1](first(to.name)), meta: `Day ${due[0]} after the proposal` });
  }
  return n;
};

const ACTIVE = ["briefing", "concept", "design", "approvals", "tender", "construction", "handover"];
export const weeklyDue = (now = new Date()) => {
  const day = now.getDay(); // 5 = Friday
  return (day === 5 && now.getHours() >= 16) || day === 6 || day === 0;
};
const weeklyUpdate = ({ force = false } = {}) => {
  if (!force && !weeklyDue()) return 0;
  const week = mondayOf(today());
  let n = 0;
  for (const p of data.projects) {
    if (!ACTIVE.includes(p.stage) || !p.clientId) continue;
    const client = clientById(p.clientId);
    if (!client) continue;
    const inWeek = (iso) => iso && iso.slice(0, 10) >= week && iso.slice(0, 10) <= today();
    const visits = data.logs.filter((l) => l.projectId === p.id && l.status !== "planned" && inWeek(l.date));
    const done = data.tasks.filter((t) => t.projectId === p.id && t.status === "done" && inWeek(t.doneAt));
    const milestonesDone = data.milestones.filter((m) => m.projectId === p.id && m.done && inWeek(m.date));
    const coming = data.milestones.filter((m) => m.projectId === p.id && !m.done && m.date && m.date > today() && m.date <= addDays(today(), 14));
    const openSnags = data.snags.filter((s) => s.projectId === p.id && (s.status === "open" || s.status === "progress"));
    if (!visits.length && !done.length && !milestonesDone.length) continue; // nothing to report
    const lines = [`Hi ${first(client.name)}, here's this week's update on ${p.name}.`];
    if (visits.length) lines.push("", "On site:", ...visits.map((v) => `• ${fmtDate(v.date)}: ${String(v.summary || "Site visit").trim().split("\n")[0]}`));
    if (done.length) lines.push("", "Completed:", ...done.map((t) => `• ${t.title}`));
    if (milestonesDone.length) lines.push("", "Milestones reached:", ...milestonesDone.map((m) => `• ${m.title}`));
    const decisions = visits.map((v) => String(v.issues || "").trim()).filter(Boolean);
    if (decisions.length) lines.push("", "Decisions and points to note:", ...decisions.map((d) => `• ${d.split("\n")[0]}`));
    const next = visits.map((v) => String(v.next || "").trim()).filter(Boolean);
    if (next.length || coming.length) lines.push("", "Next:", ...next.map((x) => `• ${x.split("\n")[0]}`), ...coming.map((m) => `• ${m.title} (${fmtDate(m.date)})`));
    if (openSnags.length) lines.push("", `${openSnags.length} open item${openSnags.length === 1 ? "" : "s"} on the snag list, being followed up.`);
    lines.push("", "Any questions, just reply here. Have a good weekend.");
    const photos = visits.reduce((k, v) => k + (v.photos || []).length, 0);
    n += draft({ automation: "weeklyUpdate", key: `weekly:${p.id}:${week}`, ref: { type: "project", id: p.id }, to: contactOfClient(client), subject: `${p.name}: weekly update`, text: lines.join("\n"), meta: `${visits.length} visit${visits.length === 1 ? "" : "s"}, ${done.length} task${done.length === 1 ? "" : "s"} done${photos ? `, ${photos} photo${photos === 1 ? "" : "s"} in the site log to attach` : ""}` });
  }
  return n;
};

const PAYMENT_STEPS = [1, 7, 14];
const paymentCollector = () => {
  let n = 0;
  const co = studio();
  const howToPay = [co.upi && `UPI: ${co.upi}`, co.bank && `Bank: ${co.bank}`].filter(Boolean).join("\n");
  for (const d of data.docs) {
    if (d.kind !== "invoice" || d.status !== "issued" || !d.dueDate || d.dueDate >= today()) continue;
    const late = Math.round((new Date(`${today()}T00:00:00`) - new Date(`${d.dueDate}T00:00:00`)) / 86400000);
    const step = PAYMENT_STEPS.filter((s) => late >= s).pop();
    if (!step) continue;
    const to = { name: d.contactName || d.buyerName || "", phone: d.phone || "", email: d.email || "" };
    const amount = inr(d.totalPaise);
    const body = step === 1
      ? `Hi ${first(to.name)}, a gentle reminder that invoice ${d.number} for ${amount} was due on ${fmtDate(d.dueDate, { year: true })}. If it's already paid, thank you, and please ignore this.`
      : step === 7
        ? `Hi ${first(to.name)}, following up on invoice ${d.number} for ${amount}, due on ${fmtDate(d.dueDate, { year: true })}. Could you let us know when we can expect payment?`
        : `Hi ${first(to.name)}, invoice ${d.number} for ${amount} is now two weeks overdue (due ${fmtDate(d.dueDate, { year: true })}). Please arrange payment this week, or call us if there's a problem we should talk through.`;
    n += draft({ automation: "paymentCollector", key: `pay:${d.id}:${step}`, ref: { type: "doc", id: d.id }, to, subject: `Invoice ${d.number}`, text: howToPay ? `${body}\n\n${howToPay}` : body, meta: `${late} day${late === 1 ? "" : "s"} overdue` });
  }
  return n;
};

const reviewRequester = () => {
  let n = 0;
  for (const p of data.projects) {
    if (!["handover", "completed"].includes(p.stage) || !p.clientId) continue;
    const client = clientById(p.clientId);
    if (!client) continue;
    n += draft({
      automation: "reviewRequester", key: `review:${p.id}`, ref: { type: "project", id: p.id }, to: contactOfClient(client), subject: "Thank you from Vanilla & Somethin'",
      text: `Hi ${first(client.name)}, thank you for trusting us with ${p.name}. It's been a pleasure working with you.\n\nIf you have a minute, a short Google review would mean a lot to a small studio like ours and helps other families find us:\n${GBP.reviewLink}\n\nThank you, and we're always here if you need anything.`,
    });
  }
  return n;
};

const RUNNERS = { leadResponder, proposalFollowUp, weeklyUpdate, paymentCollector, reviewRequester };

/** Draft whatever is due. Returns the number of new drafts. Safe to call often. */
export const runAutomations = (opts = {}) => AUTOMATIONS.filter((a) => isOn(a.id)).reduce((sum, a) => sum + RUNNERS[a.id](opts), 0);

// ---------------------------------------------------------------------------
// Sending

const waLink = (m) => `https://wa.me/${digits(m.to?.phone)}?text=${encodeURIComponent(m.text)}`;
const mailLink = (m) => `mailto:${encodeURIComponent(m.to?.email || "")}?subject=${encodeURIComponent(m.subject || "")}&body=${encodeURIComponent(m.text)}`;

const markSent = (m, channel) => {
  const sentAt = new Date().toISOString();
  put("outbox", { ...m, status: "sent", sentAt, channel, sentBy: meName() });
  // Messages to a lead count as contact on the lead (and clear "reply due").
  if (m.ref?.type === "lead") {
    const lead = data.leads.find((l) => l.id === m.ref.id);
    if (lead) {
      const activities = [...(lead.activities || []), { id: uid("ac_"), type: m.automation === "proposalFollowUp" ? "proposal" : "email", notes: `${AUTOMATIONS.find((a) => a.id === m.automation)?.name || "Automation"}: sent by ${channel}`, at: sentAt, by: meName(), dueAt: "" }].slice(-40);
      // The same next step the CRM sets when a contact is logged by hand.
      const next = m.automation === "proposalFollowUp" ? nextFollowUp(lead.proposalSentAt) : lead.stage === "new" ? { date: addDays(today(), 1), label: "Book the free clarity call" } : null;
      put("leads", { ...lead, activities, lastContactAt: sentAt, ...(next ? { nextActionAt: next.date, nextAction: next.label } : {}), ...(lead.stage === "new" ? { stage: "contacted", stageAt: sentAt } : {}) });
    }
  }
  note(`sent ${AUTOMATIONS.find((a) => a.id === m.automation)?.name || "message"} to ${m.to?.name || "client"}`, m.ref ? { type: m.ref.type, id: m.ref.id } : undefined);
};

// ---------------------------------------------------------------------------
// Page

const ui = { show: "pending", edits: {} };

export const renderAutomations = (view) => {
  const created = runAutomations();
  const month = today().slice(0, 7);
  const sentMonth = data.outbox.filter((m) => m.status === "sent" && (m.sentAt || "").slice(0, 7) === month);
  const pending = data.outbox.filter((m) => m.status === "pending");
  const statFor = (id) => ({ sent: data.outbox.filter((m) => m.automation === id && m.status === "sent").length, pending: pending.filter((m) => m.automation === id).length, last: data.outbox.filter((m) => m.automation === id).map((m) => m.createdAt).sort().pop() });

  const root = mount(view, `
    <div class="page-head"><div><h1>Automations</h1><p>Repetitive client messages, drafted from the studio's own data. Nothing is sent automatically: check each draft, edit it if needed, and send it in one click.</p></div>
      <div class="head-actions"><button class="btn" data-weekly-now>${icon("calendar", 16)} Draft this week's updates now</button></div></div>
    <div class="kpis money">
      <div class="kpi ${pending.length ? "warn" : ""}"><span class="k">Ready to send</span><b>${pending.length}</b><span class="small muted">${created ? `${created} new just now` : "drafts waiting for you"}</span></div>
      <div class="kpi"><span class="k">Sent this month</span><b>${sentMonth.length}</b><span class="small muted">messages sent from here</span></div>
      <div class="kpi"><span class="k">Automations on</span><b>${AUTOMATIONS.filter((a) => isOn(a.id)).length} of ${AUTOMATIONS.length}</b><span class="small muted">turn each on or off below</span></div>
    </div>
    <div class="auto-grid">${AUTOMATIONS.map((a) => { const s = statFor(a.id); return `<section class="panel auto-card">
      <div class="auto-top"><span class="auto-icon">${icon(a.iconName, 18)}</span><label class="switch" title="On or off"><input type="checkbox" data-toggle="${a.id}" ${isOn(a.id) ? "checked" : ""}><span></span></label></div>
      <h3>${esc(a.name)}</h3><p class="muted small">${esc(a.text)}</p>
      <div class="auto-stats small"><span><b>${s.pending}</b> waiting</span><span><b>${s.sent}</b> sent</span><span class="muted">${s.last ? `last draft ${timeAgo(s.last)}` : "no drafts yet"}</span></div></section>`; }).join("")}</div>
    <div class="toolbar"><div class="seg">${[["pending", "Ready to send"], ["sent", "Sent"], ["skipped", "Skipped"]].map(([id, l]) => `<button type="button" data-show="${id}" class="${ui.show === id ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div data-list></div>`);

  const list = $("[data-list]", root);
  const draw = () => {
    // Waiting drafts in priority order (new enquiries first); sent and skipped newest first.
    const rank = (m) => AUTOMATIONS.findIndex((a) => a.id === m.automation);
    const items = data.outbox.filter((m) => m.status === ui.show)
      .sort((a, b) => (ui.show === "pending" ? rank(a) - rank(b) || (a.createdAt || "").localeCompare(b.createdAt || "") : (b.sentAt || b.updatedAt || "").localeCompare(a.sentAt || a.updatedAt || "")))
      .slice(0, 60);
    if (!items.length) {
      list.innerHTML = emptyState({ iconName: "check", title: ui.show === "pending" ? "Nothing waiting" : "Nothing here yet", text: ui.show === "pending" ? "New drafts appear here when an enquiry arrives, a proposal needs a follow-up, an invoice falls due, a project reaches handover, or on Friday afternoons." : "" });
      return;
    }
    list.innerHTML = items.map((m) => {
      const a = AUTOMATIONS.find((x) => x.id === m.automation) || { name: m.automation };
      const to = m.to || {};
      const canWa = digits(to.phone).length >= 10, canMail = Boolean(to.email);
      return `<article class="panel outbox-item" data-item="${m.id}">
        <div class="outbox-head"><div>${pill(a.name, "info")} <b>${esc(to.name || "No name")}</b> <span class="muted small">${esc([to.phone, to.email].filter(Boolean).join(" · ") || "no phone or email on record")}</span></div>
          <span class="muted small">${m.status === "sent" ? `sent ${timeAgo(m.sentAt)} by ${esc(m.sentBy || "")} via ${esc(m.channel || "")}` : esc(m.meta || "")}</span></div>
        ${(m.fit || []).length ? `<div class="outbox-fit">${m.fit.map((f) => pill(f, /check|not given|watch/i.test(f) ? "warn" : "mute")).join(" ")}</div>` : ""}
        ${m.status === "pending" ? `<textarea data-text rows="${Math.min(24, (ui.edits[m.id] ?? m.text).split("\n").length + 2)}">${esc(ui.edits[m.id] ?? m.text)}</textarea>
        <div class="outbox-actions">
          ${canWa ? `<button class="btn primary small" data-send="whatsapp">${icon("send", 14)} Send on WhatsApp</button>` : ""}
          ${canMail ? `<button class="btn ${canWa ? "" : "primary"} small" data-send="email">${icon("mail", 14)} Send by email</button>` : ""}
          <button class="btn small" data-send="copy">${icon("copy", 14)} Copy and mark sent</button>
          <span class="grow"></span><button class="btn ghost small" data-skip>Skip</button></div>`
        : `<pre class="outbox-text">${esc(m.text)}</pre>`}
      </article>`;
    }).join("");
  };
  draw();

  root.addEventListener("change", (e) => {
    const t = e.target.closest("[data-toggle]");
    if (!t) return;
    saveSettings({ automations: { ...settingsOf(), [t.dataset.toggle]: { ...(settingsOf()[t.dataset.toggle] || {}), on: t.checked } } });
    toast(`${AUTOMATIONS.find((a) => a.id === t.dataset.toggle).name} turned ${t.checked ? "on" : "off"}.`);
  });
  root.addEventListener("input", (e) => {
    const box = e.target.closest("[data-text]");
    if (!box) return;
    const id = box.closest("[data-item]").dataset.item;
    ui.edits[id] = box.value; // saved with the message when it is sent
  });
  root.addEventListener("click", async (e) => {
    const t = e.target;
    const show = t.closest("[data-show]");
    if (show) { ui.show = show.dataset.show; $$("[data-show]", root).forEach((b) => b.classList.toggle("on", b === show)); return draw(); }
    if (t.closest("[data-weekly-now]")) {
      const n = weeklyUpdate({ force: true });
      toast(n ? `${n} weekly update${n === 1 ? "" : "s"} drafted.` : "No new updates: either already drafted this week, or nothing was logged on active projects.");
      return app.render();
    }
    const card = t.closest("[data-item]");
    if (!card) return;
    const m = data.outbox.find((x) => x.id === card.dataset.item);
    if (!m) return;
    const text = $("[data-text]", card)?.value ?? ui.edits[m.id] ?? m.text;
    delete ui.edits[m.id];
    const msg = { ...m, text };
    if (t.closest("[data-skip]")) { put("outbox", { ...msg, status: "skipped" }); return app.render(); }
    const send = t.closest("[data-send]");
    if (!send) return;
    const channel = send.dataset.send;
    if (channel === "whatsapp") window.open(waLink(msg), "_blank", "noopener");
    else if (channel === "email") window.location.href = mailLink(msg);
    else {
      try { await navigator.clipboard.writeText(text); } catch { toast("Couldn't copy. Select the text and copy it instead.", { error: true }); return; }
    }
    markSent(msg, channel === "copy" ? "copied" : channel);
    toast(channel === "copy" ? "Copied and marked as sent." : "Opened and marked as sent.");
    app.render();
  });
};

/** Number of drafts waiting, for the dashboard or a nav badge. */
export const outboxWaiting = () => data.outbox.filter((m) => m.status === "pending").length;
