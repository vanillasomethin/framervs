// Tests for the studio and onboarding functions (auth, conflict-safe saves,
// photos, client brief links, backup/restore). No network or Netlify needed:
// data is kept in a temporary folder.
//
//   node scripts/test-studio-api.cjs

delete process.env.GITHUB_TOKEN; process.env.ADMIN_PASSWORD = "pw-test"; process.env.STUDIO_LOCAL_DIR = require("fs").mkdtempSync(require("os").tmpdir() + "/studio-");
const cms = require("../netlify/functions/cms.js").handler;
const studio = require("../netlify/functions/studio.js").handler;
const onboard = require("../netlify/functions/onboard.js").handler;
const searchConsole = require("../netlify/functions/search-console.js").handler;
const enquiry = require("../netlify/functions/enquiry.js").handler;
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  -> " + JSON.stringify(extra)}`); };
const call = async (fn, body, token, method = "POST", qs) => { const r = await fn({ httpMethod: method, headers: token ? { authorization: "Bearer " + token } : {}, body: body ? JSON.stringify(body) : undefined, queryStringParameters: qs }); return { status: r.statusCode, body: JSON.parse(r.body) }; };
(async () => {
  let r = await call(studio, { action: "load" }); ok("load without login is rejected", r.status === 401, r);
  // One login must work everywhere: the Search Console functions verify sessions with their own copy of the check
  const interop = await call(cms, { action: "login", password: "pw-test" });
  r = await call(searchConsole, { action: "sites" }, interop.body.token); ok("a studio login is accepted by the Search Console function", r.status !== 401, r);
  r = await call(searchConsole, { action: "sites" }, interop.body.token + "x"); ok("...and a tampered token is still rejected there", r.status === 401, r);
  r = await call(cms, { action: "login", password: "bad" }); ok("wrong password rejected", r.status === 401, r);
  r = await call(cms, { action: "login", password: "pw-test" }); const T = r.body.token; ok("login works with only ADMIN_PASSWORD", r.status === 200 && T, r);
  r = await call(studio, { action: "load" }, T + "x"); ok("tampered token rejected", r.status === 401, r);
  r = await call(studio, { action: "load" }, T); ok("empty load", r.status === 200 && r.body.revs.clients === 0 && r.body.settings === null, r);
  r = await call(cms, { action: "load" }, T); ok("website content gives a clear message without GITHUB_TOKEN", r.status === 503 && r.body.needsGithub, r);

  r = await call(studio, { action: "save", ops: [{ c: "clients", op: "set", item: { id: "cl_alpha1", name: "Mr. Rahim", email: "r@example.com", stage: "enquiry" } }, { c: "tasks", op: "set", item: { id: "tk_one1", title: "Call client", status: "todo" } }] }, T);
  ok("save two collections", r.status === 200 && r.body.revs.clients === 1 && r.body.revs.tasks === 1, r);
  r = await call(studio, { action: "load", since: { clients: 1, tasks: 0 } }, T);
  ok("load honours 'since' (unchanged collection omitted)", !("clients" in r.body.collections) && r.body.collections.tasks.length === 1, r.body);
  r = await call(studio, { action: "save", ops: [{ c: "clients", op: "set", item: { id: "cl_alpha1", name: "Mr. Rahim K", email: "r@example.com", stage: "intro" } }] }, T);
  r = await call(studio, { action: "load" }, T); const c = r.body.collections.clients[0];
  ok("upsert keeps createdAt and updates fields", c.name === "Mr. Rahim K" && c.stage === "intro" && c.createdAt && c.updatedAt, c);

  // concurrency: 12 parallel writes to the same collection must all land
  await Promise.all(Array.from({ length: 12 }, (_, i) => call(studio, { action: "save", ops: [{ c: "tasks", op: "set", item: { id: "tk_par" + String(i).padStart(2, "0"), title: "Parallel " + i, status: "todo" } }] }, T)));
  r = await call(studio, { action: "load" }, T);
  ok("12 simultaneous saves all persisted (no lost updates)", r.body.collections.tasks.length === 13, r.body.collections.tasks.length);

  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "del", id: "tk_one1" }] }, T); r = await call(studio, { action: "load" }, T);
  ok("delete works", !r.body.collections.tasks.some((t) => t.id === "tk_one1"), r.body.collections.tasks.length);

  r = await call(studio, { action: "save", ops: [{ c: "briefs", op: "set", item: { id: "cl_alpha1" } }] }, T); ok("briefs are not writable from the admin API", r.status === 400, r);
  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "set", item: { id: "../etc", title: "x" } }] }, T); ok("bad ids rejected", r.status === 400, r);
  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "set", item: { id: "tk_big01", title: "x".repeat(30000) } }] }, T); ok("oversized item rejected", r.status === 400, r);
  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "set", item: { id: "tk_proto", title: "p", "__proto__": { polluted: 1 }, $x: 1 } }] }, T); r = await call(studio, { action: "load" }, T);
  ok("unsafe keys stripped", !("$x" in r.body.collections.tasks.find((t) => t.id === "tk_proto")) && ({}).polluted === undefined, 0);

  r = await call(studio, { action: "save", ops: [{ c: "settings", op: "set", value: { team: [{ id: "tm_a1b2", name: "Hisham" }] } }] }, T);
  r = await call(studio, { action: "load" }, T); ok("settings round trip", r.body.settings.team[0].name === "Hisham" && r.body.revs.settings === 1, r.body);

  // field-level merge: two devices edit DIFFERENT fields of the same task from the same starting point
  await call(studio, { action: "save", ops: [{ c: "tasks", op: "set", item: { id: "tk_merge1", title: "Shared task", status: "todo", due: "" } }] }, T);
  const patch = (id, fields, item) => call(studio, { action: "save", ops: [{ c: "tasks", op: "patch", id, fields, item }] }, T);
  await patch("tk_merge1", { due: "2026-12-01" }, { id: "tk_merge1", title: "Shared task", status: "todo", due: "2026-12-01" });
  r = await patch("tk_merge1", { status: "done" }, { id: "tk_merge1", title: "Shared task", status: "done", due: "" }); // stale copy: due is still ""
  const m = r.body.merged && r.body.merged.tasks && r.body.merged.tasks[0];
  ok("a stale device's edit keeps the other device's change (field-level merge)", r.status === 200 && m.status === "done" && m.due === "2026-12-01", r.body);
  r = await call(studio, { action: "load" }, T); const merged = r.body.collections.tasks.find((t) => t.id === "tk_merge1");
  ok("both edits are persisted", merged.status === "done" && merged.due === "2026-12-01" && merged.title === "Shared task", merged);
  await patch("tk_merge1", { due: null }, { id: "tk_merge1", title: "Shared task", status: "done" }); r = await call(studio, { action: "load" }, T);
  ok("clearing a field removes it", !("due" in r.body.collections.tasks.find((t) => t.id === "tk_merge1")));
  r = await patch("tk_gone01", { status: "done" }, { id: "tk_gone01", title: "Deleted elsewhere", status: "done" }); r = await call(studio, { action: "load" }, T);
  ok("an edit to a record deleted elsewhere recreates it instead of losing the edit", r.body.collections.tasks.some((t) => t.id === "tk_gone01"));
  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "patch", id: "tk_merge1", fields: ["x"], item: { id: "tk_merge1", title: "t" } }] }, T); ok("patch with non-object fields rejected", r.status === 400, r);
  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "patch", id: "tk_merge1", fields: { a: 1 }, item: { id: "tk_other1", title: "t" } }] }, T); ok("patch whose id doesn't match its item rejected", r.status === 400, r);
  r = await patch("tk_merge1", { notes: "x".repeat(30000) }, { id: "tk_merge1", title: "Shared task" }); ok("merge that would exceed the item size limit is a 400 (not retried forever)", r.status === 400, r);
  r = await call(studio, { action: "save", ops: [{ c: "tasks", op: "patch", id: "tk_merge1", fields: { id: "tk_hijack", createdAt: "1999", status: "todo" }, item: { id: "tk_merge1", title: "Shared task" } }] }, T); r = await call(studio, { action: "load" }, T);
  const kept = r.body.collections.tasks.find((t) => t.id === "tk_merge1");
  ok("patches can't change a record's id or creation date", Boolean(kept) && kept.createdAt !== "1999" && !r.body.collections.tasks.some((t) => t.id === "tk_hijack"), kept);

  // photos
  const jpg = Buffer.from("fakejpegdata").toString("base64");
  r = await call(studio, { action: "photo.put", id: "ph_abc123", type: "image/jpeg", data: jpg }, T); ok("photo upload", r.status === 200, r);
  r = await call(studio, { action: "photo.get", id: "ph_abc123" }, T); ok("photo fetch", r.body.data === jpg, r);
  r = await call(studio, { action: "photo.put", id: "ph_abc124", type: "image/svg+xml", data: jpg }, T); ok("svg photo rejected", r.status === 400, r);
  r = await call(studio, { action: "photo.get", id: "ph_abc123" }); ok("photo needs auth", r.status === 401, r);

  // onboarding link flow
  r = await call(studio, { action: "token.create", clientId: "cl_alpha1" }, T); const tok = r.body.token; ok("token created", /^[a-f0-9]{32}$/.test(tok), r);
  r = await call(onboard, null, null, "GET", { t: "0".repeat(32) }); ok("unknown token -> 404", r.status === 404, r);
  r = await call(onboard, null, null, "GET", { t: "../../x" }); ok("malformed token -> 404", r.status === 404, r);
  r = await call(onboard, null, null, "GET", { t: tok }); ok("valid token returns only client's own prefill", r.status === 200 && r.body.firstName === "Mr." && r.body.prefill.email === "r@example.com" && !JSON.stringify(r.body).includes("tk_par"), r.body);
  r = await call(onboard, { t: tok, data: { name: "Mr. Rahim K", email: "not-an-email" } }, null); ok("invalid email rejected", r.status === 400, r);
  r = await call(onboard, { t: tok, data: { name: "Rahim", email: "r@example.com", budget: "50L-1Cr", scope: ["Architecture", "Hacking"], evil: "x", mustHaves: "<script>alert(1)</script>" } }, null);
  ok("brief submitted", r.status === 200 && r.body.submittedAt, r);
  r = await call(onboard, { t: tok, website: "http://spam", data: { name: "Bot", email: "b@example.com" } }, null); ok("honeypot silently ignored", r.status === 200 && !r.body.submittedAt, r);
  r = await call(studio, { action: "load" }, T); const b = r.body.collections.briefs[0];
  ok("brief stored; unknown fields and invalid scope dropped", b.id === "cl_alpha1" && b.version === 1 && b.data.scope.length === 1 && !b.data.evil && b.data.name === "Rahim", b);
  r = await call(onboard, { t: tok, data: { name: "Rahim", email: "r@example.com", plotSize: "2400" } }, null); r = await call(studio, { action: "load" }, T);
  ok("resubmission updates same brief (version 2)", r.body.collections.briefs.length === 1 && r.body.collections.briefs[0].version === 2, r.body.collections.briefs);
  r = await call(onboard, { t: tok, data: { name: "x".repeat(30000), email: "a@b.co" } }, null); ok("oversized submission rejected", r.status === 413, r);
  r = await call(studio, { action: "brief.del", clientId: "cl_alpha1" }, T); r = await call(studio, { action: "load" }, T);
  ok("brief.del removes a client's submitted brief", r.body.collections.briefs.length === 0, r.body.collections.briefs);
  r = await call(studio, { action: "brief.del", clientId: "cl_alpha1" }); ok("brief.del needs auth", r.status === 401, r);
  r = await call(studio, { action: "token.revoke", clientId: "cl_alpha1" }, T); r = await call(onboard, null, null, "GET", { t: tok }); ok("revoked link stops working", r.status === 404, r);

  // backup / restore
  r = await call(studio, { action: "export" }, T); const dump = r.body; ok("export has data", dump.collections.clients.length === 1 && dump.collections.tasks.length > 5, Object.keys(dump.collections));
  await call(studio, { action: "save", ops: [{ c: "clients", op: "del", id: "cl_alpha1" }] }, T);
  r = await call(studio, { action: "import", data: dump }, T); r = await call(studio, { action: "load" }, T); ok("import restores deleted data", r.body.collections.clients.length === 1, r.body.collections.clients);
  r = await call(studio, { action: "import", data: { version: 1, collections: { tasks: [{ nope: 1 }] } } }, T); ok("bad backup rejected", r.status === 400, r);
  r = await call(studio, { action: "rebuild" }, T); ok("rebuild explains missing hook", r.status === 400 && r.body.setup, r);
  r = await call(studio, null, null, "GET"); ok("status endpoint", r.body.configured === true, r);
  // finance / CRM / HR / operations collections and the invoice counter
  r = await call(studio, { action: "number.next", series: "VS/26-27" }); ok("number.next needs auth", r.status === 401, r);
  r = await call(studio, { action: "number.next", series: "bad series!" }, T); ok("number.next rejects a bad series", r.status === 400, r);
  const nums = await Promise.all(Array.from({ length: 8 }, () => call(studio, { action: "number.next", series: "VS/26-27" }, T)));
  ok("8 simultaneous invoice numbers are unique and gapless", JSON.stringify(nums.map((x) => x.body.n).sort((a, b) => a - b)) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8]), nums.map((x) => x.body));
  r = await call(studio, { action: "number.next", series: "VSQ/26-27" }, T); ok("each series counts on its own", r.body.n === 1, r);
  r = await call(studio, { action: "save", ops: [
    { c: "leads", op: "set", item: { id: "ld_one1", company: "Coastal Builders", stage: "new" } },
    { c: "docs", op: "set", item: { id: "dc_one1", kind: "invoice", number: "VS/26-27/0001", totalPaise: 118000 } },
    { c: "proposals", op: "set", item: { id: "pr_one1", title: "Home interiors proposal", status: "draft", leadId: "ld_one1", levels: [{ name: "Standard", stageIds: ["brief", "concept"], feeRupees: 450000 }], stages: Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, name: `Stage ${i}`, weight: 15, deliverables: "Deliverable line\n".repeat(40) })), terms: "Term line\n".repeat(60) } },
    { c: "agreements", op: "set", item: { id: "ag_one1", title: "Design agreement", status: "draft", template: "design_only_architecture", feeRupees: 720000, deliverables: "Deliverable line\n".repeat(20), milestones: "Advance | 10\nConcept | 90" } },
    { c: "rateMaterials", op: "set", item: { id: "rm_one1", name: "Commercial ply 18 mm, 8x4", soldBy: "Sheet 8x4", usedIn: "SQFT", price: 2720, gstIncl: "incl" } },
    { c: "rateLabour", op: "set", item: { id: "rl_one1", name: "Carpenter", way: "Per day", rate: 1200, helpers: 1, helperRate: 600 } },
    { c: "rateItems", op: "set", item: { id: "ri_one1", name: "Wardrobe", lines: Array.from({ length: 30 }, () => ({ from: "material", name: "Commercial ply 18 mm, 8x4", qty: 5 })) } },
    { c: "rateLibrary", op: "set", item: { id: "rb_one1", name: "Wardrobe", grade: "A3", unit: "SQFT", rate: 1767.53 } },
    { c: "changes", op: "set", item: { id: "cn_one1", number: 1, title: "Counter to quartz", projectId: "p1", costDelta: 42000, status: "draft" } },
    { c: "outbox", op: "set", item: { id: "ob_lead_ld_one1", automation: "leadResponder", key: "lead:ld_one1", status: "pending", text: "Hi, thank you for getting in touch." } },
    { c: "expenses", op: "set", item: { id: "ex_one1", vendor: "Printer", amountPaise: 50000 } },
    { c: "leaves", op: "set", item: { id: "lv_one1", userId: "tm_a", type: "casual", start: "2027-02-01", end: "2027-02-01", days: 1, status: "pending" } },
    { c: "holidays", op: "set", item: { id: "hd_one1", date: "2027-01-26", name: "Republic Day", kind: "mandatory", year: 2027 } },
    { c: "incidents", op: "set", item: { id: "in_one1", symptom: "Shuttering rejected", severity: "P1", status: "open", loggedAt: new Date().toISOString() } },
  ] }, T);
  ok("new collections accept saves", r.status === 200, r);
  r = await call(studio, { action: "load" }, T);
  ok("new collections load back", ["leads", "docs", "proposals", "agreements", "rateMaterials", "rateLabour", "rateItems", "rateLibrary", "changes", "outbox", "expenses", "leaves", "holidays", "incidents"].every((c) => r.body.collections[c].length === 1), Object.fromEntries(Object.entries(r.body.collections).map(([k, v]) => [k, v.length])));
  r = await call(studio, { action: "save", ops: [{ c: "payroll", op: "set", item: { id: "xx_one1" } }] }, T); ok("unknown collections are refused", r.status === 400, r);
  r = await call(studio, { action: "quotes.bookings" }, T); ok("quote bookings list for the admin", r.status === 200 && Array.isArray(r.body.bookings), r);
  r = await call(studio, { action: "quotes.bookings" }); ok("quote bookings need a login", r.status === 401, r);

  // Complete copy for moving hosts: every record, in size-limited batches
  r = await call(studio, { action: "full.keys" }); ok("full.keys needs auth", r.status === 401, r);
  r = await call(studio, { action: "full.keys" }, T); ok("full.keys lists studio and pagespeed records", r.status === 200 && r.body.stores.studio.includes("c/leads") && Array.isArray(r.body.stores.pagespeed), r);
  const fullKeys = r.body.stores.studio;
  r = await call(studio, { action: "full.get", store: "studio", keys: fullKeys }, T); ok("full.get returns the records", r.status === 200 && r.body.read === fullKeys.length && r.body.items["c/leads"].items.length >= 1, r);
  r = await call(studio, { action: "full.get", store: "secrets", keys: ["x"] }, T); ok("full.get refuses unknown stores", r.status === 400, r);
  for (const bad of ["../escape", "/abs", ".hidden", "a/../b"]) { r = await call(studio, { action: "full.put", store: "studio", items: { [bad]: {} } }, T); ok(`full.put refuses key ${bad}`, r.status === 400, r); }
  r = await call(studio, { action: "full.put", store: "studio", items: { "customer:0a1b2c3d4e5f60718293a4b5c6d7e8f9": { email: "a@b.in" } } }, T); ok("full.put accepts shop account keys (customer:<hash>)", r.status === 200, r);
  r = await call(studio, { action: "full.get", store: "studio", keys: ["customer:0a1b2c3d4e5f60718293a4b5c6d7e8f9"] }, T); ok("full.get returns shop account keys", r.body.items?.["customer:0a1b2c3d4e5f60718293a4b5c6d7e8f9"]?.email === "a@b.in", r);
  r = await call(studio, { action: "full.put", store: "studio", items: { "c/holidays": { rev: 9, items: [{ id: "hd_copy1", date: "2027-08-15", name: "Independence Day", kind: "mandatory", year: 2027 }] } } }, T); ok("full.put writes records as given", r.status === 200 && r.body.written === 1, r);
  r = await call(studio, { action: "load" }, T); ok("restored record loads", r.body.collections.holidays.some((h) => h.id === "hd_copy1"), r.body.collections.holidays);

  // Estimator ratings: public form in, admin-only out, never writable through the studio API
  const review = require("../netlify/functions/estimator-review.js").handler;
  r = await call(review, { rating: 6 }); ok("estimator rating outside 1 to 5 is refused", r.status === 400, r);
  r = await call(review, { rating: 5, comment: "Spot on", estimate: { city: "Mangalore", area: 1800, areaUnit: "sqft", totalCost: 4200000 } }); ok("estimator rating is accepted", r.status === 200, r);
  r = await call(review, { rating: 1, website: "spam.example" }); ok("bot ratings are silently dropped", r.status === 200, r);
  r = await call(studio, { action: "load" }, T);
  ok("ratings reach the admin", r.body.collections.reviews.length === 1 && r.body.collections.reviews[0].rating === 5 && r.body.collections.reviews[0].estimate.city === "Mangalore", r.body.collections.reviews);
  r = await call(studio, { action: "save", ops: [{ c: "reviews", op: "set", item: { id: "rv_fake1", rating: 5 } }] }, T); ok("ratings cannot be written through the studio API", r.status === 400, r);
  // public website enquiries -> CRM leads
  const enq = (body, ip = "203.0.113.7") => enquiry({ httpMethod: "POST", headers: { "x-nf-client-connection-ip": ip }, body: JSON.stringify(body) }).then((x) => ({ status: x.statusCode, body: JSON.parse(x.body) }));
  const human = { name: "Priya Rao", phone: "+91 98450 11111", email: "", location: "Kasaragod, Kerala", intent: "Renovating or preserving a home", stage: "I have the land or property", timeline: "3 to 6 months", budget: "₹25 to 50 lakh", message: "Old house, want to add a floor.", channel: "form", startedAt: Date.now() - 20000 };
  const leadsNow = async () => (await call(studio, { action: "load" }, T)).body.collections.leads;
  const before = (await leadsNow()).length;
  r = await enq(human); ok("enquiry is accepted", r.status === 200 && r.body.ok && r.body.ref && !r.body.duplicate, r);
  let leads = await leadsNow(); const web = leads.find((l) => l.source === "Website enquiry");
  ok("enquiry creates a CRM lead with qualification and a reply action due", leads.length === before + 1 && web && web.stage === "new" && web.webEnquiry && web.city === "Kasaragod, Kerala" && web.projectType === "Renovation" && web.projectStage === "Own a plot / property" && web.timeline === "3–6 months" && web.budgetRange === "₹25–50 lakh" && web.nextAction === "Reply within 1 hour" && web.activities[0].by === "Website" && web.createdAt, web);
  r = await enq({ ...human, message: "Also a garden." }); leads = await leadsNow();
  ok("repeat enquiry from the same phone joins the open lead", r.body.duplicate && leads.length === before + 1 && leads.find((l) => l.id === web.id).activities.length === 2, r);
  r = await enq({ ...human, phone: "", email: "", name: "X" }); ok("a form enquiry without a phone or email is refused", r.status === 400, r);
  r = await enq({ ...human, phone: "", email: "", name: "Arun", channel: "whatsapp" }, "192.0.2.10"); leads = await leadsNow();
  const wa = leads.find((l) => l.contactName === "Arun");
  ok("a WhatsApp-route enquiry without a number still becomes a lead to watch for", r.status === 200 && wa && wa.enquiryChannel === "whatsapp" && /Watch WhatsApp/.test(wa.nextAction), wa);
  r = await enq({ ...human, phone: "123" }); ok("too-short phone is refused", r.status === 400, r);
  r = await enq({ ...human, phone: "+91 90000 22222", website: "http://spam" }); leads = await leadsNow(); ok("honeypot submissions are dropped quietly", r.status === 200 && leads.length === before + 2, r);
  r = await enq({ ...human, phone: "+91 90000 33333", startedAt: Date.now() }); leads = await leadsNow(); ok("instant (bot-speed) submissions are dropped quietly", r.status === 200 && leads.length === before + 2, r);
  const burst = []; for (let i = 0; i < 6; i++) burst.push((await enq({ ...human, phone: `+91 91000 0000${i}` }, "198.51.100.9")).status);
  ok("more than 5 enquiries an hour from one IP are rate limited", burst.slice(0, 5).every((s) => s === 200) && burst[5] === 429, burst);
  r = await enq({ ...human, phone: "+91 92000 00000" }, "192.0.2.44"); ok("other visitors are unaffected by one IP's limit", r.status === 200, r);
  r = await enquiry({ httpMethod: "GET", headers: {}, body: "" }); ok("enquiry endpoint only accepts POST", r.statusCode === 405, r.statusCode);
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
