// Resources: the two outside guides the studio works from (links only, never
// copies), and a "magic number" tool that applies the playbook's method to the
// studio's own CRM and proposals: revenue goal -> projects -> enquiries a month,
// and which of the three levers (enquiries, conversion, average fee) is furthest
// from healthy. Wording and figures here are our own working of the method.

import { app, toast } from "../core.js";
import { data, today, addDays, saveSettings } from "./data.js";
import { icon, esc, mount, pill } from "./ui.js";

const RATE_SHEET = {
  title: "Master Rate Sheet 2026 (Excel template)",
  by: "Eazy Dezyn",
  text: "An Excel rate-sheet template: material rates, labour, manual allowances, overhead and profit give a finished rate per unit. The same structure runs in Rates in this admin.",
  links: [
    ["Download template and sample (Drive)", "https://drive.google.com/file/d/1KHTB640sEwZgatSiUBjqO-MEqHY2cMwh/view?usp=sharing"],
    ["User guide (always the latest)", "https://docs.google.com/document/d/e/2PACX-1vT8qohP7l1-R9PhYC_XsK23-PoSez4IR3S_SbaUF8ukC_WMon04DZ1Goqx985eSEgawK_OHz4MuFv8n/pub"],
  ],
  inApp: [["Open Rates", "#/rates"]],
};
const PLAYBOOK = {
  title: "Business of Design: Marketing Mission Playbook (55 pages)",
  by: "Eazy Dezyn",
  text: "Mission 1: find your magic number (enquiries needed a month), the 3 levers of revenue, a tracker and a 20-minute monthly habit. Mission 2: find your WHO (the one kind of client you market to). The PDF is the publisher's; keep a link to your copy here rather than a second copy of it.",
  inApp: [["Studio health", "#/health"], ["CRM", "#/crm"]],
};

const CHEAP = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString("en-IN")}`);
const HEALTHY = { convLow: 0.2, convHigh: 0.3, convNewLow: 0.1 };

// The 6 steps. Projects and enquiries are rounded UP: 3.2 projects means 4.
export const magicNumber = ({ goal, fee, conversion }) => {
  const g = Number(goal), f = Number(fee), c = Number(conversion);
  if (!(g > 0) || !(f > 0) || !(c > 0) || c > 1) return null;
  const projects = Math.ceil(g / f);
  const perYear = Math.ceil(projects / c);
  return { projects, perYear, perMonth: Math.ceil(perYear / 12) };
};

const ownNumbers = (days = 180) => {
  const since = addDays(today(), -days);
  const leads = data.leads.filter((l) => (l.createdAt || "").slice(0, 10) >= since);
  const decided = leads.filter((l) => ["won", "lost"].includes(l.stage));
  const won = leads.filter((l) => l.stage === "won").length;
  const fees = data.proposals.filter((p) => p.status === "accepted").map((p) => Number(((p.levels || []).find((l) => l.name === p.acceptedLevel) || {}).feeRupees) || 0).filter((n) => n > 0);
  const sources = new Map();
  for (const l of leads) {
    const s = sources.get(l.source || "Unknown") || { n: 0, won: 0 };
    s.n += 1;
    if (l.stage === "won") s.won += 1;
    sources.set(l.source || "Unknown", s);
  }
  return {
    days,
    perMonth: leads.length / (days / 30),
    conversion: decided.length >= 5 ? won / decided.length : null,
    decided: decided.length,
    avgFee: fees.length ? fees.reduce((t, n) => t + n, 0) / fees.length : null,
    feeCount: fees.length,
    sources: [...sources.entries()].sort((a, b) => b[1].n - a[1].n),
  };
};

const stuck = (own, magic) => {
  const out = [];
  if (magic && own.perMonth < magic.perMonth) out.push(["Enquiries", `${own.perMonth.toFixed(1)} a month against the ${magic.perMonth} needed. Pull this first: know who you serve and show up where they are (Mission 2).`]);
  if (own.conversion !== null && own.conversion < HEALTHY.convLow) out.push(["Conversion", `${Math.round(own.conversion * 100)}% of decided enquiries sign. Under 20% once established points at price, the first call, or the kind of enquiry you attract. Fix before spending more on ads.`]);
  if (own.conversion !== null && own.conversion > HEALTHY.convHigh) out.push(["Fee", `${Math.round(own.conversion * 100)}% signing is above 30%: possibly too cheap or saying yes to everyone. Test a higher fee.`]);
  return out;
};


// The 12-step route from first enquiry to after handover, each step pointing at
// the admin page where it is done.
const ROADMAP = [
  ["First enquiry", "Log it the day it arrives, with its source.", "#/crm", "CRM"],
  ["Qualifying call", "Serious client or time-waster? Ask location, site status, budget, timeline, who decides.", "#/crm", "CRM"],
  ["Site visit and brief", "What the family really wants.", "#/sites", "Site management"],
  ["Block estimate", "In the 1st meeting, in about 10 minutes.", "/estimator/", "Estimator"],
  ["Proposal, presented", "Presented live, never sent as a PDF first.", "#/proposals", "Proposals"],
  ["Contract and 10% token", "Now they are your client.", "#/contracts", "Contracts and quotes"],
  ["Design sign-off", "Every change on paper.", "#/projects", "Projects"],
  ["BOQ and material freeze", "Budget locked before site starts.", "#/rates", "Rates"],
  ["Site execution", "5-stage quality check.", "#/sites", "Site management"],
  ["Handover kit", "10 items, 1 clean handover.", "#/projects", "Projects"],
  ["Final payment", "Collected on time.", "#/billing", "Billing"],
  ["After handover", "Warranty, AMC, 2 referrals.", "#/clients", "Clients"],
];


// --- Client profile worksheet (Mission 2: find your WHO) -----------------------
// Choose one kind of client to market to for 12 months, score it, describe them
// in five parts using their own words, and see which of their four silent
// questions your marketing leaves unanswered. Saved in settings under `who`.
const FACTORS = [
  ["prof", "Profitability", "Can they afford you, and is there repeat work?"],
  ["pass", "Passion", "Do you want to work with these people?"],
  ["mkt", "Market size", "Enough of them in your own city?"],
  ["reach", "Reachability", "A place, partner or group through which to reach them?"],
  ["comp", "Competition", "10 = few designers serve them but people clearly buy."],
  ["grow", "Growth", "Bigger or smaller in 5 years?"],
  ["cred", "Your credibility", "Projects, photos and happy clients like theirs today (not your hope)."],
];
const SILENT = [
  ["Who are you?", "Is this designer for someone like me? Name them, their city, their situation and budget."],
  ["Are you good enough for me?", "Proof sorted for them: their kind of home, their budget, before and after, video testimonials."],
  ["Will you charge me fairly?", "Explain the stages of the estimate and how cost is firmed up. \"Don't worry, we're reasonable\" raises suspicion."],
  ["Is now the right time?", "Many are not ready yet. Stay in touch every month with something useful until they are."],
];
const PROFILE_PARTS = [
  ["psycho", "Psychographics", "Values, lifestyle, aspirations, what they believe about design."],
  ["pain", "Pain points", "What frustrates them, what stops them, what they fear about hiring a designer."],
  ["desires", "Desires", "Their dream outcome, and how they want to feel in the home."],
  ["behav", "Behaviours", "Where they are online, who they trust, who decides and how."],
];
const DEMO = [["age", "Age range"], ["income", "Income or budget"], ["city", "City and areas"], ["family", "Family status"], ["occupation", "Occupation"], ["home", "Home type"]];
const emptyWho = () => ({ niches: [0, 1, 2].map(() => ({ name: "", s: {} })), statement: {}, profile: {}, questions: SILENT.map(() => ({})), gaps: ["", "", ""], words: [], commit: {}, checks: {} });
const who = () => { const w = data.settings.who || {}; const e = emptyWho(); return { ...e, ...w, niches: (w.niches || e.niches).concat(e.niches).slice(0, 3), questions: SILENT.map((_, i) => (w.questions || [])[i] || {}), gaps: [0, 1, 2].map((i) => (w.gaps || [])[i] || "") }; };
const setPath = (obj, path, value) => { const keys = path.split("."); let o = obj; keys.slice(0, -1).forEach((k) => { o[k] = o[k] ?? {}; o = o[k]; }); o[keys[keys.length - 1]] = value; };
const nicheTotal = (n) => FACTORS.reduce((t, [k]) => t + (Number(n.s[k]) || 0), 0);
export const nicheVerdict = (niches) => {
  const scored = niches.filter((n) => n.name.trim() && FACTORS.every(([k]) => Number(n.s[k]) >= 1)).map((n) => ({ name: n.name.trim(), total: nicheTotal(n) })).sort((a, b) => b.total - a.total);
  if (!scored.length) return null;
  if (scored[0].total < 35) return { tone: "bad", text: "All totals are below 35 of 70: none fits you yet. Pick two others, or build your own (a kind of person or property + your area + a budget band), and score again." };
  if (scored[1] && scored[1].total === scored[0].total) return { tone: "warn", text: `${scored[0].name} and ${scored[1].name} are tied on ${scored[0].total}. Choose the one where you already have photos and a happy client: credibility takes longest to build.` };
  return { tone: "ok", text: `${scored[0].name} leads with ${scored[0].total} of 70. If that makes you unhappy, recheck your passion score. Commit for 12 months.` };
};
const areaFor = (name, value, rows = 3) => `<textarea rows="${rows}" data-w="${name}">${esc(value || "")}</textarea>`;
const whoPanel = () => {
  const w = who();
  const verdict = nicheVerdict(w.niches);
  const checks = w.checks || {};
  const tick = (key, label) => `<label class="check-line"><input type="checkbox" data-w="checks.${key}" ${checks[key] ? "checked" : ""}> ${esc(label)}</label>`;
  const st = w.statement || {};
  return `<div class="panel" id="who"><h2 class="panel-title">Client profile: your WHO</h2>
    <p class="small muted">Choose one kind of client to market to for the next 12 months. This narrows your marketing, not your door: if someone else finds you and you can do the work well, take it. Fill what you know, then correct it with what real clients say.</p>

    <h3 class="subhead">1 · Score your shortlist</h3>
    <p class="small muted">Name up to 3 niches (a kind of person or property, e.g. newly married couples, landlords, senior citizens, studio apartments). Score each factor 1 to 10 on today's truth. Highest total of 70 wins.</p>
    <div class="table-wrap"><table class="table compact"><thead><tr><th>Factor</th>${w.niches.map((n, i) => `<th><input type="text" data-w="niches.${i}.name" value="${esc(n.name)}" placeholder="Niche ${i + 1}"></th>`).join("")}</tr></thead><tbody>
      ${FACTORS.map(([k, label, hint]) => `<tr><td><b>${esc(label)}</b> <span class="small muted block">${esc(hint)}</span></td>${w.niches.map((n, i) => `<td><input type="number" min="1" max="10" step="1" data-w="niches.${i}.s.${k}" value="${esc(n.s[k] ?? "")}"></td>`).join("")}</tr>`).join("")}
      <tr><td><b>Total out of 70</b></td>${w.niches.map((n) => `<td class="num"><b>${nicheTotal(n) || "–"}</b></td>`).join("")}</tr>
    </tbody></table></div>
    ${verdict ? `<p class="small ${verdict.tone === "ok" ? "" : "warn"}">${esc(verdict.text)}</p>` : '<p class="small muted">Fill a name and all 7 scores for a niche to see the verdict.</p>'}
    <p class="small muted">Not sure about credibility? Look at who has already hired you: ${data.leads.filter((l) => l.stage === "won").length} won leads in the CRM.</p>
    <div class="mini-list">${tick("c1", "I can name 5 real people or families in my city who fit this niche.")}${tick("c2", "I can name 2 places, partners or groups through which I can reach them.")}${tick("c3", "I have 1 project, or 1 person I can do a project for, to begin building proof.")}${tick("c4", "I know at least 1 person like this who has paid a designer, not only a contractor.")}</div>

    <h3 class="subhead">2 · Your WHO statement</h3>
    <div class="form-grid">
      <label class="field half"><span class="lbl">I help (who)</span><input type="text" data-w="statement.who" value="${esc(st.who || "")}"></label>
      <label class="field half"><span class="lbl">in (city or area)</span><input type="text" data-w="statement.city" value="${esc(st.city || "")}"></label>
      <label class="field half"><span class="lbl">get (the result they want)</span><input type="text" data-w="statement.result" value="${esc(st.result || "")}"></label>
      <label class="field half"><span class="lbl">in the range of (₹)</span><input type="text" data-w="statement.range" value="${esc(st.range || "")}" placeholder="12 to 20 lakh"></label>
    </div>
    ${st.who && st.city && st.result ? `<p class="small"><b>I help ${esc(st.who)} in ${esc(st.city)} get ${esc(st.result)}${st.range ? `, in the range of ₹${esc(st.range)}` : ""}.</b></p>` : ""}
    <div class="mini-list">${tick("s1", "A stranger can tell who it is for in 5 seconds.")}${tick("s2", "The wrong client can tell it is not for them.")}${tick("s3", "Most designers in my city could not say this same line.")}</div>

    <h3 class="subhead">3 · Their profile in 5 parts</h3>
    <p class="small muted">Talk to 3 people who fit the niche (past clients, friends, neighbours), 15 minutes each, nothing to sell. Ask: the first tension when they decided to do up the home; the biggest fear about hiring a designer; where they looked for designers and who they trusted; how they want to feel at home; who made the final decision and why. Write their exact words below and in the log.</p>
    <div class="form-grid">${DEMO.map(([k, label]) => `<label class="field half"><span class="lbl">${esc(label)}</span><input type="text" data-w="profile.${k}" value="${esc((w.profile || {})[k] || "")}"></label>`).join("")}</div>
    <div class="form-grid">${PROFILE_PARTS.map(([k, label, hint]) => `<label class="field half"><span class="lbl">${esc(label)} <em>${esc(hint)}</em></span>${areaFor("profile." + k, (w.profile || {})[k], 4)}</label>`).join("")}</div>
    <div class="mini-list">${tick("p1", "At least 3 lines in their exact words.")}${tick("p2", "Pains and desires both: some move away from a pain, others towards a dream.")}${tick("p3", "I know who they trust.")}${tick("p4", "I know who decides.")}</div>

    <h3 class="subhead">4 · Their 4 silent questions</h3>
    <p class="small muted">Look at your website, Instagram or WhatsApp intro as your WHO would. Tick Clear only if a stranger would get the answer without asking. A client never says which question went unanswered, they say "we'll get back to you".</p>
    <div class="table-wrap"><table class="table compact"><thead><tr><th>Their question</th><th>What I show for it today</th><th>Clear?</th><th>The 1 thing I'll add</th></tr></thead><tbody>
      ${SILENT.map(([q, hint], i) => `<tr><td><b>${i + 1}. ${esc(q)}</b> <span class="small muted block">${esc(hint)}</span></td><td>${areaFor(`questions.${i}.show`, w.questions[i].show, 2)}</td><td><input type="checkbox" data-w="questions.${i}.clear" ${w.questions[i].clear ? "checked" : ""}></td><td>${areaFor(`questions.${i}.add`, w.questions[i].add, 2)}</td></tr>`).join("")}
    </tbody></table></div>
    ${(() => { const gap = SILENT.findIndex((_, i) => !w.questions[i].clear); return gap >= 0 ? `<p class="small warn">First unanswered: ${esc(SILENT[gap][0])} Fix this one first.</p>` : w.questions.some((q) => q.show) ? '<p class="small muted">All four are marked clear.</p>' : ""; })()}
    <div class="form-grid">${[0, 1, 2].map((i) => `<label class="field"><span class="lbl">Gap ${i + 1}</span><input type="text" data-w="gaps.${i}" value="${esc(w.gaps[i])}"></label>`).join("")}</div>

    <h3 class="subhead">5 · Their words</h3>
    <p class="small muted">After every call, chat or site visit, add 1 sentence they said, exactly. Do not clean it up: Hinglish is perfect. Once a month read the list: the worry that shows up 3 times is your next post, your next caption, your first line on a call.</p>
    ${w.words.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Date</th><th>Who</th><th>What they said</th><th>Pain or wish</th><th>Where I'll use it</th><th></th></tr></thead><tbody>${w.words.map((r, i) => `<tr><td><input type="date" data-w="words.${i}.date" value="${esc(r.date || "")}"></td><td><input type="text" data-w="words.${i}.who" value="${esc(r.who || "")}"></td><td>${areaFor(`words.${i}.said`, r.said, 2)}</td><td><select data-w="words.${i}.kind"><option value=""></option><option ${r.kind === "Pain" ? "selected" : ""}>Pain</option><option ${r.kind === "Wish" ? "selected" : ""}>Wish</option></select></td><td><input type="text" data-w="words.${i}.use" value="${esc(r.use || "")}"></td><td><button type="button" class="btn small ghost" data-word-rm="${i}">Remove</button></td></tr>`).join("")}</tbody></table></div>` : ""}
    <div class="panel-actions"><button type="button" class="btn small" data-word-add>${icon("plus", 14)} Add a line</button></div>

    <h3 class="subhead">6 · Commit and review</h3>
    <div class="form-grid"><label class="field half"><span class="lbl">Committed on</span><input type="date" data-w="commit.date" value="${esc((w.commit || {}).date || "")}"></label></div>
    <p class="small muted">A niche is a 12-month decision, not a life sentence. Year 1: one niche, go deep (portfolio, testimonials, learning these people). Year 2: known for it, referrals come in, you can raise your fee. Year 3: add one related niche. After that, several niches with a team and systems. Check back at week 2 (conversations done?), week 6 (asking "which pain or desire does this speak to?" before each post), then day 30, 60 and 90 (do new enquiries sound like your WHO?). Add the CRM's source and "their words" to each enquiry; over 2 to 3 months see how many enquiries come from your WHO and how many sign.</p>
    <div class="mini-list">${tick("f1", "1 niche for 12 months.")}${tick("f2", "Their real words are in my profile.")}${tick("f3", "My statement passes the 3 checks.")}${tick("f4", "I read it out to 1 person and asked: who do you picture?")}</div>
  </div>`;
};

// --- Masterclass insights and routines (Business of Design masterclass, 13 Dec 2026) ---
// Our own working of the ideas: three promises, selling four separate services,
// a 7-day action plan, and a 30-minute Monday check of five numbers. Saved under
// settings.bod. The slide deck is the publisher's: keep a link, not a copy.
const PROMISES = [
  ["Find", "Marketing", "At least 10 real enquiries in 30 days from people who have never seen your Instagram."],
  ["Close", "Sales", "Close the next meeting at your full fee with no discount: understand first, present live and never send a PDF first, handle objections without discounting."],
  ["Keep", "Operations and finance", "Know where the money leaks, so your next project keeps more than your last two together. Higher profit comes from charging more, or finding bigger projects, only after the leaks are shut."],
];
const SERVICES = [
  ["design", "Design", "The drawings, 3Ds and selections: what gets built, on paper."],
  ["supervision", "Supervision", "On site, right heights, right finish, right sizes."],
  ["procurement", "Procurement", "Buying for them, or helping them buy right."],
  ["execution", "Execution", "Actually getting it built: managed (you hire and manage a carpenter, painter, electrical contractor) or your own team."],
];
const SEVEN_DAYS = [
  ["Make your site list", "10 places where interiors are about to start: property portals, RERA listings, 2 brokers, 1 drive."],
  ["Meet 10 people", "Who meet these families before you do. Introduce yourself and take their number."],
  ["Set up your Google profile", "Best project photos, and ask 3 past clients for a review."],
  ["Prepare your next meeting", "Your questions and your answer to \"kitne mein hoga?\". Say it out loud twice."],
  ["Make your 4-service menu", "One page with prices, and open your \"My Hours\" log."],
];
const bod = () => ({ days: {}, services: { value: "" }, monday: [], masterclassUrl: "", ...(data.settings.bod || {}) });
const weekStart = () => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().slice(0, 10); };
const thisWeek = () => {
  const since = weekStart();
  const proposals = data.proposals.filter((p) => p.sentAt && p.sentAt.slice(0, 10) >= since).length;
  const signed = data.proposals.filter((p) => p.status === "accepted" && (p.acceptedAt || "").slice(0, 10) >= since).length;
  const enquiries = data.leads.filter((l) => (l.createdAt || "").slice(0, 10) >= since).length;
  return { enquiries, proposals, signed, since };
};

const LEAD_CHANNELS = [
  ["Google Business Profile and reviews", "Keep categories (Architect, Interior designer), service area and real project photos current. Ask every client at handover for a review: https://g.page/r/CRCytf9WdvprEBE/review. Local searches are decided mostly here."],
  ["Builders and developers", "Residential projects still under construction need sales-gallery, show-flat and common-area design. Start from the public K-RERA project register and the builders' association directories, then Import list."],
  ["Commercial openings", "New cafes, clinics, salons and showrooms are visible before they open: shuttered units being fitted out, Instagram opening announcements, Google Maps new listings. Walk in and leave a card with the project page link."],
  ["NRI families", "Mangalorean and Kasaragod families abroad building or renovating at home. Offer the free Home Project Clarity Consultation by video call; community and alumni groups are where they ask for recommendations."],
  ["Referral partners", "Structural consultants, contractors, lawyers, valuers and bankers meet people the week they buy a plot. Agree a simple way to introduce clients, then thank them when a project signs."],
  ["Your own website", "Cost guides and the estimator already send enquiries into the CRM. Reply to every website enquiry within the hour; the CRM shows the median first-reply time."],
];
const TEMPLATES = [
  ["First message (WhatsApp)", "Hello {name}, this is {me} from Vanilla & Somethin', an architecture and interior studio in Mangaluru. We design homes and commercial spaces and saw {why}. Could I send you two or three relevant projects? There is no obligation."],
  ["Follow-up after a quote", "Hello {name}, following up on the quote we shared on {date}. Happy to walk you through any line or adjust the scope. Would a short call this week suit you?"],
];
const leadsPanel = () => `<div class="panel" id="leads"><h2 class="panel-title">Getting leads</h2>
  <p class="small muted">Where to look for qualified enquiries, and the loop that turns a list into booked calls. Nothing here guarantees results; keep what brings signed work and drop the rest, using the source table above.</p>
  <div class="mini-list">${LEAD_CHANNELS.map(([t, d], i) => `<div class="mini"><span class="pill">${i + 1}</span><span><b>${esc(t)}</b> <span class="small muted block">${esc(d)}</span></span></div>`).join("")}</div>
  <h3 class="subhead">Work the list</h3>
  <div class="mini-list"><div class="mini"><span><b>1. Import</b> <span class="small muted block">CRM, Import list: paste or upload a sheet with a Company column. Rows already in the CRM are blocked, and each row shows whether it looks like a fit.</span></span></div>
  <div class="mini"><span><b>2. Plan calls</b> <span class="small muted block">CRM, Plan calls: books an intro call on every untouched new lead, a few a day per owner, working days only.</span></span></div>
  <div class="mini"><span><b>3. Chase</b> <span class="small muted block">CRM, Needs follow-up: overdue, never reached and no-next-step leads, in that order. Log every call so the overview shows how far leads get.</span></span></div></div>
  <p><a class="btn small" href="#/crm">Open the CRM</a></p>
  <h3 class="subhead">Message starters</h3>
  ${TEMPLATES.map(([t, body], i) => `<div class="mini"><span><b>${esc(t)}</b> <span class="small muted block">${esc(body)}</span></span><button type="button" class="btn small" data-copy="${i}">Copy</button></div>`).join("")}
</div>`;

const insightsPanel = () => {
  const b = bod();
  const t = thisWeek();
  const sv = b.services || {};
  const feeTotal = SERVICES.reduce((n, [k]) => n + (Number(sv[k]) || 0), 0);
  const value = Number(sv.value) || 0;
  const done = SEVEN_DAYS.filter((_, i) => b.days[i]).length;
  return `<div class="panel" id="insights"><h2 class="panel-title">Masterclass insights and routines</h2>
    <p class="small muted">From the Business of Design masterclass (13 Dec 2026), in our own words. Also keep a link to the slides here; the deck is the publisher's, so it is not copied into the admin.</p>
    <label class="field"><span class="lbl">Link to the masterclass slides <em>(Drive link)</em></span><input type="url" data-k="bod.masterclassUrl" value="${esc(b.masterclassUrl || "")}" placeholder="https://"></label>
    ${b.masterclassUrl ? `<p class="small"><a href="${esc(b.masterclassUrl)}" target="_blank" rel="noopener noreferrer">Open the slides</a></p>` : ""}

    <h3 class="subhead">Insight 1 · Knowing is not the problem, doing is</h3>
    <p class="small muted">Most designers do two things in the first week, then a site goes crazy and the list sits in the phone. That is not laziness, it is life. The fix is a small routine every single week for 90 days, not more knowledge.</p>

    <h3 class="subhead">Insight 2 · Three promises: find, close, keep</h3>
    <div class="mini-list">${PROMISES.map(([t1, area, text]) => `<div class="mini"><span><b>${esc(t1)}</b> <span class="small muted">${esc(area)}</span><span class="small muted block">${esc(text)}</span></span></div>`).join("")}</div>

    <h3 class="subhead">Insight 3 · Selling "interior design" is a naming problem, not a fee problem</h3>
    <p class="small muted">On a ₹50 lakh house a design-only fee can be 1 to 1.5 lakh, while you manage the client's ₹50 lakh: drawings, a second trip to the tile shop, the sofa and lights, site visits twice or thrice a week for 6 months, the 10 PM call. Sell four separate services, each with its own fee, and for execution decide whether you manage it or do it with your own team.</p>
    <div class="form-grid"><label class="field half"><span class="lbl">Project value (₹)</span><input type="number" min="0" step="any" data-k="bod.services.value" value="${esc(sv.value || "")}"></label></div>
    <div class="table-wrap"><table class="table compact"><thead><tr><th>Service</th><th>What it is</th><th class="num">Your fee (₹, excl. GST)</th></tr></thead><tbody>
      ${SERVICES.map(([k, label, hint]) => `<tr><td><b>${esc(label)}</b></td><td class="small muted">${esc(hint)}</td><td class="num"><input type="number" min="0" step="any" data-k="bod.services.${k}" value="${esc(sv[k] || "")}"></td></tr>`).join("")}
      <tr><td><b>Total</b></td><td class="small muted">${value && feeTotal ? `${((feeTotal / value) * 100).toFixed(1)}% of the project value` : "Add the project value to see the share"}</td><td class="num"><b>${feeTotal ? CHEAP(feeTotal) : "–"}</b></td></tr>
    </tbody></table></div>

    <h3 class="subhead">Insight 4 · Your next 7 days ${pill(`${done} / ${SEVEN_DAYS.length}`, done === SEVEN_DAYS.length ? "ok" : "")}</h3>
    <div class="mini-list">${SEVEN_DAYS.map(([title, hint], i) => `<div class="mini ${b.days[i] ? "is-done" : ""}"><button type="button" class="check ${b.days[i] ? "on" : ""}" data-day="${i}" aria-label="${esc(title)}">${icon("check", 13)}</button><span><b>${i + 1}. ${esc(title)}</b> <span class="small muted block">${esc(hint)}${b.days[i] ? ` Done ${esc(b.days[i])}.` : ""}</span></span></div>`).join("")}</div>

    <h3 class="subhead">Routine · 30 minutes every Monday, 5 numbers</h3>
    <p class="small muted">No matter how busy the week is. Enquiries, proposals presented and projects signed come from the CRM and proposals (last 7 days from ${esc(t.since)}); money collected and profit are typed.</p>
    <div class="kpis"><div class="kpi"><span class="k">Enquiries this week</span><b>${t.enquiries}</b></div><div class="kpi"><span class="k">Proposals presented</span><b>${t.proposals}</b></div><div class="kpi"><span class="k">Projects signed</span><b>${t.signed}</b></div></div>
    ${b.monday.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Week ending</th><th class="num">Enquiries</th><th class="num">Proposals</th><th class="num">Signed</th><th class="num">Money collected (₹)</th><th class="num">Profit (₹)</th><th></th></tr></thead><tbody>${b.monday.map((r, i) => `<tr><td><input type="date" data-k="bod.monday.${i}.date" value="${esc(r.date || "")}"></td><td class="num">${esc(r.enquiries)}</td><td class="num">${esc(r.proposals)}</td><td class="num">${esc(r.signed)}</td><td><input type="number" step="any" data-k="bod.monday.${i}.money" value="${esc(r.money ?? "")}"></td><td><input type="number" step="any" data-k="bod.monday.${i}.profit" value="${esc(r.profit ?? "")}"></td><td><button type="button" class="btn small ghost" data-mon-rm="${i}">Remove</button></td></tr>`).join("")}</tbody></table></div>` : ""}
    <div class="panel-actions"><button type="button" class="btn small" data-mon-add>${icon("plus", 14)} Log this week</button></div>
  </div>`;
};

const g = () => ({ goal: "", fee: "", conversion: "", ...(data.settings.magic || {}) });
const links = (list = []) => list.map(([label, href]) => (href.startsWith("#") && !href.startsWith("#/") ? `<a class="btn small ghost" href="${href}">${esc(label)}</a>` : `<a class="btn small ghost" href="${esc(href)}" ${href.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""}>${icon("file", 14)} ${esc(label)}</a>`)).join(" ");

export const renderResources = (view) => {
  const m = g();
  const own = ownNumbers();
  const useFee = m.fee || (own.avgFee ? Math.round(own.avgFee) : "");
  const useConv = m.conversion || (own.conversion !== null ? Math.round(own.conversion * 100) : "");
  const result = magicNumber({ goal: m.goal, fee: useFee, conversion: (Number(useConv) || 0) / 100 });
  const card = (r, extra = "") => `<div class="panel"><div class="panel-row"><h2 class="panel-title">${esc(r.title)}</h2><span class="grow"></span>${pill(r.by, "")}</div><p class="small muted">${esc(r.text)}</p><div class="panel-actions">${links(r.links)} ${links(r.inApp)}</div>${extra}</div>`;
  const warnings = stuck(own, result);

  const root = mount(view, `
    <div class="page-head"><div><h1>Resources</h1><p>Guides the studio works from, and the magic-number tool that puts the playbook's method on your own numbers.</p></div></div>
    ${card(PLAYBOOK, `<label class="field"><span class="lbl">Link to our copy of the playbook <em>(Drive or file link)</em></span><input type="url" data-playbook value="${esc((data.settings.resources || {}).playbookUrl || "")}" placeholder="https://"></label>${(data.settings.resources || {}).playbookUrl ? `<p class="small"><a href="${esc(data.settings.resources.playbookUrl)}" target="_blank" rel="noopener noreferrer">Open playbook</a></p>` : ""}`)}
    ${card(RATE_SHEET)}
    <div class="panel"><h2 class="panel-title">The roadmap: first enquiry to after handover</h2>
      <p class="small muted">The 12 steps every project follows, each with the page where it is done.</p>
      <div class="mini-list">${ROADMAP.map(([t, d, href, where], i) => `<div class="mini"><span class="pill">${i + 1}</span><span><b>${esc(t)}</b> <span class="small muted block">${esc(d)}</span></span><a class="btn small ghost" href="${esc(href)}">${esc(where)}</a></div>`).join("")}</div>
    </div>
    <div class="panel" id="magic"><h2 class="panel-title">Magic number: enquiries you need a month</h2>
      <p class="small muted">Revenue goal ÷ average fee = projects (rounded up). Projects ÷ conversion = enquiries a year. ÷ 12 = enquiries a month (rounded up). Fees without GST. For turnkey work use your design fee plus margin, not the contract value.</p>
      <div class="form-grid">
        <label class="field half"><span class="lbl">Revenue goal for the year (₹)</span><input type="number" min="0" step="any" data-m="goal" value="${esc(m.goal)}"></label>
        <label class="field half"><span class="lbl">Average fee (₹) <em>${own.avgFee && !m.fee ? `from ${own.feeCount} accepted proposals` : ""}</em></span><input type="number" min="0" step="any" data-m="fee" value="${esc(useFee)}"></label>
        <label class="field half"><span class="lbl">Conversion (%) <em>${own.conversion !== null && !m.conversion ? `from ${own.decided} decided leads` : "guess 10 to 20 if you have never tracked it"}</em></span><input type="number" min="1" max="100" step="any" data-m="conversion" value="${esc(useConv)}"></label>
      </div>
      ${result ? `<div class="kpis"><div class="kpi"><span class="k">Projects a year</span><b>${result.projects}</b></div><div class="kpi"><span class="k">Enquiries a year</span><b>${result.perYear}</b></div><div class="kpi ${own.perMonth < result.perMonth ? "warn" : ""}"><span class="k">Enquiries a month</span><b>${result.perMonth}</b><span class="small muted">you get ${own.perMonth.toFixed(1)} (last ${own.days} days)</span></div></div><p class="small muted">${CHEAP(Number(m.goal))} at ${CHEAP(Number(useFee))} a project. Redo this every 3 months, or when fee, services or goal change.</p>` : '<p class="small muted">Enter a goal, fee and conversion to see the number.</p>'}
      <h3 class="subhead">Which lever is stuck</h3>
      <p class="small muted">Revenue = enquiries × conversion × average fee. Pull the one furthest from healthy (conversion 20 to 30%, fee growing about 10% a year, enquiries at or above the magic number every month, not just good ones).</p>
      ${warnings.length ? `<div class="mini-list">${warnings.map(([t, s]) => `<div class="mini"><span><b>${esc(t)}</b> <span class="small muted block">${esc(s)}</span></span></div>`).join("")}</div>` : '<p class="small muted">No lever flagged yet. Add your goal above, and log enquiries with a source and outcome in the CRM.</p>'}
      <h3 class="subhead">Where enquiries come from, and which sign</h3>
      ${own.sources.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Source</th><th class="num">Enquiries</th><th class="num">Signed</th></tr></thead><tbody>${own.sources.map(([s, x]) => `<tr><td>${esc(s)}</td><td class="num">${x.n}</td><td class="num">${x.won}</td></tr>`).join("")}</tbody></table></div><p class="small muted">Give more of your week to the source that signs, not the one that only enquires.</p>` : '<p class="small muted">No enquiries in the CRM in this period.</p>'}
    </div>${leadsPanel()}${whoPanel()}${insightsPanel()}`);

  root.addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]");
    if (!c) return;
    navigator.clipboard?.writeText(TEMPLATES[Number(c.dataset.copy)][1]).then(() => toast("Copied."), () => toast("Couldn't copy. Select the text instead.", { error: true }));
  });

  root.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.m) {
      saveSettings({ magic: { ...g(), [el.dataset.m]: el.value === "" ? "" : Number(el.value) } });
      app.render({ keepScroll: true });
    }
    if (el.dataset.k) {
      const next = JSON.parse(JSON.stringify(bod()));
      const path = el.dataset.k.replace(/^bod\./, "");
      setPath(next, path, el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value);
      saveSettings({ bod: next });
      app.render({ keepScroll: true });
    }
    if (el.dataset.w) {
      const next = JSON.parse(JSON.stringify(who()));
      let v = el.type === "checkbox" ? el.checked : el.value;
      if (el.type === "number") v = v === "" ? "" : Math.min(10, Math.max(1, Math.round(Number(v))));
      setPath(next, el.dataset.w, v);
      saveSettings({ who: next });
      app.render({ keepScroll: true });
    }
    if (el.dataset.playbook !== undefined) {
      const v = el.value.trim();
      if (v && !/^https:\/\//i.test(v)) return toast("Use a link starting with https://");
      saveSettings({ resources: { ...(data.settings.resources || {}), playbookUrl: v } });
      toast("Saved.");
      app.render({ keepScroll: true });
    }
  });

  root.addEventListener("click", (e) => {
    const day = e.target.closest("[data-day]");
    const monAdd = e.target.closest("[data-mon-add]");
    const monRm = e.target.closest("[data-mon-rm]");
    if (day || monAdd || monRm) {
      const next = JSON.parse(JSON.stringify(bod()));
      if (day) { const i = day.dataset.day; next.days[i] = next.days[i] ? "" : today(); }
      if (monAdd) { const t = thisWeek(); next.monday.push({ date: today(), enquiries: t.enquiries, proposals: t.proposals, signed: t.signed, money: "", profit: "" }); }
      if (monRm) next.monday.splice(Number(monRm.dataset.monRm), 1);
      saveSettings({ bod: next });
      return app.render({ keepScroll: true });
    }
    const add = e.target.closest("[data-word-add]");
    const rm = e.target.closest("[data-word-rm]");
    if (!add && !rm) return;
    const next = JSON.parse(JSON.stringify(who()));
    if (add) next.words.push({ date: today(), who: "", said: "", kind: "", use: "" });
    else next.words.splice(Number(rm.dataset.wordRm), 1);
    saveSettings({ who: next });
    app.render({ keepScroll: true });
  });
};
