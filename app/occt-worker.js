// PrintPrompt web — 108 · Converte STEP e IGES in triangoli con OpenCascade (occt-import-js, LGPL-2.1, cartella occt/).
// Gira in un worker: la pagina resta libera mentre il file viene letto.
/* global occtimportjs */
importScripts("./occt/occt-import-js.js");
let engine = null;
onmessage = async (e) => {
  try {
    engine = engine || occtimportjs({ locateFile: (p) => "./occt/" + p });
    const occt = await engine;
    const r = occt.ReadFile(e.data.format, e.data.buffer, { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.001, angularDeflection: 0.35 });
    if (!r || !r.success) throw new Error("read");
    let n = 0;
    for (const m of r.meshes) n += m.index.array.length;
    const pos = new Float32Array(n * 3);
    let k = 0;
    for (const m of r.meshes) {
      const v = m.attributes.position.array, idx = m.index.array;
      for (let i = 0; i < idx.length; i++) { const j = idx[i] * 3; pos[k++] = v[j]; pos[k++] = v[j + 1]; pos[k++] = v[j + 2]; }
    }
    postMessage({ ok: true, pos: pos.buffer, parts: r.meshes.length }, [pos.buffer]);
  } catch (err) {
    postMessage({ ok: false, error: String(err && err.message || err) });
  }
};
