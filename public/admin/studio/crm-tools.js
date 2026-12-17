// CRM tools that sit beside the lead board, ported in spirit from the ALIVE console CRM:
// collected-list import with fit scoring, duplicate detection and merge, "plan calls"
// (a rule, not a chat), and the overview insights (funnel, lost reasons, sources).
// The judging functions are pure so they can be tested without a browser.

import { $, $$, uid, app, toast } from "../core.js";
import { data, put, del, note, today, addDays, team } from "./data.js";
import { esc, openDrawer, pill, fmtDate } from "./ui.js";

// ---------------------------------------------------------------------------
// Fit: is this a business the studio would plausibly work with? Keyword rules, in the
// open, so the owner can read and extend them. "keep" ticks the row by default,
// "unsure" leaves it unticked, and nothing is ever dropped silently.

const FIT_KEEP = [
  [/\b(builders?|developers?|realt(y|ors?)|properties|constructions?|infra|housing|homes?|villas?|apartments?|residen(ce|cy|tial)|township|estates?|lands?|layouts?)\b/i, "Builder or developer"],
  [/\b(hotels?|resorts?|homestays?|cafe|caf[eé]|restaurants?|bakery|bistro|kitchen|bar|brewery|dhaba)\b/i, "Hospitality"],
  [/\b(clinics?|dental|dentist|hospital|diagnostics?|physio|skin|eye care|pharmacy|wellness|spa)\b/i, "Healthcare or wellness"],
  [/\b(showrooms?|stores?|boutique|jewell?ers?|jewell?ery|opticals?|salons?|studio|gym|fitness|retail|mart|supermarket|textiles?|furniture)\b/i, "Retail or showroom"],
  [/\b(offices?|co-?working|chartered accountants?|advocates?|consult(ing|ants?)|associates)\b/i, "Office"],
  [/\b(nri|overseas|abroad|gulf)\b/i, "NRI"],
];
const FIT_UNSURE = [
  [/\b(interiors?|architects?|designers?|contractors?|carpenters?|modular)\b/i, "Trade or competitor: possible partner"],
];

export const leadFit = (text) => {
  const t = String(text || "");
  for (const [re, why] of FIT_KEEP) if (re.test(t)) return { fit: "keep", why };
  for (const [re, why] of FIT_UNSURE) if (re.test(t)) return { fit: "unsure", why };
  return { fit: "unsure", why: "No clear sign either way" };
};

// ---------------------------------------------------------------------------
// Duplicates: the same company by name (case, punctuation and legal suffixes ignored)
// or the same phone's last ten digits.

const SUFFIX = /\b(pvt|private|ltd|limited|llp|inc|co|company|corp|and|the)\b/g;
export const nameKey = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(SUFFIX, " ").replace(/[^a-z0-9]+/g, "").trim();
export const phoneKey = (s) => { const d = String(s || "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };

export const duplicateGroups = (leads) => {
  const parent = new Map(leads.map((l) => [l.id, l.id]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const seen = new Map();
  for (const l of leads) {
    for (const key of [nameKey(l.company) && `n:${nameKey(l.company)}`, phoneKey(l.phone) && `p:${phoneKey(l.phone)}`, phoneKey(l.phone2) && `p:${phoneKey(l.phone2)}`].filter(Boolean)) {
      if (seen.has(key)) join(l.id, seen.get(key)); else seen.set(key, l.id);
    }
  }
  const groups = new Map();
  for (const l of leads) { const r = find(l.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(l); }
  return [...groups.values()].filter((g) => g.length > 1);
};

const STAGE_ORDER = ["new", "contacted", "pitched", "negotiating", "later", "lost", "won"];
export const mergedLead = (group) => {
  const sorted = group.slice().sort((a, b) => (b.activities || []).length - (a.activities || []).length || (a.createdAt || "").localeCompare(b.createdAt || ""));
  const keep = { ...sorted[0] };
  for (const other of sorted.slice(1)) {
    for (const [k, v] of Object.entries(other)) if (k !== "id" && k !== "activities" && k !== "notes" && (keep[k] === undefined || keep[k] === "" || keep[k] === null)) keep[k] = v;
    if (STAGE_ORDER.indexOf(other.stage) > STAGE_ORDER.indexOf(keep.stage) && !["lost", "later"].includes(other.stage)) keep.stage = other.stage;
  }
  keep.activities = group.flatMap((l) => l.activities || []).sort((a, b) => (a.at || "").localeCompare(b.at || "")).slice(-60);
  keep.notes = [...new Set(group.map((l) => String(l.notes || "").trim()).filter(Boolean))].join("\n\n");
  return keep;
};

const repoint = (fromId, toId) => {
  for (const c of ["proposals", "docs", "clients", "tasks", "agreements"]) (data[c] || []).forEach((x) => { if (x.leadId === fromId) put(c, { ...x, leadId: toId }); });
};

export const openDuplicates = () => {
  const groups = duplicateGroups(data.leads);
  openDrawer({
    title: "Possible duplicates",
    subtitle: groups.length ? `${groups.length} group${groups.length === 1 ? "" : "s"} share a company name or a phone number.` : "No duplicates found.",
    spec: [],
    values: {},
    saveLabel: "Close",
    after: groups.map((g, i) => `<section class="panel" style="margin:12px 0"><h3 style="margin:0 0 6px">${esc(g[0].company)}</h3>
      ${g.map((l) => `<div class="small">${esc(l.company)} · ${esc(l.stage)} · ${esc(l.phone || l.email || "no contact")} · ${(l.activities || []).length} activities</div>`).join("")}
      <button type="button" class="btn small" data-merge="${i}" style="margin-top:8px">Merge into one lead</button></section>`).join(""),
    bind: (root) => {
      root.addEventListener("click", (e) => {
        const b = e.target.closest("[data-merge]");
        if (!b) return;
        const g = groups[Number(b.dataset.merge)];
        const keep = mergedLead(g);
        put("leads", keep);
        g.filter((l) => l.id !== keep.id).forEach((l) => { repoint(l.id, keep.id); del("leads", l.id); });
        note(`merged ${g.length} duplicate leads into ${keep.company}`, { type: "lead", id: keep.id });
        toast("Merged.");
        app.render();
        b.closest("section").remove();
      });
    },
    onSave: () => {},
  });
};

// ---------------------------------------------------------------------------
// Plan calls: new leads nobody has contacted and with no next action get an intro call
// booked, N a day per owner, on working days only (Sundays skipped), starting today.
// A booked lead has a next action, so running it again cannot book it twice.

export const planCalls = (leads, { perDay = 5, from = today() } = {}) => {
  const day = (d) => new Date(`${d}T00:00:00`).getDay();
  const nextWorking = (d) => { let x = d; while (day(x) === 0) x = addDays(x, 1); return x; };
  const byOwner = new Map();
  leads
    .filter((l) => l.stage === "new" && !l.lastContactAt && !l.nextActionAt && !(l.activities || []).length)
    .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "") || String(a.company).localeCompare(String(b.company)))
    .forEach((l) => { const k = l.owner || ""; if (!byOwner.has(k)) byOwner.set(k, []); byOwner.get(k).push(l); });
  const plan = [];
  for (const [owner, list] of byOwner) {
    let d = nextWorking(from), used = 0;
    for (const l of list) {
      if (used >= perDay) { d = nextWorking(addDays(d, 1)); used = 0; }
      plan.push({ id: l.id, owner, date: d, company: l.company });
      used += 1;
    }
  }
  return plan;
};

export const openPlanCalls = () => {
  openDrawer({
    title: "Plan calls",
    subtitle: "Books an intro call on every new lead nobody has contacted yet, a few a day per owner, working days only.",
    spec: [{ key: "perDay", label: "Calls per person per day", type: "number", half: true }],
    values: { perDay: 5 },
    saveLabel: "Book the calls",
    after: `<p class="muted small" data-plan-preview></p>`,
    bind: (root) => {
      const input = $('[data-key="perDay"]', root);
      const show = () => {
        const plan = planCalls(data.leads, { perDay: Math.max(1, Number(input.value) || 5) });
        const last = plan.length ? plan.map((p) => p.date).sort().pop() : "";
        $("[data-plan-preview]", root).textContent = plan.length ? `${plan.length} lead${plan.length === 1 ? "" : "s"} will get a call, ${fmtDate(plan[0].date)} to ${fmtDate(last)}.` : "Nothing to plan: every new lead already has a next action or a contact.";
      };
      input.addEventListener("input", show);
      show();
    },
    onSave: (out) => {
      const plan = planCalls(data.leads, { perDay: Math.max(1, Number(out.perDay) || 5) });
      if (!plan.length) { toast("Nothing to plan.", { error: true }); return false; }
      const byId = new Map(data.leads.map((l) => [l.id, l]));
      plan.forEach((p) => put("leads", { ...byId.get(p.id), nextAction: "Intro call", nextActionAt: p.date }));
      note(`planned ${plan.length} intro calls`, { type: "lead", id: "" });
      toast(`${plan.length} calls booked.`);
      app.render();
    },
  });
};

// ---------------------------------------------------------------------------
// Collected-list import: paste or upload a CSV with a company column.

export const parseCsv = (text) => {
  const rows = [];
  let row = [], cell = "", q = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === "," || c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); if (row.some((x) => x.trim())) rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
};

const HEADERS = {
  company: /^(company|name|business|organi[sz]ation|firm)/i, phone: /^(phone|mobile|tel|whatsapp|contact\s*(no|num|number|#))/i, contactName: /^(contact|person|owner|decision)/i,
  email: /^e-?mail/i, city: /^(city|location|area|place|town)/i, notes: /^(notes?|remarks?|comments?|about|category|type)/i, website: /^(web|url|site)/i,
};
export const leadsFromRows = (rows) => {
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim());
  const col = {};
  for (const [k, re] of Object.entries(HEADERS)) { const i = head.findIndex((h, j) => re.test(h) && !Object.values(col).includes(j)); if (i >= 0) col[k] = i; }
  if (col.company === undefined) return [];
  return rows.slice(1).map((r) => {
    const get = (k) => (col[k] === undefined ? "" : String(r[col[k]] || "").trim());
    return { company: get("company"), contactName: get("contactName"), phone: get("phone"), email: get("email"), city: get("city"), notes: [get("notes"), get("website")].filter(Boolean).join(" · ") };
  }).filter((l) => l.company);
};

export const openImport = () => {
  let items = [];
  openDrawer({
    title: "Import a lead list",
    subtitle: "A CSV (or rows pasted from a sheet) with a Company column. Phone, email, city and notes are picked up by their headings.",
    spec: [{ key: "source", label: "Where did this list come from?", type: "text", placeholder: "e.g. Builders association directory, Dec 2026" }],
    values: { source: "" },
    saveLabel: "Add ticked leads",
    after: `<label class="field"><span class="lbl">Upload a CSV</span><input type="file" accept=".csv,text/csv,.txt" data-file></label>
      <label class="field"><span class="lbl">…or paste rows</span><textarea rows="5" data-paste placeholder="Company, Phone, City&#10;Coastal Builders, 98450 12345, Mangaluru"></textarea></label>
      <div data-preview></div>`,
    bind: (root) => {
      const draw = () => {
        const known = data.leads;
        const keys = { n: new Set(known.map((l) => nameKey(l.company))), p: new Set(known.flatMap((l) => [phoneKey(l.phone), phoneKey(l.phone2)]).filter(Boolean)) };
        const seen = { n: new Set(), p: new Set() };
        items = items.map((it) => {
          const nk = nameKey(it.company), pk = phoneKey(it.phone);
          const dupe = keys.n.has(nk) || (pk && keys.p.has(pk)) || seen.n.has(nk) || (pk && seen.p.has(pk));
          seen.n.add(nk); if (pk) seen.p.add(pk);
          const f = leadFit(`${it.company} ${it.notes}`);
          return { ...it, ...f, dupe, on: it.on === undefined ? (!dupe && f.fit === "keep") : it.on && !dupe };
        });
        $("[data-preview]", root).innerHTML = items.length ? `<p class="small muted">${items.filter((i) => i.on).length} of ${items.length} ticked. Rows already in the CRM can't be ticked. Unsure rows start unticked.</p>
          <table class="table"><thead><tr><th></th><th>Company</th><th>Phone</th><th>City</th><th>Fit</th></tr></thead><tbody>${items.map((it, i) => `<tr><td><input type="checkbox" data-i="${i}" ${it.on ? "checked" : ""} ${it.dupe ? "disabled" : ""}></td><td>${esc(it.company)}</td><td>${esc(it.phone)}</td><td>${esc(it.city)}</td><td>${it.dupe ? pill("Already in CRM", "mute") : pill(it.why, it.fit === "keep" ? "ok" : "warn")}</td></tr>`).join("")}</tbody></table>` : "";
      };
      const load = (text) => { items = leadsFromRows(parseCsv(text)); if (!items.length) toast("No Company column found. The first row must be headings.", { error: true }); draw(); };
      $("[data-file]", root).addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) load(await f.text()); });
      $("[data-paste]", root).addEventListener("input", (e) => load(e.target.value));
      root.addEventListener("change", (e) => { const c = e.target.closest("[data-i]"); if (c) { items[Number(c.dataset.i)].on = c.checked; draw(); } });
    },
    onSave: (out) => {
      const rows = items.filter((i) => i.on && !i.dupe);
      if (!rows.length) { toast("Tick at least one lead.", { error: true }); return false; }
      const now = new Date().toISOString();
      rows.forEach((r) => put("leads", { id: uid("ld_"), company: r.company, contactName: r.contactName, phone: r.phone, email: r.email, city: r.city, notes: r.notes, kind: "Client (home owner)", source: out.source || "Collected list", stage: "new", stageAt: now, createdAt: now, owner: "", activities: [] }));
      note(`imported ${rows.length} leads${out.source ? ` from ${out.source}` : ""}`, { type: "lead", id: "" });
      toast(`${rows.length} lead${rows.length === 1 ? "" : "s"} added. Use Plan calls to book the intro calls.`);
      app.render();
    },
  });
};

// ---------------------------------------------------------------------------
// Overview: how far leads get, why they are lost, where they come from, who closes.

const FUNNEL = [["new", "Added"], ["contacted", "Contacted"], ["pitched", "Pitched"], ["negotiating", "Negotiating"], ["won", "Won"]];
const pitchedEver = (l) => !!(l.pitchedAt || l.proposalSentAt || (l.activities || []).some((a) => ["proposal", "decision"].includes(a.type)));
const reached = (l, stage) => {
  const order = ["new", "contacted", "pitched", "negotiating", "won"];
  const at = order.indexOf(l.stage);
  // A lead that was lost or parked keeps the furthest step the record proves it reached.
  if (l.stage === "lost" || l.stage === "later") return order.indexOf(stage) <= (pitchedEver(l) ? 2 : (l.activities || []).length || l.lastContactAt ? 1 : 0);
  return order.indexOf(stage) <= at;
};
export const insights = (leads, members = []) => {
  const funnel = FUNNEL.map(([id, label]) => ({ id, label, n: leads.filter((l) => reached(l, id)).length }));
  const lostReasons = {};
  leads.filter((l) => l.stage === "lost").forEach((l) => { const r = l.lostReason || "No reason recorded"; lostReasons[r] = (lostReasons[r] || 0) + 1; });
  const bySource = {};
  leads.forEach((l) => { const s = l.source || "Unknown"; const r = (bySource[s] = bySource[s] || { n: 0, won: 0 }); r.n += 1; if (l.stage === "won") r.won += 1; });
  const byOwner = {};
  leads.forEach((l) => { const m = members.find((x) => x.id === l.owner); const k = m ? m.name : "Unassigned"; const r = (byOwner[k] = byOwner[k] || { open: 0, won: 0, lost: 0 }); if (l.stage === "won") r.won += 1; else if (l.stage === "lost") r.lost += 1; else r.open += 1; });
  return { funnel, lostReasons, bySource, byOwner };
};

const bars = (rows, max) => rows.map(([label, n, extra]) => `<div class="trow" style="gap:10px"><span style="width:150px">${esc(label)}</span><span class="bar"><i style="width:${max ? Math.round((n / max) * 100) : 0}%"></i></span><b style="width:36px;text-align:right">${n}</b>${extra ? `<span class="muted small" style="width:90px">${esc(extra)}</span>` : ""}</div>`).join("");

export const insightsHTML = () => {
  if (!data.leads.length) return "";
  const x = insights(data.leads, team());
  const top = Math.max(1, x.funnel[0].n);
  const lost = Object.entries(x.lostReasons).sort((a, b) => b[1] - a[1]);
  const src = Object.entries(x.bySource).sort((a, b) => b[1].n - a[1].n);
  const own = Object.entries(x.byOwner).sort((a, b) => b[1].open + b[1].won - (a[1].open + a[1].won));
  return `<div class="two-col" style="margin-bottom:18px">
    <section class="panel"><h3>How far leads get</h3>${bars(x.funnel.map((f, i) => [f.label, f.n, i ? `${x.funnel[i - 1].n ? Math.round((f.n / x.funnel[i - 1].n) * 100) : 0}% of previous` : ""]), top)}</section>
    <section class="panel"><h3>Where leads come from</h3>${bars(src.map(([s, r]) => [s, r.n, r.won ? `${r.won} won` : ""]), src[0][1].n)}</section>
    <section class="panel"><h3>Why leads are lost</h3>${lost.length ? bars(lost.map(([r, n]) => [r, n]), lost[0][1]) : '<p class="muted small">No lost leads yet.</p>'}</section>
    <section class="panel"><h3>By person</h3>${own.map(([n, r]) => `<div class="trow"><b style="width:150px">${esc(n)}</b><span class="small">${r.open} open · ${r.won} won · ${r.lost} lost</span></div>`).join("")}</section>
  </div>`;
};
