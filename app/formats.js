// PrintPrompt web — 108 · Formati in più: 3MF (anche con più pezzi), OBJ, STEP/STP e IGES diventano STL nel browser.
// Lo STL serve per misure, anteprima e preventivo; il file originale (colori, piatti, CAD) va al maker in chat.
// 3MF e OBJ si leggono qui; STEP e IGES con OpenCascade in WebAssembly (occt-import-js, LGPL-2.1) in un worker.
import { t } from "./i18n.js";

export const MODEL_ACCEPT = ".stl,.3mf,.obj,.step,.stp,.iges,.igs";
export const isModelName = (n) => /\.(stl|3mf|obj|step|stp|iges|igs)$/i.test(n || "");
export const needsConversion = (n) => /\.(3mf|obj|step|stp|iges|igs)$/i.test(n || "");
/** "pezzo.stp" → "STEP" */
export const formatLabel = (n) => { const e = String(n || "").split(".").pop().toLowerCase(); return { stp: "STEP", igs: "IGES" }[e] || e.toUpperCase(); };
const fail = (msg) => { throw new Error("PP: " + msg); };

/** Converte un file in triangoli (Float32Array: 9 numeri per triangolo, in mm). */
export async function toTriangles(file) {
  const name = file.name || "", ext = name.split(".").pop().toLowerCase();
  const buf = await file.arrayBuffer();
  let out;
  if (ext === "3mf") out = await read3mf(buf);
  else if (ext === "obj") out = { pos: readObj(buf), parts: 1 };
  else if (["step", "stp", "iges", "igs"].includes(ext)) out = await readCad(buf, ext === "iges" || ext === "igs" ? "iges" : "step");
  else fail(t("Formato non supportato: usa STL, 3MF, OBJ o STEP."));
  if (!out.pos.length) fail(t("Nel file non c'è nessun oggetto 3D da stampare."));
  return out;
}

// ---------------------------------------------------------------- ZIP (per il 3MF)
async function unzip(buf, want) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), out = new Map();
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) fail(t("Il file 3MF è rovinato: non riesco ad aprirlo."));
  let p = dv.getUint32(eocd + 16, true);
  const count = dv.getUint16(eocd + 10, true), dec = new TextDecoder();
  for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (!want(name)) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = u8.subarray(start, start + csize);
    if (method === 0) out.set(name, data);
    else if (method === 8) {
      if (typeof DecompressionStream === "undefined") fail(t("Questo browser non sa aprire i file 3MF: aggiornalo o esporta il modello in STL."));
      out.set(name, new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
    } else fail(t("Il file 3MF è compresso in un modo che non conosco: esportalo di nuovo o in STL."));
  }
  return out;
}

// ---------------------------------------------------------------- 3MF
const UNIT_MM = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const matrix = (s) => { const m = String(s || "").trim().split(/\s+/).map(Number); return m.length === 12 && m.every(Number.isFinite) ? m : ID; };
/** Prima a, poi b (vettori riga, come nel 3MF): p·a·b */
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  a[9] * b[0] + a[10] * b[3] + a[11] * b[6] + b[9], a[9] * b[1] + a[10] * b[4] + a[11] * b[7] + b[10], a[9] * b[2] + a[10] * b[5] + a[11] * b[8] + b[11]];
const TAG = /<(\/?)([A-Za-z_][\w.-]*:)?([A-Za-z_][\w.-]*)([^>]*?)(\/?)>/g, ATTR = /([\w.-]+:)?([\w.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
function attrs(s) { const a = {}; let m; ATTR.lastIndex = 0; while ((m = ATTR.exec(s))) a[m[2]] = m[4] ?? m[5]; return a; }
/** Legge un file .model: unità, oggetti (maglie o componenti) e pezzi da stampare. */
function parseModel(text) {
  const objects = new Map(), items = [];
  let unit = 1, cur = null, verts = null, tris = null, m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(text))) {
    const close = m[1] === "/", tag = m[3], self = m[5] === "/";
    if (close) {
      if (tag === "object" && cur) { if (verts) { cur.verts = new Float64Array(verts); cur.tris = new Uint32Array(tris); } objects.set(cur.id, cur); cur = null; verts = tris = null; }
      continue;
    }
    if (tag === "vertex" && verts) { const a = attrs(m[4]); verts.push(+a.x, +a.y, +a.z); }
    else if (tag === "triangle" && tris) { const a = attrs(m[4]); tris.push(+a.v1, +a.v2, +a.v3); }
    else if (tag === "model") unit = UNIT_MM[attrs(m[4]).unit] || 1;
    else if (tag === "object") { const a = attrs(m[4]); cur = { id: a.id, type: a.type || "model", comps: [] }; if (self) { objects.set(cur.id, cur); cur = null; } }
    else if (tag === "mesh" && cur) { verts = []; tris = []; }
    else if (tag === "component" && cur) { const a = attrs(m[4]); cur.comps.push({ id: a.objectid, path: a.path, m: matrix(a.transform) }); }
    else if (tag === "item") { const a = attrs(m[4]); items.push({ id: a.objectid, path: a.path, m: matrix(a.transform) }); }
  }
  return { unit, objects, items };
}
async function read3mf(buf) {
  const files = await unzip(buf, (n) => /\.model$/i.test(n) || /_rels\/\.rels$/i.test(n));
  const dec = new TextDecoder(), norm = (p) => String(p || "").replace(/^\/+/, "");
  let root = "3D/3dmodel.model";
  const rels = files.get("_rels/.rels");
  if (rels) { const r = /Target="([^"]+\.model)"/i.exec(dec.decode(rels)); if (r) root = norm(r[1]); }
  const key = (p) => [...files.keys()].find((k) => k.toLowerCase() === norm(p).toLowerCase());
  const cache = new Map();
  const model = (p) => { const k = key(p); if (!k) return null; if (!cache.has(k)) cache.set(k, parseModel(dec.decode(files.get(k)))); return cache.get(k); };
  const main = model(root) || model([...files.keys()].find((k) => /\.model$/i.test(k)) || "");
  if (!main) fail(t("Il file 3MF non contiene un modello 3D."));
  const out = [];
  let parts = 0, guard = 0;
  const emit = (path, id, m, depth) => {
    const md = model(path) || main, o = md.objects.get(id);
    if (!o || o.type === "support" || depth > 16 || ++guard > 100000) return;
    if (o.verts) {
      const v = o.verts, tr = o.tris;
      for (let i = 0; i < tr.length; i++) {
        const j = tr[i] * 3, x = v[j], y = v[j + 1], z = v[j + 2];
        out.push(x * m[0] + y * m[3] + z * m[6] + m[9], x * m[1] + y * m[4] + z * m[7] + m[10], x * m[2] + y * m[5] + z * m[8] + m[11]);
      }
      if (out.length > 9 * 6e6) fail(t("Il modello ha troppi triangoli per il browser: esportalo con meno dettagli."));
    }
    for (const c of o.comps) emit(c.path || path, c.id, mul(c.m, m), depth + 1);
  };
  const rootPath = key(root) || root;
  if (main.items.length) for (const it of main.items) { const n0 = out.length; emit(it.path || rootPath, it.id, it.m, 0); if (out.length > n0) parts++; }
  else for (const [id, o] of main.objects) if (o.verts && o.type !== "support") { emit(rootPath, id, ID, 0); parts++; }
  const pos = new Float32Array(out);
  if (main.unit !== 1) for (let i = 0; i < pos.length; i++) pos[i] *= main.unit;   // tutto in millimetri
  return { pos, parts };
}

// ---------------------------------------------------------------- OBJ
function readObj(buf) {
  const text = new TextDecoder().decode(buf), v = [], out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("v ")) { const p = line.split(/\s+/); v.push(+p[1], +p[2], +p[3]); }
    else if (line.startsWith("f ")) {
      const idx = line.split(/\s+/).slice(1).map((tok) => { const i = parseInt(tok, 10); return i < 0 ? v.length / 3 + i : i - 1; }).filter((i) => i >= 0 && i * 3 < v.length);
      for (let k = 1; k + 1 < idx.length; k++) for (const i of [idx[0], idx[k], idx[k + 1]]) out.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
    }
  }
  if (out.length > 9 * 6e6) fail(t("Il modello ha troppi triangoli per il browser: esportalo con meno dettagli."));
  return new Float32Array(out);
}

// ---------------------------------------------------------------- STEP e IGES (OpenCascade in un worker)
let cad = null;
function readCad(buf, format) {
  return new Promise((resolve, reject) => {
    if (!cad) cad = new Worker(new URL("./occt-worker.js", import.meta.url));
    const w = cad;
    const timer = setTimeout(() => { w.terminate(); cad = null; reject(new Error("PP: " + t("Il file CAD è troppo complesso: esportalo in STL dal tuo programma."))); }, 180000);
    w.onmessage = (e) => {
      clearTimeout(timer);
      if (e.data?.ok) resolve({ pos: new Float32Array(e.data.pos), parts: e.data.parts || 1 });
      else reject(new Error("PP: " + t("Non riesco a leggere questo file STEP: esportalo di nuovo (AP214 o AP242) o in STL.")));
    };
    w.onerror = () => { clearTimeout(timer); w.terminate(); cad = null; reject(new Error("PP: " + t("Il convertitore dei file CAD non si è avviato. Riprova."))); };
    w.postMessage({ format, buffer: new Uint8Array(buf) }, [buf]);
  });
}
