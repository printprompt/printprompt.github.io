// PrintPrompt web — 114 · OpenSCAD nel browser e misure regolabili del codice (come ScadEngine e ScadParams nell'app).
import { t } from "./i18n.js";

let worker = null, seq = 0, ready = null;
const pending = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./scad-worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (ev) => { const p = pending.get(ev.data.id); if (p) { pending.delete(ev.data.id); p.resolve(ev.data); } };
  worker.onerror = (ev) => {
    for (const p of pending.values()) p.reject(new Error("PP: " + t("Il motore 3D non è partito: ricarica la pagina e riprova.") + (ev.message ? ` (${ev.message})` : "")));
    pending.clear();
    worker?.terminate(); worker = null; ready = null;
  };
  return worker;
}
function send(msg, timeoutMs) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const tm = setTimeout(() => {
      pending.delete(id);
      worker?.terminate(); worker = null; ready = null;   // il prossimo modello riparte da capo
      reject(new Error("PP: " + t("Il modello è troppo complesso: costruirlo ci mette troppo. Chiedi qualcosa di più semplice.")));
    }, timeoutMs);
    pending.set(id, { resolve: (v) => { clearTimeout(tm); resolve(v); }, reject: (e) => { clearTimeout(tm); reject(e); } });
    getWorker().postMessage({ id, ...msg });
  });
}
/** Prepara il motore in anticipo (la prima volta scarica circa 11 MB). */
export const warmUp = () => (ready ??= send({ warm: true }, 120000).catch((e) => { ready = null; throw e; }));
/** Costruisce il modello: { ok, stl (Uint8Array), log, firstError }. files: { "model.stl": Uint8Array }. */
export async function render(code, files) {
  await warmUp();
  const r = await send({ code, files }, 120000);
  const first = (r.log || "").split("\n").map((x) => x.trim()).find((x) => x.startsWith("ERROR:"));
  return { ...r, firstError: first ? first.replace(/^ERROR:\s*/, "") : null };
}

// ---------------------------------------------------------------- misure regolabili (Customizer)
const NUM = String.raw`-?\d+(?:\.\d+)?`;
const NUMBER = new RegExp(String.raw`^\s*([A-Za-z_]\w*)\s*=\s*(${NUM})\s*;\s*//\s*\[\s*(${NUM})\s*:\s*(${NUM})\s*(?::\s*(${NUM})\s*)?\]\s*(.*)$`);
const BOOL = /^\s*([A-Za-z_]\w*)\s*=\s*(true|false)\s*;\s*\/\/\s*(.*)$/;
const TEXT = /^\s*([A-Za-z_]\w*)\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*\/\/\s*(.*)$/;
const HIDDEN = /\/\*\s*\[\s*Hidden\s*\]\s*\*\//i;
const decimalsOf = (v) => { for (let d = 0; d <= 3; d++) { const s = v * 10 ** d; if (Math.abs(s - Math.round(s)) < 1e-6) return d; } return 3; };
const label = (text, name) => { const s = (text || "").trim() || name.replace(/_/g, " "); return (s[0].toUpperCase() + s.slice(1)).slice(0, 60); };

/** Le misure regolabili all'inizio del codice (al massimo 12). */
export function parseParams(code) {
  const out = [];
  const lines = code.split("\n");
  for (let i = 0; i < lines.length && out.length < 12; i++) {
    const line = lines[i];
    if (HIDDEN.test(line)) break;
    let m = line.match(NUMBER);
    if (m) {
      const a = +m[3], b = +m[4], c = m[5] !== undefined ? +m[5] : null;
      const [min, step, max] = c != null ? [a, b, c] : [a, null, b];
      if (max > min && (step == null || step > 0)) {
        const decimals = step != null ? decimalsOf(step) : Math.min(2, Math.max(decimalsOf(+m[2]), decimalsOf(min), decimalsOf(max)));
        out.push({ type: "number", name: m[1], label: label(m[6], m[1]), line: i, value: Math.min(max, Math.max(min, +m[2])), min, max, step, decimals });
      }
      continue;
    }
    if ((m = line.match(BOOL))) { out.push({ type: "bool", name: m[1], label: label(m[3], m[1]), line: i, value: m[2] === "true" }); continue; }
    if ((m = line.match(TEXT))) out.push({ type: "text", name: m[1], label: label(m[3], m[1]), line: i, value: m[2].replace(/\\"/g, '"').replace(/\\\\/g, "\\") });
  }
  return out;
}
/** Porta il valore sul passo e dentro i limiti. */
export function snap(p, v) {
  const c = Math.min(p.max, Math.max(p.min, v));
  const on = p.step == null ? c : p.min + Math.round((c - p.min) / p.step) * p.step;
  const f = 10 ** p.decimals;
  return Math.min(p.max, Math.max(p.min, Math.round(on * f) / f));
}
/** Il codice con un nuovo valore per quella misura (le altre righe restano identiche). */
export function withValue(code, p, value) {
  const lines = code.split("\n");
  if (p.line < 0 || p.line >= lines.length) return code;
  const line = lines[p.line];
  if (p.type === "number") lines[p.line] = line.replace(/(=\s*)(-?\d+(?:\.\d+)?)(\s*;)/, (_, a, __, c) => a + snap(p, +value).toFixed(p.decimals) + c);
  else if (p.type === "bool") lines[p.line] = line.replace(/(=\s*)(true|false)(\s*;)/, (_, a, __, c) => a + (value ? "true" : "false") + c);
  else {
    const m = line.match(/=\s*"((?:[^"\\]|\\.)*)"/);
    if (!m) return code;
    const q = '"' + String(value).slice(0, 40).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
    lines[p.line] = line.slice(0, m.index) + "= " + q + line.slice(m.index + m[0].length);
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------- modelli pronti con il tuo testo (senza AI)
export const cleanText = (raw) => [...String(raw || "")].filter((c) => /[\p{L}\p{N} .,\-:/&!?+']/u.test(c)).join("").trim().slice(0, 20);
export function templateCode(kind, engraved, text, size = "m") {
  // 128 · idea 2: tre misure (piccolo, medio, grande) e il gancio da muro
  const k = { s: 0.75, m: 1, l: 1.4 }[size] || 1, f = (v) => +(v * k).toFixed(2);
  const txt = text.replace(/[\\"]/g, "");
  const font = "Liberation Sans:style=Bold";
  if (kind === "hook") {
    // profilo a J estruso: si stampa sdraiato, con due fori per le viti nella parte che va al muro
    return `H = ${f(50)}; L = ${f(30)}; W = ${f(16)}; t = ${f(4)}; tip = ${f(14)}; hole = 4;\n` +
      `difference() {\n  linear_extrude(W) union() {\n    square([t, H]);\n    square([L, t]);\n    translate([L - t, 0]) square([t, tip]);\n  }\n` +
      `  for (y = [H * 0.45, H * 0.8]) translate([-1, y, W / 2]) rotate([0, 90, 0]) cylinder(d = hole, h = t + 2, $fn = 32);\n` +
      `  for (y = [H * 0.45, H * 0.8]) translate([t - 1.2, y, W / 2]) rotate([0, 90, 0]) cylinder(d1 = hole, d2 = hole + 4, h = 1.3, $fn = 32);\n}\n`;
  }
  if (kind === "keychain") {
    const base = `hull() { cylinder(d = ${f(16)}, h = th, $fn = 48); translate([w, 0, 0]) cylinder(d = ${f(16)}, h = th, $fn = 48); }\n  translate([0, 0, -1]) cylinder(d = 4, h = th + 2, $fn = 32);`;
    return `txt = "${txt}"; s = ${f(8)}; w = len(txt) * s * 0.75 + ${f(22)}; th = 3;\n` + (engraved
      ? `difference() {\n  ${base}\n  translate([w / 2 + 2, 0, th - 1]) linear_extrude(2) text(txt, size = s, halign = "center", valign = "center", font = "${font}");\n}\n`
      : `difference() {\n  ${base}\n}\ntranslate([w / 2 + 2, 0, th - 0.01]) linear_extrude(1.2) text(txt, size = s, halign = "center", valign = "center", font = "${font}");\n`);
  }
  return `txt = "${txt}"; s = ${f(10)}; w = len(txt) * s * 0.72 + ${f(24)}; th = 4; hh = ${f(28)};\n` + (engraved
    ? `difference() {\n  translate([-w / 2, -hh / 2, 0]) cube([w, hh, th]);\n  translate([0, 0, th - 1.2]) linear_extrude(2) text(txt, size = s, halign = "center", valign = "center", font = "${font}");\n}\n`
    : `translate([-w / 2, -hh / 2, 0]) cube([w, hh, th]);\ntranslate([0, 0, th - 0.01]) linear_extrude(1.5) text(txt, size = s, halign = "center", valign = "center", font = "${font}");\n`);
}

/** Codice OpenSCAD che fora il modello (importato come /model.stl). Misure nelle unità del file. */
export function holeScad(box, axis, diameter, u, v) {
  const d = Math.max(0.2, diameter), uu = Math.min(1, Math.max(0, u)), vv = Math.min(1, Math.max(0, v));
  const s = [0, 1, 2].map((a) => box.max[a] - box.min[a]), big = Math.max(...s) * 2 + 10, f = (x) => x.toFixed(4);
  const mid = (a) => (box.min[a] + box.max[a]) / 2;
  const [pos, rot] = axis === "x" ? [[mid(0), box.min[1] + uu * s[1], box.min[2] + vv * s[2]], [0, 90, 0]]
    : axis === "y" ? [[box.min[0] + uu * s[0], mid(1), box.min[2] + vv * s[2]], [90, 0, 0]]
    : [[box.min[0] + uu * s[0], box.min[1] + vv * s[1], mid(2)], [0, 0, 0]];
  return `difference() {\n  import("/model.stl");\n  translate([${pos.map(f).join(", ")}]) rotate([${rot.join(", ")}]) cylinder(d = ${f(d)}, h = ${f(big)}, center = true, $fn = 64);\n}\n`;
}
