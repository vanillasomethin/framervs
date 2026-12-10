// Change notes: any change after design sign-off is written down with its cost and
// its effect on time, and signed by the client before the work is done. Changes
// after sign-off are one of the commonest reasons a site runs late and a fee runs
// dry; a signed note turns an argument into a decision on paper.

import { uid, app, toast } from "../core.js";
import { data, put, del, note, today, projectById, clientById } from "./data.js";
import { icon, esc, pill, fmtDate, openDrawer, openMenu, emptyState } from "./ui.js";

export const CHANGE_STATUS = [
  { id: "draft", label: "Draft", tone: "mute" },
  { id: "sent", label: "Sent to client", tone: "info" },
  { id: "approved", label: "Approved", tone: "ok" },
  { id: "declined", label: "Declined", tone: "bad" },
];
const statusOf = (c) => CHANGE_STATUS.find((s) => s.id === c.status) || CHANGE_STATUS[0];
const rupee = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const signed = (n) => `${Number(n) < 0 ? "− " : Number(n) > 0 ? "+ " : ""}${rupee(Math.abs(Number(n) || 0))}`;

const nextNumber = (projectId) => (data.changes || []).filter((c) => c.projectId === projectId).length + 1;

export const openChange = (id, defaults = {}) => {
  const existing = id ? data.changes.find((c) => c.id === id) : null;
  const projects = data.projects.filter((p) => !p.archived).map((p) => ({ id: p.id, label: `${p.code ? `${p.code} · ` : ""}${p.name}` }));
  openDrawer({
    title: existing ? `Change note ${existing.number || ""}`.trim() : "New change note",
    subtitle: "Write it before the work starts: what comes out, what goes in, the cost and the time. The client signs it; then the work goes ahead.",
    spec: [
      { key: "projectId", label: "Project", type: "select", options: projects, blank: "Pick…", required: true },
      { key: "title", label: "Change", required: true, placeholder: "Kitchen counter changed from granite to quartz" },
      { key: "requestedBy", label: "Requested by", half: true, placeholder: "Client, on site visit 12 Dec" },
      { key: "date", label: "Date", type: "date", half: true },
      { key: "out", label: "What comes out (as in the signed design)", type: "textarea", rows: 3 },
      { key: "in", label: "What goes in", type: "textarea", rows: 3 },
      { key: "costDelta", label: "Cost difference, before GST (₹, minus for a saving)", type: "number", half: true },
      { key: "feeDelta", label: "Our design fee for the change (₹, 0 if none)", type: "number", half: true },
      { key: "daysDelta", label: "Effect on time (days, 0 if none)", type: "number", half: true },
      { key: "status", label: "Status", type: "select", options: CHANGE_STATUS, half: true },
      { key: "notes", label: "Notes (drawings revised, vendors affected)", type: "textarea", rows: 2 },
    ],
    values: existing || { date: today(), status: "draft", costDelta: "", feeDelta: 0, daysDelta: 0, ...defaults },
    onSave: (out) => {
      const item = { ...(existing || { id: uid("cn_"), number: nextNumber(out.projectId) }), ...out };
      if (item.status === "approved" && !item.approvedAt) item.approvedAt = today();
      put("changes", item);
      note(`${existing ? "updated" : "wrote"} change note ${item.number}: ${item.title}`, { type: "project", id: item.projectId });
      app.render();
    },
    onDelete: existing && existing.status === "draft" ? () => { del("changes", existing.id); app.render(); } : null,
  });
};

const printable = (c) => {
  const company = data.settings.company || {};
  const p = projectById(c.projectId) || {};
  const client = clientById(p.clientId) || {};
  const nl = (s) => esc(s || "").replace(/\n/g, "<br>");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Change note ${esc(String(c.number))} · ${esc(p.name || "")}</title>
<style>body{font:14px/1.55 Helvetica,Arial,sans-serif;color:#1d1d1b;max-width:760px;margin:32px auto;padding:0 24px}h1{font-size:22px;margin:0 0 4px}.muted{color:#666}table{width:100%;border-collapse:collapse;margin:14px 0}td,th{border:1px solid #ccc;padding:8px 10px;text-align:left;vertical-align:top}th{background:#f4f2ee;width:32%}.sign{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:48px}.sign div{border-top:1px solid #999;padding-top:6px}@media print{body{margin:0 auto}}</style></head><body>
<p class="muted">${esc(company.legalName || "Vanilla & Somethin")}${company.address ? ` · ${esc(company.address)}` : ""}</p>
<h1>Change note ${esc(String(c.number || ""))}</h1>
<p class="muted">${esc(p.name || "")}${p.code ? ` (${esc(p.code)})` : ""}${client.name ? ` · ${esc(client.name)}` : ""} · ${fmtDate(c.date, { year: true })}</p>
<table><tbody>
<tr><th>Change</th><td><b>${esc(c.title)}</b>${c.requestedBy ? `<br><span class="muted">Requested by ${esc(c.requestedBy)}</span>` : ""}</td></tr>
<tr><th>What comes out</th><td>${nl(c.out) || "–"}</td></tr>
<tr><th>What goes in</th><td>${nl(c.in) || "–"}</td></tr>
<tr><th>Cost difference (before GST)</th><td><b>${c.costDelta === "" || c.costDelta === undefined ? "To be confirmed" : signed(c.costDelta)}</b></td></tr>
${Number(c.feeDelta) ? `<tr><th>Design fee for the change</th><td>${rupee(c.feeDelta)} + GST</td></tr>` : ""}
<tr><th>Effect on time</th><td>${Number(c.daysDelta) ? `${Number(c.daysDelta) > 0 ? "+" : ""}${Number(c.daysDelta)} days to the programme` : "None"}</td></tr>
</tbody></table>
<p>This change is made at the client's request after the design was signed off. The work goes ahead only after this note is signed. If the quantities change materially on site, the cost will be rechecked and confirmed in writing before the work continues.</p>
${c.notes ? `<p class="muted">${nl(c.notes)}</p>` : ""}
<div class="sign"><div>Approved by the client<br><br>Name and date</div><div>For ${esc(company.legalName || "Vanilla & Somethin")}<br><br>Name and date</div></div>
<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`;
};

export const printChange = (c) => {
  const w = window.open("", "_blank");
  if (!w) { toast("Allow pop-ups to open the printable change note.", { error: true }); return; }
  w.document.write(printable(c));
  w.document.close();
};

export const changesPanelHTML = () => {
  const list = [...(data.changes || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const pending = list.filter((c) => c.status === "sent");
  return `<div class="panel"><div class="panel-row"><h2 class="panel-title">Change notes</h2><button class="btn small" data-new-change>${icon("plus", 14)} Change note</button></div>
    <p class="small muted">Any change after design sign-off: a written note with cost and time, signed before the work.${pending.length ? ` <b>${pending.length} waiting for the client.</b>` : ""}</p>
    ${list.length ? `<table class="table"><thead><tr><th>Change</th><th>Project</th><th>Cost</th><th>Time</th><th>Status</th><th></th></tr></thead><tbody>${list.map((c) => {
      const p = projectById(c.projectId);
      const st = statusOf(c);
      return `<tr class="clickable" data-change="${c.id}"><td><b>${esc(String(c.number || ""))}. ${esc(c.title)}</b><div class="small muted">${fmtDate(c.date, { year: true })}</div></td><td>${p ? esc(p.name) : "–"}</td><td>${c.costDelta === "" || c.costDelta === undefined ? '<span class="muted">TBC</span>' : esc(signed(c.costDelta))}</td><td>${Number(c.daysDelta) ? `${Number(c.daysDelta) > 0 ? "+" : ""}${Number(c.daysDelta)} d` : "–"}</td><td>${pill(st.label, st.tone)}</td><td><button class="icon-btn" data-change-menu="${c.id}" aria-label="Actions">${icon("more", 16)}</button></td></tr>`;
    }).join("")}</tbody></table>` : emptyState({ iconName: "file", title: "No change notes", text: "When a client asks for a change after sign-off, write it here before the work starts." })}</div>`;
};

// Returns true when the click was a change-note action.
export const handleChangeClick = (e) => {
  const t = e.target;
  if (t.closest("[data-new-change]")) { openChange(null); return true; }
  const menu = t.closest("[data-change-menu]");
  if (menu) {
    const c = data.changes.find((x) => x.id === menu.dataset.changeMenu);
    const set = (patch, msg) => { put("changes", { ...c, ...patch }); if (msg) toast(msg); app.render(); };
    openMenu(menu, [
      { label: "Open / edit", onClick: () => openChange(c.id) },
      { label: "Print or save as PDF", onClick: () => printChange(c) },
      ...(c.status === "draft" ? [{ label: "Mark as sent to client", onClick: () => set({ status: "sent", sentAt: today() }) }] : []),
      ...(["draft", "sent"].includes(c.status) ? [{ label: "Mark as approved (signed)", onClick: () => set({ status: "approved", approvedAt: today() }, "Approved. The work can go ahead.") }, { label: "Mark as declined", onClick: () => set({ status: "declined" }) }] : []),
    ]);
    return true;
  }
  const row = t.closest("[data-change]");
  if (row) { openChange(row.dataset.change); return true; }
  return false;
};
