// Client quote pages: /quote/<slug>/ sets window.QUOTE (the client's brief, scope items and fee
// rule) and loads this script, which lets the client pick their scope, area and construction
// standard and see the fee, payment stages and timeline update as they go.
//
// Fee rule: the design fee is the higher of
//   percent  x estimated construction cost (area x construction rate), and
//   perSqft  x built-up area.
// Each scope item takes its weight's share of that fee; site visits are priced per visit.
// The selection is kept in the address (#a=..&r=..&x=..&v=..), so a link reopens the same quote.

(() => {
  const Q = window.QUOTE;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const lakh = (n) => (n >= 1e5 ? `₹${(n / 1e5).toLocaleString("en-IN", { maximumFractionDigits: 2 })} lakh` : inr(n));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  // ---- state (from the address, else defaults) ----
  const hash = new URLSearchParams(location.hash.slice(1));
  const state = {
    area: clamp(Number(hash.get("a")) || Q.area.default, Q.area.min, Q.area.max),
    rate: Number(hash.get("r")) || Q.rates.find((r) => r.default).rate,
    items: new Set(hash.has("x") ? hash.get("x").split(",").filter(Boolean) : Q.items.filter((i) => i.default !== false).map((i) => i.id)),
    visits: clamp(hash.has("v") ? Number(hash.get("v")) : Q.visits.default, 0, Q.visits.max),
  };
  Q.items.filter((i) => i.required).forEach((i) => state.items.add(i.id));

  // ---- maths ----
  const calc = () => {
    const cost = state.area * state.rate;
    const byPercent = cost * Q.fee.percent;
    const bySqft = state.area * Q.fee.perSqft;
    const fullFee = Math.max(byPercent, bySqft);
    const chosen = Q.items.filter((i) => state.items.has(i.id));
    const share = (i) => Math.round((fullFee * i.weight) / 1000) * 10;
    const lines = chosen.map((i) => ({ item: i, amount: share(i) }));
    const design = lines.reduce((n, l) => n + l.amount, 0);
    const visits = state.visits * Q.visits.rate;
    const subtotal = design + visits;
    const gst = Math.round(subtotal * Q.fee.gst);
    const has = (id) => state.items.has(id);
    const weeks = Q.timeline(has);
    return { share, cost, byPercent, bySqft, fullFee, basis: byPercent >= bySqft ? "percent" : "sqft", lines, design, visits, subtotal, gst, total: subtotal + gst, weeks };
  };

  // ---- static parts ----
  const rateOptions = Q.rates.map((r) => `<label><input type="radio" name="rate" value="${r.rate}"><b>${esc(r.label)}</b><small>${inr(r.rate)}/sq.ft · ${esc(r.note)}</small></label>`).join("");
  $("#rates").innerHTML = rateOptions + `<label><input type="radio" name="rate" value="custom"><b>My own figure</b><small>From the estimator or a contractor</small></label>`;
  $("#items").innerHTML = Q.items.map((i) => `<label class="item">
      <input type="checkbox" name="item" value="${i.id}"${i.required ? " disabled" : ""}>
      <div><h3>${esc(i.name)}${i.required ? '<span class="tag req">Core</span>' : i.tag ? `<span class="tag">${esc(i.tag)}</span>` : ""}</h3>
        <ul>${i.includes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <div class="meta">Covers your points ${i.covers.join(", ")} · ${esc(i.weeksText)}</div></div>
      <div class="amt" data-amt="${i.id}"></div></label>`).join("");

  // ---- inputs ----
  const areaRange = $("#area-range"), areaNum = $("#area-num"), customRate = $("#rate-custom"), visitsRange = $("#visits");
  areaRange.min = areaNum.min = Q.area.min; areaRange.max = areaNum.max = Q.area.max; areaRange.step = 50;
  visitsRange.max = Q.visits.max;
  const presetRate = Q.rates.some((r) => r.rate === state.rate);
  document.querySelectorAll('input[name=rate]').forEach((el) => { el.checked = presetRate ? Number(el.value) === state.rate : el.value === "custom"; });
  customRate.value = presetRate ? "" : state.rate;
  document.querySelectorAll('input[name=item]').forEach((el) => { el.checked = state.items.has(el.value); });

  const onRate = () => {
    const picked = document.querySelector('input[name=rate]:checked').value;
    $("#custom-row").hidden = picked !== "custom";
    if (picked === "custom") state.rate = clamp(Number(customRate.value) || 2000, 1000, 10000);
    else state.rate = Number(picked);
    render();
  };
  areaRange.addEventListener("input", () => { state.area = Number(areaRange.value); render(); });
  areaNum.addEventListener("change", () => { state.area = clamp(Math.round(Number(areaNum.value) || Q.area.default), Q.area.min, Q.area.max); render(); });
  $("#rates").addEventListener("change", onRate);
  customRate.addEventListener("input", onRate);
  $("#items").addEventListener("change", (e) => { if (e.target.name === "item") { e.target.checked ? state.items.add(e.target.value) : state.items.delete(e.target.value); render(); } });
  visitsRange.addEventListener("input", () => { state.visits = Number(visitsRange.value); render(); });
  $("#custom-row").hidden = presetRate;

  // ---- output ----
  const summaryText = (c) => [
    `Hello Vanilla & Somethin', I'd like to go ahead with this scope (quote ${Q.ref}):`,
    `Built-up area: ${state.area.toLocaleString("en-IN")} sq.ft, construction at about ${inr(state.rate)}/sq.ft`,
    ...c.lines.map((l) => `- ${l.item.name}: ${inr(l.amount)}`),
    state.visits ? `- Construction-stage site visits: ${state.visits} x ${inr(Q.visits.rate)} = ${inr(c.visits)}` : "- No construction-stage site visits",
    `Total ${inr(c.subtotal)} + GST ${inr(c.gst)} = ${inr(c.total)}`,
    `My selection: ${location.href}`,
  ].join("\n");

  const render = () => {
    const c = calc();
    areaRange.value = state.area; areaNum.value = state.area;
    $("#visits-out").textContent = state.visits ? `${state.visits} visit${state.visits === 1 ? "" : "s"} · ${inr(c.visits)}` : "None";
    $("#cost-out").textContent = `Estimated construction cost: ${lakh(c.cost)} (${state.area.toLocaleString("en-IN")} sq.ft × ${inr(state.rate)})`;
    Q.items.forEach((i) => {
      const amt = c.share(i);
      $(`[data-amt="${i.id}"]`).innerHTML = `${inr(amt)}<small>${state.items.has(i.id) ? "included" : "not selected"}</small>`;
    });
    $("#summary-rows").innerHTML = [
      ...c.lines.map((l) => `<div class="sum-row"><span>${esc(l.item.short)}</span><span>${inr(l.amount)}</span></div>`),
      state.visits ? `<div class="sum-row"><span>Site visits (${state.visits})</span><span>${inr(c.visits)}</span></div>` : "",
      `<div class="sum-row"><span>Subtotal</span><span>${inr(c.subtotal)}</span></div>`,
      `<div class="sum-row"><span>GST ${Math.round(Q.fee.gst * 100)}%</span><span>${inr(c.gst)}</span></div>`,
      `<div class="sum-row total"><span>Total</span><span>${inr(c.total)}</span></div>`,
    ].join("");
    $("#basis").innerHTML = `Full design fee: the higher of ${Q.fee.percent * 100}% of construction cost (${inr(c.byPercent)}) and ${inr(Q.fee.perSqft)}/sq.ft (${inr(c.bySqft)}), so <b>${inr(c.fullFee)}</b>. Your selection is ${Math.round((c.design / c.fullFee) * 100)}% of it.`;
    $("#weeks").textContent = `About ${c.weeks} weeks for the selected design work, if each submission is approved within 7 days.`;

    // Payment stages: an advance on appointment, then each item on delivery; visits as they happen.
    const advance = Math.round(c.design * Q.fee.advance);
    let left = c.design - advance;
    const stages = c.lines.map((l, idx) => {
      const amt = idx === c.lines.length - 1 ? left : Math.round(l.amount * (1 - Q.fee.advance));
      left -= amt;
      return [`On delivery: ${l.item.short}`, amt];
    });
    $("#payments").innerHTML = `<thead><tr><th>Stage</th><th class="n">Amount</th><th class="n">With GST</th></tr></thead><tbody>${[
      [`Advance on appointment (${Q.fee.advance * 100}% of the design fee)`, advance], ...stages,
      ...(state.visits ? [[`Site visits, billed after each visit (${inr(Q.visits.rate)} each)`, c.visits]] : []),
    ].map(([s, a]) => `<tr><td>${esc(s)}</td><td class="n">${inr(a)}</td><td class="n">${inr(a * (1 + Q.fee.gst))}</td></tr>`).join("")}</tbody>`;

    // Requirement checklist: which of the client's points the selection covers.
    $("#map").innerHTML = Q.brief.map((b, n) => {
      const by = Q.items.filter((i) => i.covers.includes(n + 1));
      const inSel = by.filter((i) => state.items.has(i.id));
      return `<tr><td>${n + 1}</td><td>${esc(b)}</td><td>${inSel.length ? `<span class="ok">✓</span> ${inSel.map((i) => esc(i.short)).join(", ")}` : `<span class="hint">Not selected (${by.map((i) => esc(i.short)).join(", ")})</span>`}</td></tr>`;
    }).join("");

    const bar = $("#mbar-total");
    if (bar) bar.textContent = inr(c.total);

    // Keep the selection in the address so the link reopens it.
    const h = `a=${state.area}&r=${state.rate}&x=${[...state.items].join(",")}&v=${state.visits}`;
    history.replaceState(null, "", `#${h}`);
    const text = summaryText(c);
    $("#wa").href = `https://wa.me/${Q.contact.whatsapp}?text=${encodeURIComponent(text)}`;
    $("#mail").href = `mailto:${Q.contact.email}?subject=${encodeURIComponent(`Quote ${Q.ref}: my selection`)}&body=${encodeURIComponent(text)}`;
  };

  $("#copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(location.href); e.target.textContent = "Link copied"; } catch { prompt("Copy this link:", location.href); }
    setTimeout(() => { e.target.textContent = "Copy link to this selection"; }, 2000);
  });
  $("#print").addEventListener("click", () => print());
  render();
})();
