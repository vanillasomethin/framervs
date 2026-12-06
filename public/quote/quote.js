// Client quote pages: /quote/<slug>/ loads /quote/calc.js and this script with
// data-quote="<slug>". The quote's settings (brief, scope items, rates, fee rule, booking
// offer) are in /quote/<slug>/quote.json; the arithmetic is in calc.js, shared with the
// booking function so the amount paid is the amount shown.
//
// The client picks a package (Q.packages) or their own mix of scope items, the area and construction standard and sees the fee, payment
// stages and timeline update. The selection is kept in the address (#a=..&r=..&x=..&v=..),
// so a link reopens the same quote. While the early-booking offer is open they can book
// by paying the advance through Razorpay (netlify/functions/quote.js).

(async () => {
  const slug = document.currentScript.dataset.quote;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const lakh = (n) => (n >= 1e5 ? `₹${(n / 1e5).toLocaleString("en-IN", { maximumFractionDigits: 2 })} lakh` : inr(n));
  const pct = (f) => `${Math.round(f * 100)}%`;
  const fmtDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  const { calc, normalise, bookingOpen, tierFor, packageRate } = window.quoteCalc;

  const Q = await (await fetch(`/quote/${slug}/quote.json`, { cache: "no-cache" })).json();
  const api = (action, data) =>
    fetch("/.netlify/functions/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, slug, ...data }) })
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again."); return j; });

  // ---- state (from the address, else defaults) ----
  const hash = new URLSearchParams(location.hash.slice(1));
  const start = normalise(Q, { a: hash.get("a"), r: hash.get("r"), x: hash.has("x") ? hash.get("x") : Q.items.filter((i) => i.default !== false).map((i) => i.id), v: hash.get("v") });
  const state = { area: start.area, rate: start.rate, items: start.items, visits: start.visits };
  const sel = () => ({ a: state.area, r: state.rate, x: [...state.items], v: state.visits });
  let online = { onlinePayment: false, open: bookingOpen(Q) };
  let booked = null;

  // ---- static parts ----
  const feeNote = (rate) => {
    const t = tierFor(Q, rate);
    if (t && t.factor) return ` · design fees +${pct(t.factor - 1)}`;
    if (Q.fee.tiers && Q.fee.perSqft && !Q.fee.percent) return ` · design fee ${inr((t || Q.fee).perSqft)}/sq.ft`;
    return "";
  };
  $("#rates").innerHTML = Q.rates.map((r) => `<label><input type="radio" name="rate" value="${r.rate}"><b>${esc(r.label)}</b><small>${inr(r.rate)}/sq.ft · ${esc(r.note)}${feeNote(r.rate)}</small></label>`).join("")
    + `<label><input type="radio" name="rate" value="custom"><b>My own figure</b><small>From the estimator or a contractor</small></label>`;
  $("#items").innerHTML = Q.items.map((i) => `<label class="item">
      <input type="checkbox" name="item" value="${i.id}"${i.required ? " disabled" : ""}>
      <div><h3>${esc(i.name)}${i.required ? '<span class="tag req">Core</span>' : i.tag ? `<span class="tag">${esc(i.tag)}</span>` : ""}</h3>
        <ul>${i.includes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <div class="meta">${i.covers.length ? `Covers your points ${i.covers.join(", ")}` : "Beyond your brief"}${i.perSqft ? ` · ${inr(i.perSqft)}/sq.ft` : ""} · ${esc(i.weeksText)}</div></div>
      <div class="amt" data-amt="${i.id}"></div></label>`).join("");
  const packages = Q.packages || [];
  if (packages.length) {
    $("#packages").innerHTML = packages.map((p) => `<label><input type="radio" name="pkg" value="${esc(p.id)}"><b>${esc(p.name)}</b><span class="r" data-pkg-rate="${esc(p.id)}"></span><small>${esc(p.note)}</small></label>`).join("");
    $("#packages").addEventListener("change", (e) => {
      const p = packages.find((x) => x.id === e.target.value);
      if (!p) return;
      state.items = normalise(Q, { x: p.items }).items;
      document.querySelectorAll("input[name=item]").forEach((el) => { el.checked = state.items.has(el.value); });
      render();
    });
  } else if ($("#packages")) $("#packages").closest(".panel").hidden = true;
  document.querySelectorAll("[data-pct]").forEach((el) => { el.textContent = pct(el.dataset.pct === "discount" ? Q.booking.discount : Q.fee.advance); });
  if (Q.booking) $("#offer-until").textContent = fmtDay(Q.booking.until);

  // ---- inputs ----
  const areaRange = $("#area-range"), areaNum = $("#area-num"), customRate = $("#rate-custom"), visitsRange = $("#visits");
  areaRange.min = areaNum.min = Q.area.min; areaRange.max = areaNum.max = Q.area.max; areaRange.step = 50;
  visitsRange.max = Q.visits.max;
  const presetRate = Q.rates.some((r) => r.rate === state.rate);
  document.querySelectorAll("input[name=rate]").forEach((el) => { el.checked = presetRate ? Number(el.value) === state.rate : el.value === "custom"; });
  customRate.value = presetRate ? "" : state.rate;
  $("#custom-row").hidden = presetRate;
  document.querySelectorAll("input[name=item]").forEach((el) => { el.checked = state.items.has(el.value); });

  const onRate = () => {
    const picked = document.querySelector("input[name=rate]:checked").value;
    $("#custom-row").hidden = picked !== "custom";
    state.rate = picked === "custom" ? normalise(Q, { r: customRate.value || 2000 }).rate : Number(picked);
    render();
  };
  areaRange.addEventListener("input", () => { state.area = Number(areaRange.value); render(); });
  areaNum.addEventListener("change", () => { state.area = normalise(Q, { a: areaNum.value }).area; render(); });
  $("#rates").addEventListener("change", onRate);
  customRate.addEventListener("input", onRate);
  $("#items").addEventListener("change", (e) => { if (e.target.name === "item") { e.target.checked ? state.items.add(e.target.value) : state.items.delete(e.target.value); render(); } });
  visitsRange.addEventListener("input", () => { state.visits = Number(visitsRange.value); render(); });

  // ---- output ----
  const summaryText = (c) => [
    `Hello Vanilla & Somethin', I'd like to go ahead with this scope (quote ${Q.ref}):`,
    `Built-up area: ${state.area.toLocaleString("en-IN")} sq.ft, construction at about ${inr(state.rate)}/sq.ft`,
    ...(c.package ? [`Package: ${c.package.name}`] : []),
    ...c.lines.map((l) => `- ${l.item.name}: ${inr(l.amount)}`),
    c.visitsIncluded ? "- Site visits: included in project management" : state.visits ? `- Construction-stage site visits: ${state.visits} x ${inr(Q.visits.rate)} = ${inr(c.visits)}` : "- No construction-stage site visits",
    `Total ${inr(c.subtotal)} + GST ${inr(c.gst)} = ${inr(c.total)}`,
    `My selection: ${location.href}`,
  ].join("\n");

  const render = () => {
    const c = calc(Q, sel());
    areaRange.value = state.area; areaNum.value = state.area;
    visitsRange.disabled = c.visitsIncluded;
    $("#visits-out").textContent = c.visitsIncluded ? "Included in project management" : state.visits ? `${state.visits} visit${state.visits === 1 ? "" : "s"} · ${inr(c.visits)}` : "None";
    $("#cost-out").textContent = `Estimated construction cost: ${lakh(c.cost)} (${state.area.toLocaleString("en-IN")} sq.ft × ${inr(state.rate)})`;
    Q.items.forEach((i) => { $(`[data-amt="${i.id}"]`).innerHTML = `${inr(c.share(i))}<small>${state.items.has(i.id) ? "included" : "not selected"}</small>`; });
    $("#summary-rows").innerHTML = [
      ...c.lines.map((l) => `<div class="sum-row"><span>${esc(l.item.short)}</span><span>${inr(l.amount)}</span></div>`),
      c.visitsIncluded ? `<div class="sum-row"><span>Site visits</span><span>Included</span></div>` : state.visits ? `<div class="sum-row"><span>Site visits (${state.visits})</span><span>${inr(c.visits)}</span></div>` : "",
      `<div class="sum-row"><span>Subtotal</span><span>${inr(c.subtotal)}</span></div>`,
      `<div class="sum-row"><span>GST ${pct(Q.fee.gst)}</span><span>${inr(c.gst)}</span></div>`,
      `<div class="sum-row total"><span>Total</span><span>${inr(c.total)}</span></div>`,
    ].join("");
    document.querySelectorAll("input[name=pkg]").forEach((el) => { el.checked = Boolean(c.package) && el.value === c.package.id; });
    packages.forEach((p) => { $(`[data-pkg-rate="${p.id}"]`).textContent = `${inr(packageRate(Q, p, state.rate))}/sq.ft · ${inr(calc(Q, { ...sel(), x: p.items }).design)}`; });
    if (packages.length) $("#pkg-out").textContent = c.package ? `Selected: ${c.package.name}.` : "Your own mix of the parts below.";
    const fixed = Q.items.filter((i) => i.perSqft);
    const tiers = (Q.fee.tiers || []).map((t) => `${inr(t.perSqft)}/sq.ft for ${esc(t.label)} (from ${inr(t.from)}/sq.ft)`).join(", ");
    if (!Q.fee.perSqft && !Q.fee.percent) {
      const up = (Q.fee.tiers || []).filter((t) => t.factor).map((t) => ` ${esc(t.label)} (from ${inr(t.from)}/sq.ft): all rates +${pct(t.factor - 1)}${c.tier === t ? ", applied here" : ""}.`).join("");
      $("#basis").innerHTML = `Fee basis: each part is priced per sq.ft of built-up area. Your selection${c.package ? ` (${esc(c.package.name)})` : ""} is ${inr(c.ratePerSqft)}/sq.ft × ${state.area.toLocaleString("en-IN")} sq.ft = <b>${inr(c.design)}</b>.${up}`;
    } else {
    const rule = Q.fee.percent
      ? `the higher of ${pct(Q.fee.percent)} of construction cost (${inr(c.byPercent)}) and ${inr(c.feeRate)}/sq.ft (${inr(c.bySqft)})`
      : `${inr(Q.fee.perSqft)}/sq.ft of built-up area${tiers ? `, or ${tiers}` : ""}: ${state.area.toLocaleString("en-IN")} sq.ft × ${inr(c.feeRate)}`;
    $("#basis").innerHTML = `Fee basis: ${rule}, so <b>${inr(c.fullFee)}</b>; each drawing package is a fixed share of it.${fixed.map((i) => ` ${esc(i.short)} is priced on its own at ${inr(i.perSqft)}/sq.ft of built-up area (${inr(c.share(i))}).`).join("")}`;
    }
    $("#weeks").textContent = `About ${c.weeks} weeks for the selected design work, if each submission is approved within 7 days.`;

    // Early-booking offer (discounted figures).
    const d = calc(Q, sel(), { discount: true });
    $("#offer").hidden = !online.open || Boolean(booked);
    $("#wa").classList.toggle("ghost", !$("#offer").hidden);
    $("#o-fee").textContent = inr(d.designNet);
    $("#o-save").textContent = inr(c.total - d.total);
    $("#o-total").textContent = inr(d.total);
    $("#o-adv").textContent = $("#o-adv2").textContent = inr(d.advanceTotal);
    const mbar = $("#mbar-total");
    if (mbar) mbar.textContent = inr(online.open && !booked ? d.total : c.total);

    // Payment stages: an advance on appointment, then each item on delivery; visits as they happen.
    let left = c.design - c.advance;
    const stages = c.lines.map((l, idx) => {
      const amt = idx === c.lines.length - 1 ? left : Math.round(l.amount * (1 - Q.fee.advance));
      left -= amt;
      return [l.item.billing || `On delivery: ${l.item.short}`, amt];
    });
    $("#payments").innerHTML = `<thead><tr><th>Stage</th><th class="n">Amount</th><th class="n">With GST</th></tr></thead><tbody>${[
      [`Advance on appointment (${pct(Q.fee.advance)} of the design fee)`, c.advance], ...stages,
      ...(state.visits && !c.visitsIncluded ? [[`Site visits, billed after each visit (${inr(Q.visits.rate)} each)`, c.visits]] : []),
    ].map(([s, a]) => `<tr><td>${esc(s)}</td><td class="n">${inr(a)}</td><td class="n">${inr(a * (1 + Q.fee.gst))}</td></tr>`).join("")}</tbody>`;
    $("#pay-note").textContent = online.open ? `Book online by ${fmtDay(Q.booking.until)} and ${pct(Q.booking.discount)} comes off the design fee, so every stage above is ${pct(Q.booking.discount)} lower.` : "";

    // Requirement checklist: which of the client's points the selection covers.
    $("#map").innerHTML = Q.brief.map((b, n) => {
      const by = Q.items.filter((i) => i.covers.includes(n + 1));
      const inSel = by.filter((i) => state.items.has(i.id));
      return `<tr><td>${n + 1}</td><td>${esc(b)}</td><td>${inSel.length ? `<span class="ok">✓</span> ${inSel.map((i) => esc(i.short)).join(", ")}` : `<span class="hint">Not selected (${by.map((i) => esc(i.short)).join(", ")})</span>`}</td></tr>`;
    }).join("");

    history.replaceState(null, "", `#a=${state.area}&r=${state.rate}&x=${[...state.items].join(",")}&v=${state.visits}`);
    const text = summaryText(c);
    $("#wa").href = `https://wa.me/${Q.contact.whatsapp}?text=${encodeURIComponent(text)}`;
    $("#mail").href = `mailto:${Q.contact.email}?subject=${encodeURIComponent(`Quote ${Q.ref}: my selection`)}&body=${encodeURIComponent(text)}`;
  };

  // ---- booking ----
  const dlg = $("#book-dlg"), form = $("#book-form"), err = $("#book-err"), payBtn = $("#book-pay");
  $("#book-open").addEventListener("click", () => {
    const d = calc(Q, sel(), { discount: true });
    if (!online.onlinePayment) {
      // Offer still applies; book by message while online payment isn't set up.
      const text = `Hello Vanilla & Somethin', I'd like to book with the early-booking discount (quote ${Q.ref}). Total after discount ${inr(d.total)}, booking advance ${inr(d.advanceTotal)}.\nMy selection: ${location.href}`;
      window.open(`https://wa.me/${Q.contact.whatsapp}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      return;
    }
    $("#book-sum").textContent = `You pay ${inr(d.advanceTotal)} now (${pct(Q.fee.advance)} advance plus GST). Your total after the ${pct(Q.booking.discount)} early-booking discount is ${inr(d.total)}.`;
    err.textContent = "";
    dlg.showModal();
  });
  $("#book-cancel").addEventListener("click", () => dlg.close());
  const loadCheckout = () => window.Razorpay ? Promise.resolve() : new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = ok; s.onerror = () => fail(new Error("Could not load the payment window. Please check your connection."));
    document.head.appendChild(s);
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    err.textContent = ""; payBtn.disabled = true; payBtn.textContent = "Opening payment…";
    try {
      const res = await api("book", { selection: sel(), name: v.name, phone: v.phone, email: v.email });
      await loadCheckout();
      dlg.close();
      const paid = await new Promise((ok, fail) => {
        const rz = new window.Razorpay({
          key: res.razorpay.key, amount: res.razorpay.amount, currency: "INR", order_id: res.razorpay.orderId,
          name: "Vanilla & Somethin'", description: `Booking advance · ${Q.ref}`,
          prefill: { name: v.name, contact: v.phone, email: v.email }, notes: { booking: res.booking }, theme: { color: "#380100" },
          handler: (p) => api("verify", p).then(ok, fail),
          modal: { ondismiss: () => fail(new Error("cancelled")) },
        });
        rz.on("payment.failed", (r) => fail(new Error((r.error && r.error.description) || "The payment didn't go through.")));
        rz.open();
      });
      booked = paid.booking;
      $("#booked").hidden = false;
      $("#booked").innerHTML = `<p class="offer-h">Booked. Thank you!</p><p class="basis" style="margin:0">Booking <b>${esc(booked.id)}</b> · advance ${inr(booked.advanceTotal)} received (Razorpay ${esc(booked.paymentId)}). We'll call you within one working day to fix the site visit. Your total after the discount is ${inr(booked.total)}.</p>`;
      if (window.gtag) gtag("event", "purchase", { transaction_id: booked.id, value: booked.advanceTotal, currency: "INR" });
      render();
    } catch (x) {
      if (x.message !== "cancelled") { if (!dlg.open) dlg.showModal(); err.textContent = x.message; }
    } finally {
      payBtn.disabled = false; payBtn.textContent = "Pay securely";
    }
  });

  $("#copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(location.href); e.target.textContent = "Link copied"; } catch { prompt("Copy this link:", location.href); }
    setTimeout(() => { e.target.textContent = "Copy link to this selection"; }, 2000);
  });
  $("#print").addEventListener("click", () => print());
  render();
  api("config", {}).then((cfg) => { online = cfg; render(); }).catch(() => {});
})();
