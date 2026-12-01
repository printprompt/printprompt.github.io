// PrintPrompt web — 103 · Lo slicing gira qui, fuori dalla pagina: lo schermo resta libero.
import { slice } from "./slicing.js";
onmessage = (e) => {
  try {
    const r = slice(new Float32Array(e.data.pos), e.data.opts, (p) => postMessage({ progress: p }));
    const transfer = [];
    for (const L of r.layers) { transfer.push(L.segs.buffer); if (L.sup) transfer.push(L.sup.buffer); }
    postMessage({ ok: true, stats: r.stats, grid: r.grid, layers: r.layers }, transfer);
  } catch (err) {
    postMessage({ ok: false, error: String((err && err.message) || err) });
  }
};
