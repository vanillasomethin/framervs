// Programme: a Gantt chart of one project, drawn from its own data.
//
//  - the project itself (start to due date) as the top bar
//  - each task as a bar from its start date (or the day it was created) to its due date,
//    coloured by status; late, unfinished tasks are outlined in red
//  - milestones as diamonds
//  - a line for today
//
// Nothing to maintain separately: change a task's dates or status, a milestone's date,
// or the project's dates, and the chart follows. Click a bar to open the task.

import { esc, fmtDate, icon, emptyState } from "./ui.js";
import { tasksOf, milestonesOf, today, member, TASK_STATUS } from "./data.js";
import { openTask } from "./tasks.js";

const DAY = 86400000;
const toDay = (iso) => Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY;
const fromDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const initials = (name) => String(name || "").split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
const statusLabel = (id) => (TASK_STATUS.find((s) => s.id === id) || {}).label || id;

/** Bar dates for a task: its start (or creation day) to its due date; null if it has no due date. */
const spanOf = (t) => {
  if (!t.due) return null;
  const end = toDay(t.due);
  let start = t.start ? toDay(t.start) : t.createdAt ? toDay(t.createdAt) : end - 3;
  if (start > end) start = end - 2;
  return { start, end };
};

export const renderProgramme = (el, project) => {
  const tasks = tasksOf(project.id).filter((t) => t.status !== "archived");
  const milestones = milestonesOf(project.id).filter((m) => m.date);
  const rows = tasks.map((t) => ({ t, span: spanOf(t) })).filter((r) => r.span).sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end);
  const unscheduled = tasks.filter((t) => !t.due);

  if (!rows.length && !milestones.length && !(project.start && project.due)) {
    el.innerHTML = `<section class="panel">${emptyState({ iconName: "calendar", title: "No programme yet", text: "Give the project a start and due date, add milestones, and give tasks due dates (and a start date if they take a while). They appear here as a Gantt chart." })}</section>`;
    return;
  }

  const now = toDay(today());
  const points = [
    ...rows.flatMap((r) => [r.span.start, r.span.end]),
    ...milestones.map((m) => toDay(m.date)),
    ...(project.start ? [toDay(project.start)] : []),
    ...(project.due ? [toDay(project.due)] : []),
    now,
  ];
  // Whole weeks, Monday to Sunday, with a little air on both sides.
  let from = Math.min(...points) - 3;
  let to = Math.max(...points) + 4;
  from -= (new Date(from * DAY).getUTCDay() + 6) % 7;
  to += 6 - ((new Date(to * DAY).getUTCDay() + 6) % 7);
  const days = to - from + 1;
  const pct = (d) => `${(((d - from) / days) * 100).toFixed(3)}%`;
  const width = (a, b) => `${(((b - a + 1) / days) * 100).toFixed(3)}%`;
  const dayPx = 18; // a week is about 125 px; long projects scroll sideways, opening around today

  const weeks = [];
  for (let d = from; d <= to; d += 7) weeks.push(d);
  const months = [];
  for (let d = from; d <= to; d += 1) {
    const iso = fromDay(d);
    // The first column gets its month's name only when the next month is more than a week away (no overlap).
    const nextMonth = Date.UTC(new Date(d * DAY).getUTCFullYear(), new Date(d * DAY).getUTCMonth() + 1, 1) / DAY;
    if ((d === from && nextMonth - d > 7) || iso.endsWith("-01")) months.push({ d, label: new Date(d * DAY).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }) });
  }

  const bar = ({ t, span }) => {
    const who = member(t.assignee);
    const late = t.status !== "done" && span.end < now;
    return `<div class="gantt-row">
      <div class="gantt-label"><button type="button" class="linkish" data-open-task="${t.id}">${esc(t.title)}</button><span class="muted small">${esc(statusLabel(t.status))}${who ? ` · ${esc(who.name)}` : ""}</span></div>
      <div class="gantt-track">
        <button type="button" class="gantt-bar s-${esc(t.status)}${late ? " late" : ""}" data-open-task="${t.id}" style="left:${pct(span.start)};width:${width(span.start, span.end)}" title="${esc(`${t.title}: ${fmtDate(fromDay(span.start))} to ${fmtDate(t.due)}${late ? " (late)" : ""}`)}">${who ? `<span class="gantt-who">${esc(initials(who.name))}</span>` : ""}</button>
      </div>
    </div>`;
  };

  el.innerHTML = `<section class="panel gantt-panel">
    <div class="panel-row"><h2 class="panel-title">Programme</h2>
      <div class="gantt-legend small muted">${["todo", "doing", "review", "done"].map((s) => `<span><i class="gantt-key s-${s}"></i>${esc(statusLabel(s))}</span>`).join("")}<span><i class="gantt-key late"></i>Late</span><span><i class="gantt-diamond"></i>Milestone</span><span><i class="gantt-today-key"></i>Today</span></div>
    </div>
    <div class="gantt-scroll"><div class="gantt" style="--gantt-width:${days * dayPx}px">
      <div class="gantt-row gantt-head">
        <div class="gantt-label"></div>
        <div class="gantt-track">
          ${months.map((m) => `<span class="gantt-month" style="left:${pct(m.d)}">${esc(m.label)}</span>`).join("")}
          ${weeks.map((w) => `<span class="gantt-week" style="left:${pct(w)}">${esc(fromDay(w).slice(8))}</span>`).join("")}
        </div>
      </div>
      <div class="gantt-body">
        <div class="gantt-grid">${weeks.map((w) => `<span style="left:${pct(w)}"></span>`).join("")}<i class="gantt-today" style="left:${pct(now)}" title="Today"></i></div>
        ${project.start && project.due ? `<div class="gantt-row gantt-project"><div class="gantt-label"><b>${esc(project.name)}</b><span class="muted small">${esc(fmtDate(project.start))} to ${esc(fmtDate(project.due))}</span></div><div class="gantt-track"><span class="gantt-bar s-project" style="left:${pct(toDay(project.start))};width:${width(toDay(project.start), toDay(project.due))}"></span></div></div>` : ""}
        ${milestones.length ? `<div class="gantt-row gantt-milestones"><div class="gantt-label"><b>Milestones</b><span class="muted small">${milestones.filter((m) => m.done).length} of ${milestones.length} reached</span></div><div class="gantt-track">${milestones.map((m) => `<span class="gantt-ms${m.done ? " done" : toDay(m.date) < now ? " late" : ""}" style="left:${pct(toDay(m.date))}" title="${esc(`${m.title}: ${fmtDate(m.date)}${m.done ? " (reached)" : ""}`)}"><i></i><em>${esc(m.title)}</em></span>`).join("")}</div></div>` : ""}
        ${rows.map(bar).join("")}
      </div>
    </div></div>
    ${unscheduled.length ? `<p class="muted small gantt-note">${icon("calendar", 13)} ${unscheduled.length} task${unscheduled.length === 1 ? " has" : "s have"} no due date and ${unscheduled.length === 1 ? "isn't" : "aren't"} shown: ${unscheduled.slice(0, 4).map((t) => `<button type="button" class="linkish" data-open-task="${t.id}">${esc(t.title)}</button>`).join(", ")}${unscheduled.length > 4 ? "…" : ""}</p>` : ""}
  </section>`;

  // Open on the current few weeks: three weeks before today at the left edge.
  const scroller = el.querySelector(".gantt-scroll");
  if (scroller) scroller.scrollLeft = Math.max(0, (now - from - 21) * dayPx);

  el.addEventListener("click", (e) => {
    const open = e.target.closest("[data-open-task]");
    if (open) openTask(open.dataset.openTask);
  });
};

