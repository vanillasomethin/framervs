// Photo editor for the admin: framing (focus point and "whole photo") and crop & rotate.
//
// The site shows photos in fixed frames that crop them (CSS object-fit: cover). Framing is
// non-destructive: the focus point is the part kept in view, "whole photo" turns cropping off
// on the project page. Crop & rotate makes a new file from the full-resolution original; the
// old file is left as it was.
//
// editPhoto({ src, focus, fit, name }) resolves to null (cancelled), or to
// { focus, fit } for framing changes, or to { file } for a new cropped/rotated photo.

const PREVIEWS = [
  { label: "Main photo / full-width", ratio: 2.3 },
  { label: "Half-width tile", ratio: 0.66 },
  { label: "Project card", ratio: 1.1 },
];
const ASPECTS = [
  ["free", "Free"],
  ["original", "Original"],
  ["16:9", "16:9"],
  ["3:2", "3:2"],
  ["4:3", "4:3"],
  ["1:1", "Square"],
  ["4:5", "4:5"],
  ["2:3", "2:3"],
  ["9:16", "9:16"],
];
const MIN_SHARP_EDGE = 1600;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const parseFocus = (focus) => {
  const m = /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/.exec(focus || "");
  return m ? { x: clamp(Number(m[1]), 0, 100), y: clamp(Number(m[2]), 0, 100) } : { x: 50, y: 50 };
};
const focusText = ({ x, y }) => `${Math.round(x)}% ${Math.round(y)}%`;

let styled = false;
const addStyles = () => {
  if (styled) return;
  styled = true;
  const style = document.createElement("style");
  style.textContent = `
.pe-backdrop{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.pe{background:var(--panel,#fff);color:var(--ink,#111);border-radius:12px;width:min(1040px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.pe-head{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line,#e5e5e5)}
.pe-head h3{margin:0;font-size:15px;flex:1;color:var(--ink,#111);text-transform:none;letter-spacing:0;font-family:inherit}
.pe-tabs{display:flex;gap:4px}
.pe-tabs button{border:1px solid var(--line,#ddd);background:transparent;color:inherit;border-radius:8px;padding:6px 12px;cursor:pointer;font:inherit;font-size:13px}
.pe-tabs button.on{background:var(--ink,#111);color:var(--panel,#fff);border-color:transparent}
.pe-body{display:grid;grid-template-columns:1fr 280px;gap:16px;padding:16px;overflow:auto;min-height:0}
.pe-stage{position:relative;background:#1a1a1a;border-radius:8px;display:flex;align-items:center;justify-content:center;min-height:320px;user-select:none;touch-action:none;overflow:hidden}
.pe-stage canvas,.pe-stage img{max-width:100%;max-height:min(58vh,600px);display:block}
.pe-imgwrap{position:relative;display:inline-block;line-height:0}
.pe-dot{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.5),inset 0 0 0 2px rgba(0,0,0,.35);pointer-events:none}
.pe-side{display:flex;flex-direction:column;gap:12px;font-size:13px;color:var(--ink,#111)}
.pe-side b{font-weight:600}
.pe-side p{margin:0;color:var(--muted,#666);line-height:1.45}
.pe-previews{display:flex;flex-wrap:wrap;gap:10px}
.pe-preview.wide{flex-basis:100%}
.pe-preview span{display:block;font-size:11px;color:var(--muted,#666);margin-bottom:4px}
.pe-preview div{overflow:hidden;border-radius:6px;background:rgba(127,127,127,.15)}
.pe-preview.wide div{width:100%}.pe-preview:not(.wide) div{height:120px}
.pe-preview img{width:100%;height:100%;display:block}
.pe-check{display:flex;gap:8px;align-items:flex-start;cursor:pointer}
.pe-check input{margin-top:2px}
.pe-row{display:flex;gap:6px;flex-wrap:wrap}
.pe-row button,.pe-aspects button{border:1px solid var(--line,#ddd);background:transparent;color:inherit;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit;font-size:12px}
.pe-aspects{display:flex;flex-wrap:wrap;gap:6px}
.pe-aspects button.on{background:var(--ink,#111);color:var(--panel,#fff);border-color:transparent}
.pe-crop{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.55);cursor:move}
.pe-crop::before,.pe-crop::after{content:"";position:absolute;inset:33.33% 0;border-top:1px solid rgba(255,255,255,.4);border-bottom:1px solid rgba(255,255,255,.4);pointer-events:none}
.pe-crop::after{inset:0 33.33%;border:0;border-left:1px solid rgba(255,255,255,.4);border-right:1px solid rgba(255,255,255,.4)}
.pe-h{position:absolute;width:16px;height:16px;background:#fff;border-radius:3px;box-shadow:0 0 0 1px rgba(0,0,0,.4)}
.pe-h[data-h=nw]{left:-8px;top:-8px;cursor:nwse-resize}.pe-h[data-h=ne]{right:-8px;top:-8px;cursor:nesw-resize}
.pe-h[data-h=sw]{left:-8px;bottom:-8px;cursor:nesw-resize}.pe-h[data-h=se]{right:-8px;bottom:-8px;cursor:nwse-resize}
.pe-size{font-variant-numeric:tabular-nums}
.pe-size.warn{color:#b42318;font-weight:600}
.pe-foot{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid var(--line,#e5e5e5)}
@media (max-width:760px){.pe-body{grid-template-columns:1fr}.pe-stage{min-height:240px}}
`;
  document.head.append(style);
};

const loadBitmap = async (src) => {
  const response = await fetch(src);
  if (!response.ok) throw new Error("Couldn't load this photo to edit it.");
  return createImageBitmap(await response.blob());
};

// The source turned by `turns` quarter turns clockwise, as a canvas at full resolution.
const rotated = (bitmap, turns) => {
  const t = ((turns % 4) + 4) % 4;
  const canvas = document.createElement("canvas");
  canvas.width = t % 2 ? bitmap.height : bitmap.width;
  canvas.height = t % 2 ? bitmap.width : bitmap.height;
  const ctx = canvas.getContext("2d");
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((t * Math.PI) / 2);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  return canvas;
};

export const editPhoto = ({ src, focus, fit, name = "photo.jpg", tab = "frame" }) =>
  new Promise((resolve) => {
    addStyles();
    const state = { tab, focus: parseFocus(focus), whole: fit === "contain", turns: 0, aspect: "free", crop: { x: 0, y: 0, w: 1, h: 1 }, bitmap: null, base: null };
    const backdrop = document.createElement("div");
    backdrop.className = "pe-backdrop";
    backdrop.innerHTML = `<div class="pe" role="dialog" aria-modal="true" aria-label="Adjust photo">
      <div class="pe-head"><h3>Adjust photo</h3><div class="pe-tabs"><button type="button" data-tab="frame">Framing</button><button type="button" data-tab="crop">Crop &amp; rotate</button></div></div>
      <div class="pe-body"><div class="pe-stage" data-stage></div><div class="pe-side" data-side></div></div>
      <div class="pe-foot"><button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn primary" data-save>Save</button></div>
    </div>`;
    document.body.append(backdrop);
    const $ = (sel) => backdrop.querySelector(sel);
    const stage = $("[data-stage]");
    const side = $("[data-side]");

    const close = (result) => {
      document.removeEventListener("keydown", onKey);
      backdrop.remove();
      resolve(result);
    };
    const onKey = (e) => { if (e.key === "Escape") close(null); };
    document.addEventListener("keydown", onKey);
    backdrop.addEventListener("pointerdown", (e) => { if (e.target === backdrop) close(null); });
    $("[data-cancel]").addEventListener("click", () => close(null));

    // ---- Framing ---------------------------------------------------------
    const drawFrame = () => {
      const pos = focusText(state.focus);
      stage.innerHTML = `<div class="pe-imgwrap"><img src="${esc(src)}" alt="" draggable="false"><div class="pe-dot" style="left:${state.focus.x}%;top:${state.focus.y}%"></div></div>`;
      side.innerHTML = `<p>Click the part of the photo that must stay in view. The site crops photos to fit its frames; this point is kept.</p>
        <label class="pe-check"><input type="checkbox" data-whole ${state.whole ? "checked" : ""}><span><b>Show the whole photo</b> on the project page, without cropping (plain margins fill the frame).</span></label>
        <div class="pe-previews">${PREVIEWS.map((p) => `<div class="pe-preview${p.ratio > 2 ? " wide" : ""}"><span>${p.label}</span><div style="aspect-ratio:${p.ratio}"><img src="${esc(src)}" alt="" style="object-fit:${state.whole && p.label !== "Project card" ? "contain" : "cover"};object-position:${pos}"></div></div>`).join("")}</div>
        <div class="pe-row"><button type="button" data-reset>Reset to centre</button></div>`;
      const wrap = stage.querySelector(".pe-imgwrap");
      const set = (e) => {
        const r = wrap.getBoundingClientRect();
        state.focus = { x: clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), y: clamp(((e.clientY - r.top) / r.height) * 100, 0, 100) };
        const dot = wrap.querySelector(".pe-dot");
        dot.style.left = `${state.focus.x}%`;
        dot.style.top = `${state.focus.y}%`;
        side.querySelectorAll(".pe-preview img").forEach((img) => (img.style.objectPosition = focusText(state.focus)));
      };
      wrap.addEventListener("pointerdown", (e) => {
        wrap.setPointerCapture(e.pointerId);
        set(e);
        const move = (ev) => set(ev);
        wrap.addEventListener("pointermove", move);
        wrap.addEventListener("pointerup", () => wrap.removeEventListener("pointermove", move), { once: true });
      });
      side.querySelector("[data-whole]").addEventListener("change", (e) => { state.whole = e.target.checked; drawFrame(); });
      side.querySelector("[data-reset]").addEventListener("click", () => { state.focus = { x: 50, y: 50 }; drawFrame(); });
    };

    // ---- Crop & rotate ---------------------------------------------------
    const ratioOf = (aspect) => {
      if (aspect === "free") return null;
      if (aspect === "original") return state.base.width / state.base.height;
      const [a, b] = aspect.split(":").map(Number);
      return a / b;
    };
    // The largest centred crop of the given ratio (in pixels of the base image), as 0..1 fractions.
    const fitCrop = (ratio) => {
      if (!ratio) return { x: 0, y: 0, w: 1, h: 1 };
      const W = state.base.width, H = state.base.height;
      let w = W, h = W / ratio;
      if (h > H) { h = H; w = H * ratio; }
      return { x: (W - w) / 2 / W, y: (H - h) / 2 / H, w: w / W, h: h / H };
    };
    const cropPixels = () => ({ w: Math.round(state.crop.w * state.base.width), h: Math.round(state.crop.h * state.base.height) });

    const drawCrop = async () => {
      if (!state.bitmap) {
        stage.innerHTML = `<p style="color:#fff">Loading the full-size photo…</p>`;
        try {
          state.bitmap = await loadBitmap(src);
        } catch (error) {
          stage.innerHTML = `<p style="color:#fff">${esc(error.message)}</p>`;
          return;
        }
      }
      if (!state.base) state.base = rotated(state.bitmap, state.turns);
      stage.innerHTML = `<div class="pe-imgwrap" data-wrap></div>`;
      const wrap = stage.querySelector("[data-wrap]");
      const view = state.base;
      view.style.maxWidth = "100%";
      wrap.append(view);
      const box = document.createElement("div");
      box.className = "pe-crop";
      box.innerHTML = ["nw", "ne", "sw", "se"].map((h) => `<div class="pe-h" data-h="${h}"></div>`).join("");
      wrap.append(box);
      const place = () => {
        Object.assign(box.style, { left: `${state.crop.x * 100}%`, top: `${state.crop.y * 100}%`, width: `${state.crop.w * 100}%`, height: `${state.crop.h * 100}%` });
        const { w, h } = cropPixels();
        const size = side.querySelector("[data-size]");
        if (size) {
          size.textContent = `${w} × ${h} px`;
          size.classList.toggle("warn", Math.max(w, h) < MIN_SHARP_EDGE);
        }
      };
      side.innerHTML = `<p>Drag the box to choose what to keep; drag a corner to resize. Saving makes a new photo; the original file isn't changed.</p>
        <div><b>Shape</b><div class="pe-aspects" style="margin-top:6px">${ASPECTS.map(([v, l]) => `<button type="button" data-aspect="${v}" class="${state.aspect === v ? "on" : ""}">${l}</button>`).join("")}</div></div>
        <div><b>Rotate</b><div class="pe-row" style="margin-top:6px"><button type="button" data-turn="-1">⟲ Left</button><button type="button" data-turn="1">⟳ Right</button></div></div>
        <div>Result: <span class="pe-size" data-size></span></div>
        <p data-sizehint>Under ${MIN_SHARP_EDGE}px on the longest side looks soft on the site.</p>`;
      place();

      side.querySelectorAll("[data-aspect]").forEach((b) => b.addEventListener("click", () => { state.aspect = b.dataset.aspect; state.crop = fitCrop(ratioOf(state.aspect)); drawCrop(); }));
      side.querySelectorAll("[data-turn]").forEach((b) => b.addEventListener("click", () => {
        state.turns += Number(b.dataset.turn);
        state.base = rotated(state.bitmap, state.turns);
        state.crop = fitCrop(ratioOf(state.aspect));
        drawCrop();
      }));

      // Dragging: move the box, or resize from a corner (keeping the shape when one is chosen).
      box.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        box.setPointerCapture(e.pointerId);
        const handle = e.target.dataset?.h || "";
        const r = view.getBoundingClientRect();
        const start = { ...state.crop, px: e.clientX, py: e.clientY };
        const ratio = ratioOf(state.aspect);
        const ratioN = ratio ? ratio * (state.base.height / state.base.width) : null; // w/h in 0..1 units
        const MIN = 0.05;
        const move = (ev) => {
          const dx = (ev.clientX - start.px) / r.width;
          const dy = (ev.clientY - start.py) / r.height;
          if (!handle) {
            state.crop.x = clamp(start.x + dx, 0, 1 - start.w);
            state.crop.y = clamp(start.y + dy, 0, 1 - start.h);
          } else {
            // The opposite corner stays fixed.
            const right = handle.includes("w") ? start.x + start.w : start.x;
            const bottom = handle.includes("n") ? start.y + start.h : start.y;
            let w = handle.includes("w") ? start.w - dx : start.w + dx;
            let h = handle.includes("n") ? start.h - dy : start.h + dy;
            const maxW = handle.includes("w") ? right : 1 - right;
            const maxH = handle.includes("n") ? bottom : 1 - bottom;
            w = clamp(w, MIN, maxW);
            h = clamp(h, MIN, maxH);
            if (ratioN) {
              // Follow the larger drag, then shrink to fit inside the image.
              if (w / ratioN > h) h = w / ratioN; else w = h * ratioN;
              if (h > maxH) { h = maxH; w = h * ratioN; }
              if (w > maxW) { w = maxW; h = w / ratioN; }
            }
            state.crop = { x: handle.includes("w") ? right - w : right, y: handle.includes("n") ? bottom - h : bottom, w, h };
          }
          place();
        };
        box.addEventListener("pointermove", move);
        box.addEventListener("pointerup", () => box.removeEventListener("pointermove", move), { once: true });
      });
    };

    const show = () => {
      backdrop.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === state.tab));
      $("[data-save]").textContent = state.tab === "crop" ? "Save as new photo" : "Save";
      if (state.tab === "crop") drawCrop();
      else drawFrame();
    };
    backdrop.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { state.tab = b.dataset.tab; show(); }));

    $("[data-save]").addEventListener("click", async () => {
      if (state.tab === "frame") {
        const centred = Math.round(state.focus.x) === 50 && Math.round(state.focus.y) === 50;
        return close({ focus: centred ? "" : focusText(state.focus), fit: state.whole ? "contain" : "" });
      }
      if (!state.base) return;
      const unchanged = state.turns % 4 === 0 && state.crop.x === 0 && state.crop.y === 0 && state.crop.w === 1 && state.crop.h === 1;
      if (unchanged) return close(null);
      const { w, h } = cropPixels();
      const out = document.createElement("canvas");
      out.width = w;
      out.height = h;
      const ctx = out.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(state.base, Math.round(state.crop.x * state.base.width), Math.round(state.crop.y * state.base.height), w, h, 0, 0, w, h);
      const blob = await new Promise((done) => out.toBlob(done, "image/jpeg", 0.95));
      if (!blob) return;
      const base = name.replace(/\.[^.]+$/, "") || "photo";
      close({ file: new File([blob], `${base}-edit.jpg`, { type: "image/jpeg" }) });
    });

    show();
  });
