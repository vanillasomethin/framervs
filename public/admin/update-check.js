// Google update check for Admin > SEO, built on the "Google Update Ready Check" skill
// (.claude/skills/google-update-ready-check). It runs the steps that are pure data on the
// site's own Search Console numbers: which Google update or logged ranking bug covers a drop,
// whether its rollout has finished, the week before against the week after (Google's own
// method), the same weeks a year earlier, brand against non-brand and the pages that moved.
// The judgement steps (spam policies, people-first content) stay a checklist for a person:
// ticking one changes the verdict, and an unticked box means "not checked", never "clear".

// Every ranking update and ranking bug on Google's Search Status Dashboard, Nov 2021 to Dec 2026
// [incident id, name, type, rollout start, rollout end] (US/Pacific dates). The live dashboard
// (fetched server-side, newest year only) is merged over this, so new updates appear by themselves.
export const HISTORY = [
  ["AFdXceQVsh1GEfKFvHyD", "November 2021 spam update", "spam", "2021-11-03", "2021-11-11"],
  ["FncPfR7zRSZ3diemah4o", "November 2021 core update", "core", "2021-11-17", "2021-11-30"],
  ["hgwP7ei5H1uKbYSeZrBZ", "December 2021 product reviews update", "reviews", "2021-12-01", "2021-12-21"],
  ["zDCQR5mxLU3ZrQeQvwqN", "Page experience update for desktop", "other", "2022-02-22", "2022-03-03"],
  ["iYWoNu4QXRsQUrzxrbLv", "March 2022 product reviews update", "reviews", "2022-03-23", "2022-04-06"],
  ["GHwLLtDS64a7nDng8xhD", "May 2022 core update", "core", "2022-05-25", "2022-06-09"],
  ["Xiid524od7fpCak86sNS", "July 2022 product reviews update", "reviews", "2022-07-27", "2022-08-02"],
  ["sbKc4YSptrSxcUZFDKwU", "August 2022 helpful content update", "helpful", "2022-08-25", "2022-09-09"],
  ["Y2Cg5k2xLJvfNqR58kEt", "September 2022 core update", "core", "2022-09-12", "2022-09-26"],
  ["ZYwuBXDhkwaoop2V5epM", "September 2022 product reviews update", "reviews", "2022-09-20", "2022-09-26"],
  ["SAeYuxVSo39HHotQNXHr", "October 2022 spam update", "spam", "2022-10-19", "2022-10-21"],
  ["XMdX5PmbMvKW4fv3CRvn", "December 2022 helpful content update", "helpful", "2022-12-05", "2023-01-12"],
  ["CxXUEK28vCKqkNocPhKR", "December 2022 link spam update", "spam", "2022-12-14", "2023-01-12"],
  ["NDjZ11MEUJb5i62hy5aN", "February 2023 product reviews update", "reviews", "2023-02-21", "2023-03-07"],
  ["Cou8Tr74r7EXNthuEsaG", "March 2023 core update", "core", "2023-03-15", "2023-03-29"],
  ["5XRfC46rorevFt8yN8iR", "April 2023 reviews update", "reviews", "2023-04-12", "2023-04-26"],
  ["nBtYtBeex4GYBbdDS2LX", "August 2023 core update", "core", "2023-08-22", "2023-09-08"],
  ["53diuQvcEsgzqXTPBb8p", "September 2023 helpful content update", "helpful", "2023-09-14", "2023-09-28"],
  ["NzcEhGMDhbQEdXCS35xL", "October 2023 spam update", "spam", "2023-10-04", "2023-10-20"],
  ["fCUAy6TvbDMkkLAGcwkj", "Ranking is experiencing an ongoing issue", "bug", "2023-10-05", "2023-10-31"],
  ["VKyoS53ULWzSp8BoDxqk", "October 2023 core update", "core", "2023-10-05", "2023-10-19"],
  ["WtY1CQgfqrr2cjxKbyUk", "November 2023 core update", "core", "2023-11-02", "2023-11-28"],
  ["VqRTcmyQCwfpuYeaVNfn", "November 2023 reviews update", "reviews", "2023-11-08", "2023-12-07"],
  ["1jW2F89qC2NxJBWGiKxE", "March 2024 core update", "core", "2024-03-05", "2024-04-19"],
  ["iXz2PJfodvyjaVUeqxZE", "March 2024 spam update", "spam", "2024-03-05", "2024-03-20"],
  ["QdUeCQx3LRVbzQ3E7FiD", "June 2024 spam update", "spam", "2024-06-20", "2024-06-27"],
  ["gVx6b2o78zke7GrMidGy", "August 2024 core update", "core", "2024-08-15", "2024-09-04"],
  ["42XCLGtpuCZkzqe4dc6S", "Ranking is experiencing an ongoing issue.", "bug", "2024-08-15", "2024-08-20"],
  ["G7rp11wqTaTGn6JjiPF3", "November 2024 core update", "core", "2024-11-11", "2024-12-05"],
  ["V9nDKuo6nWKh2ThBALgA", "December 2024 core update", "core", "2024-12-12", "2024-12-19"],
  ["UUq2WSouY7PhSm8zvtD1", "December 2024 spam update", "spam", "2024-12-19", "2024-12-27"],
  ["zpmwuSwifjDjfrVdaZUx", "March 2025 core update", "core", "2025-03-13", "2025-03-27"],
  ["riq1AuqETW46NfBCe5NT", "June 2025 core update", "core", "2025-06-30", "2025-07-17"],
  ["a7Aainy6E9rZsmfq82xt", "August 2025 spam update", "spam", "2025-08-26", "2025-09-22"],
  ["DsirqJ1gpPRgVQeccPRv", "December 2025 core update", "core", "2025-12-11", "2025-12-30"],
  ["mYbNTqV1ytDc2fA8hUz4", "February 2026 Discover update", "discover", "2026-02-05", "2026-02-27"],
  ["VbnSXAH4SmEcxPtx4YSD", "March 2026 spam update", "spam", "2026-03-24", "2026-03-25"],
  ["7eTbAa2jWdToLkraZj5y", "March 2026 core update", "core", "2026-03-27", "2026-04-09"],
  ["wdAXJk6LRRihEjpzEeWE", "May 2026 core update", "core", "2026-05-21", "2026-06-02"],
  ["YUX1peHev5a4fkxLDiUQ", "June 2026 spam update", "spam", "2026-06-24", "2026-06-26"],
  ["LEubPCm2octf2uMqCFKE", "August 2026 spam update", "spam", "2026-08-18", "2026-08-21"],
  ["XhUDXP7A67iHCD2kmbVu", "September 2026 spam update", "spam", "2026-09-24", "2026-10-08"],
  ["WLxcJyC6jMWMfryxsKMc", "November 2026 core update", "core", "2026-11-10", "2026-11-24"],
  ["heo3hA3QQ3rnMjqxFW5z", "December 2026 spam update", "spam", "2026-12-08", "2026-12-10"],
  ["AXrqxXXdtSjj3672ux7X", "December 2026 core update", "core", "2026-12-02", "2026-12-18"],
];
const DASHBOARD = "https://status.search.google.com/incidents/";
// Most sites move less than this in an update week (skill's client data: three quarters of
// site-and-update pairs sat within 20 points of the median). Beyond it the change is worth a look.
const NORMAL_BAND = 20;
const BRAND = /vanilla|somethin|vanillasometh/i;
const DAY = 86400000;
const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const pct = (a, b) => (a ? ((b - a) / a) * 100 : b ? 100 : 0);
const sign = (n) => `${n > 0 ? "+" : ""}${n.toFixed(0)}%`;
const fmtDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const mergeUpdates = (live = []) => {
  const byId = new Map(HISTORY.map(([id, name, type, start, end]) => [id, { id, name, type, start, end }]));
  for (const u of live) byId.set(u.id, { ...byId.get(u.id), ...u });
  return [...byId.values()].sort((a, b) => (a.start || a.announced || "").localeCompare(b.start || b.announced || ""));
};

// Sum a daily series over [from, to] inclusive.
const windowSum = (daily, from, to) => {
  let clicks = 0, impressions = 0, posW = 0, days = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = daily.get(d);
    if (!r) continue;
    days++; clicks += r.clicks; impressions += r.impressions; posW += r.position * r.impressions;
  }
  return { clicks, impressions, position: impressions ? posW / impressions : null, days };
};

// Google's core update guide: compare the week before the update started with the week after,
// waiting at least a full week after the rollout completes.
export const windows = (u) => ({ before: [addDays(u.start, -7), addDays(u.start, -1)], after: u.end ? [addDays(u.end, 7), addDays(u.end, 13)] : null });

export const compare = (u, daily, today, lastData) => {
  if (!u.start) return { status: "announced", note: `Announced ${u.announced ? fmtDate(u.announced) : ""}, not released yet` };
  if (!u.end) return { status: "rolling", note: `Rolling out since ${fmtDate(u.start)}` };
  const recheck = addDays(u.end, 7);
  if (today < recheck) return { status: "settling", recheck, note: `Ended ${daysBetween(u.end, today)} day(s) ago · re-check ${fmtDate(recheck)}` };
  const w = windows(u);
  if (w.after[1] > lastData) return { status: "waiting", recheck: addDays(w.after[1], 3), note: `Search Console data for the week after arrives by ${fmtDate(addDays(w.after[1], 3))}` };
  const before = windowSum(daily, ...w.before), after = windowSum(daily, ...w.after);
  if (before.days < 7 || after.days < 7) return { status: "nodata", note: "Outside the Search Console data range" };
  const ly = [addDays(w.before[0], -364), addDays(w.before[1], -364), addDays(w.after[0], -364), addDays(w.after[1], -364)];
  const lyBefore = windowSum(daily, ly[0], ly[1]), lyAfter = windowSum(daily, ly[2], ly[3]);
  return {
    status: "done", windows: w, before, after,
    clicks: pct(before.clicks, after.clicks), impressions: pct(before.impressions, after.impressions),
    lastYear: lyBefore.days === 7 && lyAfter.days === 7 && lyBefore.clicks ? pct(lyBefore.clicks, lyAfter.clicks) : null,
  };
};

// Google's examples: "dropping from position 2 to 4" needs no drastic action; "from position 4 to
// 29" needs a deeper assessment. So: a page that fell from page one to beyond page two is large,
// moves of three places or fewer are small, anything else is in between.
export const sizeOf = (pages) => {
  if (!pages.length) return "unknown";
  if (pages.some((p) => p.before <= 10 && p.after > 20)) return "large";
  if (pages.every((p) => p.after - p.before <= 3)) return "small";
  return "medium";
};

// One verdict, in the skill's order: PANIC, then LET IT PLAY OUT while an update settles,
// then GET TO WORK for a large real drop.
export const verdict = ({ focus, cmp, overlaps, size, brand, flags }) => {
  const f = flags || {};
  const spam = ["manual", "security", "scaled", "reputation", "expired", "links"].filter((k) => f[k]);
  if (spam.length) return { v: "PANIC", why: "A spam-policy match, manual action or security issue outweighs everything else.", move: f.manual ? "Fix what the manual action names, then request a review in Search Console." : f.security ? "Clean up the security issue, then request a review in Search Console." : "Remove or rework the pages or links that match the policy.", dont: "Don't publish more pages of the same kind to make up the traffic." };
  if (f.technical || f.move) return { v: "GET TO WORK", why: f.technical ? "A technical change (indexing, robots.txt, server errors) explains drops that look like an update." : "URLs changed in the month before; Google says rankings can fluctuate while it recrawls.", move: f.technical ? "Fix the indexing or crawl problem in Search Console's Page indexing report." : "Check every old URL 301s to its new one and resubmit the sitemap.", dont: "Don't blame the update for a technical cause." };
  if (overlaps.some((u) => u.type === "bug")) return { v: "LET IT PLAY OUT", why: "A ranking bug Google logged covers this date; the drop may have nothing to do with the site.", move: `Re-check after the bug window plus a week.`, dont: "Don't change pages while Google's own systems were misbehaving." };
  if (cmp.status !== "done") return { v: "LET IT PLAY OUT", why: cmp.status === "nodata" ? "There is no Search Console data for the weeks Google's method compares." : `${focus.name} has not settled: ${cmp.note}.`, move: cmp.recheck ? `Re-check on ${fmtDate(cmp.recheck)}.` : "Re-check once Google marks the rollout complete, plus a week.", dont: "Don't change pages while an update is still rolling out: you lose the evidence of what it did." };
  if (cmp.clicks > -NORMAL_BAND) return { v: "LET IT PLAY OUT", why: `Clicks moved ${sign(cmp.clicks)}: within the range most sites move in an update week.`, move: `Keep improving pages as planned; look again after the next update.`, dont: "Don't rewrite pages in reaction to normal re-sorting." };
  if (cmp.lastYear != null && cmp.lastYear <= -NORMAL_BAND && Math.abs(cmp.lastYear - cmp.clicks) <= 10) return { v: "LET IT PLAY OUT", why: `The same weeks last year fell ${sign(cmp.lastYear)}: this looks seasonal, not the update.`, move: "Compare with Google Trends for the main topics before acting.", dont: "Don't treat a seasonal dip as a penalty." };
  if (size === "small") return { v: "LET IT PLAY OUT", why: "The pages that lost clicks moved three places or fewer, Google's \"no need to take drastic action\" case.", move: "Re-check after the next update.", dont: "Don't take drastic action for small position changes." };
  const held = cmp.impressions > -10;
  const spamUpdate = focus.type === "spam";
  return {
    v: "GET TO WORK",
    why: `Clicks fell ${Math.abs(cmp.clicks).toFixed(0)}% after ${focus.name}${brand && brand.nonBrand != null ? ` (non-brand searches ${sign(brand.nonBrand)})` : ""}${size === "large" ? ", with pages falling off page one" : ""}.`,
    move: spamUpdate ? "This landed on a spam update: go through the spam-policy checklist below first (bulk pages, bought links, off-topic sections)."
      : held ? "Impressions held but clicks fell: rewrite the titles and descriptions of the pages that lost most, and check which search features now sit above them."
      : "Review the page that lost most against Google's people-first questions below, and deepen it rather than adding new pages.",
    dont: "Don't publish a batch of new pages to win the traffic back.",
  };
};

const CHECKS = [
  ["Not an update", [
    ["manual", "Search Console > Security & Manual Actions shows a manual action", "https://search.google.com/search-console/manual-actions"],
    ["security", "Search Console shows a security issue (hacked content, malware)", "https://search.google.com/search-console/security-issues"],
    ["technical", "Page indexing or Crawl stats changed at the same time (noindex, robots.txt, server errors)", "https://search.google.com/search-console/index"],
    ["move", "URLs changed in the month before (migration, redesign, CMS change)", null],
  ]],
  ["Spam policies (a match means PANIC)", [
    ["scaled", "Scaled content abuse: \"many pages are generated for the primary purpose of manipulating Search rankings\" (near-identical pages per city or keyword)", "https://developers.google.com/search/docs/essentials/spam-policies#scaled-content"],
    ["reputation", "Site reputation abuse: third-party pages published \"with little or no first-party oversight\"", "https://developers.google.com/search/docs/essentials/spam-policies#site-reputation"],
    ["expired", "Expired domain abuse: a bought domain repurposed to host low-value content", "https://developers.google.com/search/docs/essentials/spam-policies#expired-domains"],
    ["links", "Link spam: paid or exchanged links, link networks", "https://developers.google.com/search/docs/essentials/spam-policies#link-spam"],
  ]],
];
const PEOPLE_FIRST = [
  "Does the content provide original information, reporting, research, or analysis?",
  "Does your content clearly demonstrate first-hand expertise and a depth of knowledge?",
  "Is this content written or reviewed by an expert or enthusiast who demonstrably knows the topic well?",
  "Are you producing lots of content on many different topics in hopes that some of it might perform well in search results?",
  "Is the content primarily made to attract visits from search engines?",
  "Does your content leave readers feeling like they need to search again to get better information from other sources?",
];

export const mountUpdateCheck = (box, { seoApi, params, escapeHTML: esc }) => {
  box.innerHTML = `
    <div class="panel" style="margin-top:18px">
      <h2>Google update check</h2>
      <p class="muted">Traffic dropped? This matches the drop to every update and ranking bug on Google's Search Status Dashboard, then compares the week before the update with the week after its rollout (Google's own method), the same weeks last year, brand against non-brand searches and the pages that moved. Verdict: <b>PANIC</b>, <b>GET TO WORK</b> or <b>LET IT PLAY OUT</b>. Uses the property chosen above.</p>
      <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-top:12px">
        <label class="field" style="margin:0"><span>Drop started (optional)</span><input type="date" id="uc-date"></label>
        <button type="button" class="btn primary" id="uc-run">Run update check</button>
        <span class="muted" id="uc-msg" role="status"></span>
      </div>
      <div id="uc-out" style="margin-top:14px"></div>
    </div>`;
  const out = $(box, "#uc-out"), msg = $(box, "#uc-msg"), run = $(box, "#uc-run");
  let state = null, lastSite = "";
  const flags = {};

  const draw = () => {
    if (!state) return;
    const { updates, rows, focus, cmp, overlaps, pages, brand, today, dropDate, live } = state;
    const size = cmp.status === "done" ? sizeOf(pages) : "unknown";
    const V = verdict({ focus, cmp, overlaps, size, brand, flags });
    const colour = { "PANIC": "var(--danger)", "GET TO WORK": "var(--warn)", "LET IT PLAY OUT": "var(--ok)" }[V.v];
    const ticked = Object.values(flags).some(Boolean);
    const confidence = overlaps.filter((u) => u.id !== focus.id).length ? "low: more than one update or bug overlaps these weeks" : cmp.status !== "done" ? "medium: based on Google's rollout dates" : ticked ? "medium: includes your checklist answers" : "low until the checklist below is done: data only, nothing on the pages was checked";
    const path = (u) => { try { return new URL(u).pathname; } catch { return u; } };
    out.innerHTML = `
      <div class="uc-verdict" style="border:1px solid var(--line);border-left:4px solid ${colour};border-radius:var(--radius);padding:18px 20px;background:var(--panel-2, transparent)">
        <p style="margin:0;font-size:22px;font-weight:700;color:${colour}">VERDICT: ${V.v}</p>
        <p class="muted" style="margin:4px 0 12px">Confidence: ${esc(confidence)}</p>
        <p style="margin:0 0 10px">${esc(V.why)}</p>
        <p style="margin:0 0 4px"><b>First move:</b> ${esc(V.move)}</p>
        <p style="margin:0"><b>Do not:</b> ${esc(V.dont)}</p>
      </div>
      <div class="table-wrap"><table class="data-table"><tbody>
        <tr><th>What was running</th><td>${overlaps.length ? overlaps.map((u) => `<a href="${DASHBOARD}${esc(u.id)}" target="_blank" rel="noopener">${esc(u.name)}</a> (${esc(fmtDate(u.start))}${u.end ? ` to ${esc(fmtDate(u.end))}` : ", still rolling out"})`).join("; ") : "No logged update or ranking bug: Google also runs smaller unannounced updates"}</td></tr>
        <tr><th>Update checked</th><td>${focus.id ? `<a href="${DASHBOARD}${esc(focus.id)}" target="_blank" rel="noopener">${esc(focus.name)}</a>` : "no logged update"}${dropDate ? ` · drop from ${esc(fmtDate(dropDate))}` : " · the most recent update that cut clicks, else the most recent update"}${overlaps.filter((u) => u.id !== focus.id).length ? ' · <b>more than one update overlaps: the change cannot be pinned on one</b>' : ""}</td></tr>
        <tr><th>Rollout status</th><td>${esc(cmp.status === "done" ? `Finished ${fmtDate(focus.end)}` : cmp.note)}</td></tr>
        <tr><th>Size of the drop</th><td>${cmp.status === "done" ? `${esc(size)} · clicks ${esc(sign(cmp.clicks))} (${cmp.before.clicks} → ${cmp.after.clicks}), impressions ${esc(sign(cmp.impressions))}, average position ${cmp.before.position ? cmp.before.position.toFixed(1) : "—"} → ${cmp.after.position ? cmp.after.position.toFixed(1) : "—"} · weeks of ${esc(fmtDate(cmp.windows.before[0]))} and ${esc(fmtDate(cmp.windows.after[0]))}` : "unknown until the comparison week has data"}</td></tr>
        <tr><th>Same weeks last year</th><td>${cmp.lastYear == null ? "not enough data" : `clicks ${esc(sign(cmp.lastYear))}`}</td></tr>
        <tr><th>Brand / non-brand</th><td>${brand ? `brand clicks ${brand.brand == null ? "—" : esc(sign(brand.brand))}, non-brand ${brand.nonBrand == null ? "—" : esc(sign(brand.nonBrand))} (top 250 queries; Google hides rare ones)` : "not checked"}</td></tr>
      </tbody></table></div>
      ${pages.length ? `<h3 style="margin-top:16px">Pages that lost most clicks</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Page</th><th>Clicks before → after</th><th>Position before → after</th></tr></thead><tbody>${pages.map((p) => `<tr><td><a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(path(p.page))}</a></td><td>${p.clicksBefore} → ${p.clicksAfter}</td><td>${p.before.toFixed(1)} → ${p.after.toFixed(1)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <h3 style="margin-top:16px">Checklist (a person has to look)</h3>
      <p class="muted">Tick only what you found. An unticked box means not checked, not clear. Ticking a spam-policy box, a manual action or a security issue makes the verdict PANIC.</p>
      ${CHECKS.map(([title, items]) => `<h4 style="margin:12px 0 6px">${esc(title)}</h4>${items.map(([k, label, href]) => `<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" data-uc-flag="${k}" ${flags[k] ? "checked" : ""}><span>${esc(label)}${href ? ` · <a href="${esc(href)}" target="_blank" rel="noopener">open</a>` : ""}</span></label>`).join("")}`).join("")}
      <h4 style="margin:12px 0 6px">People-first questions (for the pages above)</h4>
      <ul>${PEOPLE_FIRST.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
      <p class="muted">From Google's guidance on <a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content" target="_blank" rel="noopener">helpful, people-first content</a>. Google says improvements "could take several months" to show, and there is "no guarantee" changes will move rankings.</p>
      <details style="margin-top:14px"><summary>Every update in your Search Console range (${updates.length})</summary>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>Update</th><th>Rollout</th><th>Clicks, week before → week after</th><th>Same weeks last year</th></tr></thead><tbody>
        ${updates.slice().reverse().map((u) => { const c = compare(u, rows, today, state.lastData); return `<tr><td><a href="${DASHBOARD}${esc(u.id)}" target="_blank" rel="noopener">${esc(u.name)}</a></td><td>${esc(u.start ? `${fmtDate(u.start)}${u.end ? ` to ${fmtDate(u.end)}` : " · rolling out"}` : "announced")}</td><td>${c.status === "done" ? `${c.before.clicks} → ${c.after.clicks} <b style="color:${c.clicks <= -NORMAL_BAND ? "var(--danger)" : "inherit"}">${esc(sign(c.clicks))}</b>` : esc(c.note)}</td><td>${c.status === "done" && c.lastYear != null ? esc(sign(c.lastYear)) : "—"}</td></tr>`; }).join("")}
        </tbody></table></div>
        <p class="muted">Updates list: ${live ? "Google's live dashboard, merged with" : "Google's dashboard could not be reached; using"} the bundled history.</p>
      </details>`;
  };
  out.addEventListener("change", (e) => {
    const k = e.target.dataset?.ucFlag;
    if (k) { flags[k] = e.target.checked; draw(); }
  });

  run.addEventListener("click", async () => {
    const p = params();
    if (!p.siteUrl) { msg.textContent = "Connect Google and choose a property first."; return; }
    // Checklist answers belong to one site: never carry them to another property.
    if (p.siteUrl !== lastSite) { for (const k of Object.keys(flags)) delete flags[k]; lastSite = p.siteUrl; }
    run.disabled = true; msg.textContent = "Loading Google's update list and 16 months of Search Console data…";
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [liveRes, series] = await Promise.all([
        seoApi({ action: "updates" }).catch(() => null),
        seoApi({ action: "query", siteUrl: p.siteUrl, startDate: addDays(today, -485), endDate: addDays(today, -2), dimensions: ["date"] }),
      ]);
      const rows = new Map((series.rows || []).map((r) => [r.keys[0], r]));
      const dates = [...rows.keys()].sort();
      if (!dates.length) throw new Error("No Search Console data for this property.");
      const lastData = dates[dates.length - 1], firstData = dates[0];
      const all = mergeUpdates(liveRes?.updates || []);
      const inRange = all.filter((u) => !u.start || (u.end || today) >= firstData);
      const dropDate = $(box, "#uc-date").value || "";
      let overlaps, focus;
      if (dropDate) {
        overlaps = all.filter((u) => u.start && u.start <= dropDate && dropDate <= addDays(u.end || today, 7));
        focus = overlaps.filter((u) => u.type !== "bug").pop() || overlaps[overlaps.length - 1] || { id: "", name: "the drop", type: "none", start: dropDate, end: dropDate };
      } else {
        const done = inRange.filter((u) => u.type !== "bug" && u.start).map((u) => ({ u, c: compare(u, rows, today, lastData) }));
        const hit = done.filter((x) => x.c.status === "done" && x.c.clicks <= -NORMAL_BAND).pop();
        if (!done.length) throw new Error("No Google update falls inside this property's Search Console data yet.");
        focus = (hit || done[done.length - 1]).u;
        overlaps = all.filter((u) => u.start && u.start <= (focus.end || today) && focus.start <= addDays(u.end || today, 7));
      }
      const cmp = compare(focus, rows, today, lastData);
      // Name every update or bug that touched either comparison week, not just the loudest one.
      if (cmp.status === "done") {
        const [from, to] = [cmp.windows.before[0], cmp.windows.after[1]];
        overlaps = all.filter((u) => u.start && u.start <= to && from <= (u.end || today));
      }
      let pages = [], brand = null;
      if (cmp.status === "done") {
        const q = (dims, [startDate, endDate]) => seoApi({ action: "query", siteUrl: p.siteUrl, startDate, endDate, dimensions: dims }).then((d) => d.rows || []);
        const [pb, pa, qb, qa] = await Promise.all([q(["page"], cmp.windows.before), q(["page"], cmp.windows.after), q(["query"], cmp.windows.before), q(["query"], cmp.windows.after)]);
        const after = new Map(pa.map((r) => [r.keys[0], r]));
        pages = pb.map((r) => { const a = after.get(r.keys[0]); return { page: r.keys[0], clicksBefore: r.clicks, clicksAfter: a?.clicks || 0, before: r.position, after: a?.position || 100 }; })
          .filter((x) => x.clicksBefore > x.clicksAfter).sort((x, y) => (y.clicksBefore - y.clicksAfter) - (x.clicksBefore - x.clicksAfter)).slice(0, 5);
        const split = (list) => list.reduce((s, r) => { s[BRAND.test(r.keys[0]) ? "b" : "n"] += r.clicks; return s; }, { b: 0, n: 0 });
        const sb = split(qb), sa = split(qa);
        brand = { brand: sb.b ? pct(sb.b, sa.b) : null, nonBrand: sb.n ? pct(sb.n, sa.n) : null };
      }
      state = { updates: inRange, rows, focus, cmp, overlaps, pages, brand, today, lastData, dropDate, live: !!liveRes };
      draw();
      msg.textContent = `Checked against ${all.length} logged updates · data ${fmtDate(firstData)} to ${fmtDate(lastData)}.`;
    } catch (error) {
      msg.textContent = error.message;
    } finally { run.disabled = false; }
  });
};

const $ = (root, sel) => root.querySelector(sel);
