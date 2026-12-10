// Stage gates: the checks a project passes on its way from signed client to a happy
// handover (onboarding, design, pre-execution, quality checks on site, handover,
// after). Each gate stores the date it was passed on the project (project.gates).
// Skipping one is what comes back to bite on site, so the project page shows the
// next gate and the Studio health page counts them.

import { app, toast } from "../core.js";
import { data, put, note, today } from "./data.js";
import { icon, esc, fmtDate, openDrawer } from "./ui.js";

export const GATE_GROUPS = [
  { id: "onboarding", label: "Onboarding", gates: [
    ["advance", "Signed agreement and advance received"],
    ["welcome", "Welcome note sent: next steps, who to call, how we'll update you"],
    ["team", "Project team assigned"],
    ["measure", "Site measured and checked; existing damage recorded with photos"],
  ] },
  { id: "design", label: "Design", gates: [
    ["concept", "Concept and 3D views approved"],
    ["working", "Working drawings issued for site"],
    ["boq", "Final BOQ and project schedule shared"],
    ["signoff", "Design sign-off signed by the client"],
    ["longlead", "Long-lead items ordered the week of sign-off (stone, modular, special fittings)"],
  ] },
  { id: "pre", label: "Before site starts", gates: [
    ["permission", "Permissions in hand (local body, society); applied in week 1"],
    ["drawings", "Drawings final and payment for the stage received"],
    ["kickoff", "Kick-off meeting on site; access, storage, water and power arranged"],
    ["weekly", "Weekly update day agreed: site photos, same day every week"],
  ] },
  { id: "qc", label: "Quality checks on site", gates: [
    ["qc1", "QC 1 · Before concrete: setting out, levels, reinforcement"],
    ["qc2", "QC 2 · Before closing walls and floors: conduits, plumbing pressure test, waterproofing ponding test"],
    ["qc3", "QC 3 · Before finishes: plaster, tiling and ceiling lines true"],
    ["qc4", "QC 4 · Joinery and furniture: grade as specified, installed level and true"],
    ["qc5", "QC 5 · Final finishes: paint, fittings, glass, appliances"],
  ] },
  { id: "handover", label: "Handover", gates: [
    ["clean", "Deep cleaning done"],
    ["snags", "Snag list made and every snag fixed"],
    ["walk", "Joint walkthrough with the client"],
    ["docs", "Warranty documents and as-built drawings handed over"],
    ["final", "Final payment received, then the keys"],
  ] },
  { id: "after", label: "After", gates: [
    ["review", "Post-project review held: what went over budget, what ran late"],
    ["rates", "Rate book corrected from the actual bills"],
    ["referral", "Photos taken; review and referral asked"],
  ] },
];
export const ALL_GATES = GATE_GROUPS.flatMap((g) => g.gates.map(([id, label]) => ({ id, label, group: g.id })));
export const gateDone = (p, id) => Boolean((p.gates || {})[id]);
export const QC_IDS = ["qc1", "qc2", "qc3", "qc4", "qc5"];

const openReview = (p, onDone) =>
  openDrawer({
    title: `Project review · ${p.name}`,
    subtitle: "30 minutes after every project. What you learn here goes back into the rate book and the next proposal.",
    spec: [
      { key: "overBudget", label: "What went over budget, and by how much?", type: "textarea", rows: 3 },
      { key: "late", label: "What ran late, and why?", type: "textarea", rows: 3 },
      { key: "rates", label: "Rates and vendors to update", type: "textarea", rows: 2 },
      { key: "tryNext", label: "1 new material or vendor to try next time (on a small item first)", type: "textarea", rows: 2 },
      { key: "keep", label: "What to keep doing", type: "textarea", rows: 2 },
    ],
    values: p.review || {},
    saveLabel: "Save review",
    onSave: (out) => {
      const gates = { ...(p.gates || {}), review: (p.gates || {}).review || today() };
      put("projects", { ...p, review: { ...out, at: today() }, gates });
      note(`held the project review for “${p.name}”`, { type: "project", id: p.id });
      onDone?.();
    },
  });

export const gatesPanelHTML = (p) => {
  const done = ALL_GATES.filter((g) => gateDone(p, g.id)).length;
  const next = ALL_GATES.find((g) => !gateDone(p, g.id));
  return `<section class="panel" data-gates-panel><div class="panel-row"><h2 class="panel-title">Stage gates</h2><span class="small muted">${done} of ${ALL_GATES.length}</span></div>
    ${next ? `<p class="small">Next: <b>${esc(next.label)}</b></p>` : '<p class="small ok">Every gate passed.</p>'}
    <details ${p.stage === "completed" ? "" : "open"}><summary class="small muted">Show all gates</summary>
    ${GATE_GROUPS.map((g) => `<div class="gate-group"><h3 class="subhead">${esc(g.label)}</h3>${g.gates.map(([id, label]) => {
      const at = (p.gates || {})[id];
      return `<div class="mini ${at ? "is-done" : ""}"><button type="button" class="check ${at ? "on" : ""}" data-gate="${id}" aria-label="Toggle ${esc(label)}">${icon("check", 13)}</button><span>${esc(label)}</span>${at ? `<span class="chip">${esc(fmtDate(at))}</span>` : ""}${id === "review" ? `<button type="button" class="btn small ghost" data-review>${p.review ? "Open review" : "Write review"}</button>` : ""}</div>`;
    }).join("")}</div>`).join("")}</details></section>`;
};

// Wire the panel's clicks. Returns true when the click was handled.
export const handleGateClick = (e, p) => {
  if (e.target.closest("[data-review]")) { openReview(p, () => app.render()); return true; }
  const btn = e.target.closest("[data-gate]");
  if (!btn) return false;
  const id = btn.dataset.gate;
  const gates = { ...(p.gates || {}) };
  if (gates[id]) delete gates[id];
  else {
    if (id === "kickoff" && !gates.signoff) toast("Site is starting before the design sign-off is ticked. Get it signed first.", { error: true });
    if (QC_IDS.includes(id) && !gates.kickoff) toast("Ticked a site check before the kick-off gate.", { error: true });
    gates[id] = today();
  }
  put("projects", { ...p, gates });
  if (gates[id]) note(`passed “${ALL_GATES.find((g) => g.id === id).label}” on “${p.name}”`, { type: "project", id: p.id });
  if (id === "review" && gates.review && !p.review) { app.render(); openReview({ ...p, gates }, () => app.render()); return true; }
  app.render();
  return true;
};

export const gateSummary = (projects) => {
  const live = projects.filter((p) => !p.archived);
  const onSite = live.filter((p) => ["construction", "handover", "completed"].includes(p.stage));
  return {
    onSite,
    startedWithoutSignoff: onSite.filter((p) => !gateDone(p, "signoff")),
    // Still building: at least 1 QC gate so far. Handed over or done: all 5.
    withQc: onSite.filter((p) => {
      const done = QC_IDS.filter((id) => gateDone(p, id)).length;
      return p.stage === "construction" ? done > 0 : done === QC_IDS.length;
    }),
    completed: live.filter((p) => p.stage === "completed"),
    reviewed: live.filter((p) => p.stage === "completed" && (p.review || gateDone(p, "review"))),
  };
};

