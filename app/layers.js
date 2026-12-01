// PrintPrompt — 104 · Anteprima a strati (sito e, nella WebView, app): il pezzo che cresce strato per strato,
// con i supporti di un altro colore. Funziona con gli strati dello slicing automatico e con quelli di un G-code.
// Trascina per girare, cursore (o frecce) per scegliere lo strato, "Dall'alto" per vedere il singolo strato.

const SUP = "#e07b2e";   // supporti: arancio, distinto dal colore del pezzo in chiaro e in scuro

/** el: contenitore. data: { layers:[{z, segs, sup?|supSegs?}], grid:{cell,GX,width,depth,height} }. labels: testi già tradotti. */
export function layerViewer(el, data, labels = {}) {
  const L = data.layers || [], g = data.grid || {};
  const tx = (k, ...a) => String(labels[k] || k).replace(/\{(\d)\}/g, (m, i) => a[+i] ?? m);
  el.classList.add("lv");
  el.innerHTML = `<div class="lv-stage"><canvas aria-hidden="true"></canvas></div>
    <div class="lv-bar"><input type="range" min="1" max="${Math.max(1, L.length)}" value="${L.length}" aria-label="${tx("Strato")}">
      <output class="lv-out"></output></div>
    <div class="lv-tools"><button type="button" class="chip dark" data-v="3d">${tx("3D")}</button><button type="button" class="chip" data-v="top">${tx("Dall'alto")}</button>
      <button type="button" class="chip" data-play>▶ ${tx("Rivedi la stampa")}</button>
      ${L.some((x) => x.sup?.length || x.supSegs?.length) ? `<span class="lv-key"><i style="background:${SUP}"></i>${tx("Supporti")}</span>` : ""}</div>`;
  const cv = el.querySelector("canvas"), rng = el.querySelector("input"), out = el.querySelector(".lv-out");
  const ctx = cv.getContext("2d");
  let cur = L.length, view = "3d", yaw = -0.7, raf = 0, timer = 0, drag = null;
  const W = g.width || 1, D = g.depth || 1, H = g.height || 1, cell = g.cell || 1, GX = g.GX || 1;
  const css = (v, f) => getComputedStyle(el).getPropertyValue(v).trim() || f;
  function fit() {
    const r = el.querySelector(".lv-stage").getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(10, Math.round(r.width * dpr)); cv.height = Math.max(10, Math.round(r.height * dpr));
    draw();
  }
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(paint);
  }
  function paint() {
    const w = cv.width, h = cv.height, fg = css("--accent", "#000"), muted = css("--muted", "#777");
    ctx.clearRect(0, 0, w, h);
    const k = Math.max(1, Math.min(L.length, cur));
    const layer = L[k - 1];
    out.textContent = L.length ? tx("Strato {0} di {1} · {2} mm", k, L.length, (layer?.z ?? 0).toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : "";
    if (!L.length) return;
    const cx = W / 2, cy = D / 2, c = Math.cos(yaw), s = Math.sin(yaw);
    let P, scale;
    if (view === "top") {
      scale = Math.min(w / (W * 1.1), h / (D * 1.1));
      P = (x, y) => [w / 2 + (x - cx) * scale, h / 2 - (y - cy) * scale];
    } else {
      const R = Math.hypot(W, D) / 2, el2 = 0.5, ez = 0.85;   // vista da 30° sopra l'orizzonte
      scale = Math.min(w / (2 * R * 1.08), h / ((2 * R * el2 + H * ez) * 1.12));
      const oy = h / 2 + (H * ez * scale) / 2;
      P = (x, y, z) => { const X = (x - cx) * c - (y - cy) * s, Y = (x - cx) * s + (y - cy) * c; return [w / 2 + X * scale, oy + Y * el2 * scale - z * ez * scale]; };
    }
    const lineSet = (segs, z, color, alpha, width, step = 1) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4 * step) { const a = P(segs[i], segs[i + 1], z), b = P(segs[i + 2], segs[i + 3], z); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
    };
    const cells = (list, z, alpha) => {
      if (!list?.length) return;
      ctx.globalAlpha = alpha; ctx.fillStyle = SUP;
      const sz = Math.max(1, cell * scale * (view === "top" ? 0.8 : 0.6));
      for (let i = 0; i < list.length; i++) { const key = list[i], x = ((key % GX) + 0.5) * cell, y = (Math.floor(key / GX) + 0.5) * cell, p = P(x, y, z); ctx.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz); }
    };
    const dpr = cv.width / Math.max(1, cv.clientWidth);
    if (view === "top") {
      if (k > 1) lineSet(L[k - 2].segs, 0, muted, 0.35, dpr);
      cells(layer.sup, 0, 0.55);
      if (layer.supSegs) lineSet(layer.supSegs, 0, SUP, 0.9, dpr);
      lineSet(layer.segs, 0, fg, 1, 1.6 * dpr);
    } else {
      // strati sotto: leggeri e diradati (al massimo ~150 mila segmenti per disegno)
      let total = 0;
      for (let i = 0; i < k - 1; i++) total += L[i].segs.length / 4;
      const every = Math.max(1, Math.ceil(total / 150000));
      for (let i = 0; i < k - 1; i += every) {
        const z = L[i].z;
        lineSet(L[i].segs, z, muted, 0.22, dpr, 1);
        if (L[i].supSegs) lineSet(L[i].supSegs, z, SUP, 0.25, dpr);
        if (i % (every * 6) === 0) cells(L[i].sup, z, 0.09);   // supporti sotto: appena accennati
      }
      cells(layer.sup, layer.z, 0.55);
      if (layer.supSegs) lineSet(layer.supSegs, layer.z, SUP, 0.95, 1.2 * dpr);
      lineSet(layer.segs, layer.z, fg, 1, 1.8 * dpr);
    }
    ctx.globalAlpha = 1;
  }
  const stop = () => { clearInterval(timer); timer = 0; el.querySelector("[data-play]").textContent = "▶ " + tx("Rivedi la stampa"); };
  rng.oninput = () => { stop(); cur = +rng.value; draw(); };
  el.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { view = b.dataset.v; el.querySelectorAll("[data-v]").forEach((x) => x.classList.toggle("dark", x === b)); draw(); }));
  el.querySelector("[data-play]").onclick = () => {
    if (timer) return stop();
    cur = 1; rng.value = 1; el.querySelector("[data-play]").textContent = "■ " + tx("Ferma");
    const step = Math.max(1, Math.round(L.length / 90));
    timer = setInterval(() => { cur = Math.min(L.length, cur + step); rng.value = cur; draw(); if (cur >= L.length) stop(); }, 33);
  };
  cv.onpointerdown = (e) => { drag = { x: e.clientX, yaw }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = (e) => { if (!drag || view === "top") return; yaw = drag.yaw + (e.clientX - drag.x) / 120; draw(); };
  cv.onpointerup = cv.onpointercancel = () => (drag = null);
  const ro = new ResizeObserver(fit);
  ro.observe(el.querySelector(".lv-stage"));
  fit();
  // un solo momento animato: il pezzo che cresce all'apertura (se l'utente non ha chiesto meno movimento)
  if (L.length > 3 && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) el.querySelector("[data-play]").click();
  return { destroy() { stop(); ro.disconnect(); cancelAnimationFrame(raf); el.innerHTML = ""; }, show(n) { cur = n; rng.value = n; draw(); } };
}

export const LAYER_CSS = `
.lv { display: flex; flex-direction: column; gap: 8px; }
.lv-stage { height: 340px; border-radius: 12px; background: var(--chip); overflow: hidden; touch-action: none; }
.lv-stage canvas { width: 100%; height: 100%; display: block; cursor: grab; }
.lv-bar { display: flex; gap: 10px; align-items: center; }
.lv-bar input { flex: 1; min-height: 0; padding: 0; background: none; accent-color: var(--accent); }
.lv-out { font-variant-numeric: tabular-nums; font-size: 13px; min-width: 15ch; text-align: right; }
.lv-tools { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.lv-key { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; margin-left: auto; }
.lv-key i { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }
`;
