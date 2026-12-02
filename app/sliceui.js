// PrintPrompt web — 103 e 104 · Slicing automatico e anteprima a strati nelle pagine del sito.
import { t, T, esc, num, fmtMinutes } from "./core.js";
import { DENSITY, PRICING } from "./estimate.js";
import { layerViewer } from "./layers.js";

let worker = null, pendingReject = null;
/** Taglia il modello in un worker; una nuova richiesta ferma quella di prima. */
export function runSlice(pos, opts, onProgress = () => {}) {
  if (worker) { worker.terminate(); worker = null; pendingReject?.(new Error("superseded")); }
  return new Promise((resolve, reject) => {
    const w = (worker = new Worker(new URL("./slice-worker.js", import.meta.url), { type: "module" }));
    pendingReject = reject;
    w.onmessage = (e) => {
      if (e.data.progress != null) return onProgress(e.data.progress);
      w.terminate(); if (worker === w) worker = null;
      e.data.ok ? resolve(e.data) : reject(new Error("PP: " + t("Lo slicing non è riuscito: il modello potrebbe avere buchi. Prova a ripararlo.")));
    };
    w.onerror = () => { w.terminate(); if (worker === w) worker = null; reject(new Error("PP: " + t("Lo slicing non è partito in questo browser."))); };
    const copy = new Float32Array(pos);
    w.postMessage({ pos: copy.buffer, opts }, [copy.buffer]);
  });
}

/** Impostazioni dello slicing per una stampante del catalogo e un materiale. */
export function sliceOptions(model, material, { layer = 0.2, infill = 15, walls = 2 } = {}) {
  const resin = model?.technology === "Resina";
  return { tech: resin ? "Resina" : "FDM", layer: resin ? 0.05 : layer, infill: infill / 100, walls, flow: +model?.est_flow_mm3s || 8,
    zSpeed: +model?.est_z_speed_mm_h || 40, density: DENSITY[material] ?? (resin ? 1.1 : 1.24) };
}

/** Prezzo dal risultato dello slicing, con le stesse regole del preventivo (quote in estimate.js). */
export function quoteFromSlice(stats, { hourlyRate, gramRate, quantity = 1, shipping = false, shipFn = null }) {
  const q = Math.max(1, quantity), setup = 3;
  const grams = stats.grams * q, minutes = Math.max(0, stats.minutes - setup) * q + setup;
  const materialCost = grams * gramRate, machineCost = (minutes / 60) * hourlyRate;
  const subtotal = materialCost + machineCost + PRICING.SETUP_FEE, commission = subtotal * PRICING.COMMISSION, ship = shipping ? (shipFn ? shipFn(subtotal + commission) : PRICING.SHIPPING_ITALY) : 0;
  const printDays = Math.max(1, Math.ceil(minutes / 60 / PRICING.PRINT_HOURS_PER_DAY));
  const ready = Math.max(1, PRICING.QUEUE_DAYS + printDays + PRICING.MARGIN_DAYS - 1);
  return { quantity: q, grams, minutes, materialCost, machineCost, setupFee: PRICING.SETUP_FEE, subtotal, commission, shipping: ship,
    total: subtotal + commission + ship, readyInDays: ready, deliveryInDays: ready + (shipping ? PRICING.COURIER_DAYS || 2 : 0), sliced: true };
}

export const LV_LABELS = () => ({ Strato: t("Strato"), "3D": t("3D"), "Dall'alto": t("Dall'alto"), "Rivedi la stampa": t("Rivedi la stampa"), Ferma: t("Ferma"),
  Supporti: t("Supporti"), "Strato {0} di {1} · {2} mm": t("Strato {0} di {1} · {2} mm") });

/** Riepilogo dei numeri dello slicing. */
export function statsHtml(s, opts) {
  const parts = s.resin
    ? [`⏱ ${fmtMinutes(s.minutes)}`, `🧪 ${t("{0} g di resina", num(s.grams, 0))}`, t("{0} strati", s.layers)]
    : [`⏱ ${fmtMinutes(s.minutes)}`, `🧵 ${t("{0} g di filamento ({1} m)", num(s.grams, 0), num(s.lengthM, 1))}`, t("{0} strati", s.layers)];
  return `<p class="slc-nums">${parts.map((x) => `<span>${esc(x)}</span>`).join("")}</p>
    ${!s.resin ? `<p class="small">${s.needsSupport ? T("Servono supporti: circa {0} g, già contati.", num(s.supportGrams, 0)) : T("Nessun supporto necessario.")}</p>` : ""}
    ${opts ? `<p class="small muted">${opts.tech === "Resina" ? T("Calcolato per una stampante a resina, strati da 0,05 mm.") : T("Calcolato con strati da {0} mm, riempimento {1}%, {2} pareti.", num(opts.layer, 2), Math.round(opts.infill * 100), opts.walls)}
      ${T("È una prova automatica: il maker conferma tempi e prezzo con il suo slicer.")}</p>` : ""}`;
}

/**
 * Riquadro "Prova di stampa" che si aggiorna da solo. getInput() → { pos, key, opts } oppure null.
 * onResult(stats|null, key) avvisa la pagina (per il preventivo).
 */
export function sliceCard(el, getInput, onResult = () => {}) {
  let lastKey = null, timer = 0, viewer = null, data = null, opts = null;
  el.innerHTML = "";
  const draw = (html) => {
    el.innerHTML = `<div class="card slc"><div class="row"><h3 class="grow">🧩 ${T("Prova di stampa")}</h3><span class="small muted" id="slc-st"></span></div>${html}</div>`;
  };
  const showViewer = () => {
    const box = el.querySelector("#slc-lv"), btn = el.querySelector("#slc-view");
    if (!box || !data) return;
    if (viewer) { viewer.destroy(); viewer = null; box.hidden = true; btn.textContent = t("Guarda gli strati"); return; }
    box.hidden = false; btn.textContent = t("Chiudi l'anteprima");
    viewer = layerViewer(box, data, LV_LABELS());
  };
  async function run() {
    const inp = getInput();
    if (!inp) { el.innerHTML = ""; lastKey = null; data = null; onResult(null, null); return; }
    if (inp.key === lastKey) return;
    lastKey = inp.key; opts = inp.opts;
    viewer?.destroy(); viewer = null; data = null;
    onResult(null, null);
    draw(`<p class="muted" id="slc-p">${T("Taglio il modello a strati…")}</p><progress id="slc-bar" max="1" value="0"></progress>`);
    try {
      const r = await runSlice(inp.pos, inp.opts, (p) => { const b = el.querySelector("#slc-bar"); if (b) b.value = p; });
      if (inp.key !== lastKey) return;
      data = r;
      draw(`${statsHtml(r.stats, inp.opts)}<button type="button" class="btn ghost small" id="slc-view">${T("Guarda gli strati")}</button><div id="slc-lv" hidden></div>`);
      el.querySelector("#slc-view").onclick = showViewer;
      onResult(r.stats, inp.key);
    } catch (e) {
      if (/superseded/.test(e.message)) return;
      draw(`<p class="small">${esc(String(e.message).replace(/^PP:\s*/, ""))}</p>`);
    }
  }
  return {
    /** Da chiamare quando cambia qualcosa: rifà lo slicing solo se file o impostazioni sono cambiati. */
    refresh() { clearTimeout(timer); timer = setTimeout(run, 500); },
    destroy() { clearTimeout(timer); viewer?.destroy(); if (worker) { worker.terminate(); worker = null; } },
  };
}

/** Anteprima a strati di un file già pronto (richiesta) in un contenitore. */
export async function slicePreview(el, pos, opts) {
  el.innerHTML = `<p class="muted">${T("Taglio il modello a strati…")}</p><progress max="1" value="0"></progress>`;
  const r = await runSlice(pos, opts, (p) => { const b = el.querySelector("progress"); if (b) b.value = p; });
  el.innerHTML = `${statsHtml(r.stats, opts)}<div class="slc-lv"></div>`;
  return layerViewer(el.querySelector(".slc-lv"), r, LV_LABELS());
}
