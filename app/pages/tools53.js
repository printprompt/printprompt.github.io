// PrintPrompt web — migliorie 53: strumenti sul modello 3D (tutti nel browser, niente server tranne l'AI).
// 49 timer resina · 50 resina in ml · 51 fori di drenaggio · 55 scatola e peso · 63 più pezzi sul piatto
// 64 da disegno tecnico a modello · 65 prova delle tolleranze · 66 logo SVG in 3D · 67 semplificazione
// 68 vista in sezione · 69 misura · 70 note e frecce in chat · 71 cerca disegnando · 72 scatole con coperchio
// 73 stabilità · 74 errori dello slicer · 41 quale stampante comprare
import {
  sb, state, t, T, esc, num, rpc, toast, errText, view, $, backBar, setTitle, requireAccount, myId,
  saveBlob, pickFile, loading, empty, UUID,
} from "../core.js";
import { analyze, writeStl, loadStlFile, viewer } from "../stl.js";
import { MODEL_ACCEPT } from "../formats.js";

// ================================================================ geometria (funzioni pure, provate sui triangoli)

/** Segmenti della sezione del modello col piano orizzontale z: [[x1,y1,x2,y2], ...]. */
export function sectionAt(pos, z) {
  const out = [];
  for (let i = 0; i < pos.length; i += 9) {
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const a = i + k * 3, b = i + ((k + 1) % 3) * 3;
      const za = pos[a + 2] - z, zb = pos[b + 2] - z;
      if ((za < 0 && zb >= 0) || (za >= 0 && zb < 0)) {
        const s = za / (za - zb);
        pts.push(pos[a] + s * (pos[b] - pos[a]), pos[a + 1] + s * (pos[b + 1] - pos[a + 1]));
      }
    }
    if (pts.length === 4) {
      // normale del triangolo proiettata sul piano: verso l'esterno del pezzo
      const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2];
      const vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, l = Math.hypot(nx, ny) || 1;
      pts.push(nx / l, ny / l);
      out.push(pts);
    }
  }
  return out;
}

/** Spessore minimo della sezione: da punti del bordo si tira un raggio verso l'interno fino al bordo opposto. */
export function thinnestWall(segs, rays = 400) {
  if (!segs.length) return null;
  const step = Math.max(1, Math.ceil(segs.length / rays));
  let best = Infinity;
  for (let i = 0; i < segs.length; i += step) {
    const s = segs[i], px = (s[0] + s[2]) / 2, py = (s[1] + s[3]) / 2, dx = -s[4], dy = -s[5];
    for (let j = 0; j < segs.length; j++) {
      if (j === i) continue;
      const q = segs[j], ex = q[2] - q[0], ey = q[3] - q[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const tt = ((q[0] - px) * ey - (q[1] - py) * ex) / den, u = ((q[0] - px) * dy - (q[1] - py) * dx) / den;
      if (tt > 1e-4 && u >= 0 && u <= 1 && tt < best) best = tt;
    }
  }
  return Number.isFinite(best) ? best : null;
}

/** Sposta i triangoli di dx, dy, dz (copia). */
export function translate(pos, dx, dy, dz) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { out[i] = pos[i] + dx; out[i + 1] = pos[i + 1] + dy; out[i + 2] = pos[i + 2] + dz; }
  return out;
}

/** 63 · Dispone i pezzi sul piatto (a righe, dal più grande). items: [{pos, copies}]. */
export function arrangePlate(items, bedX, bedY, gap = 5) {
  const parts = [];
  for (const it of items) { const a = analyze(it.pos); for (let c = 0; c < it.copies; c++) parts.push({ pos: it.pos, a }); }
  parts.sort((p, q) => q.a.y - p.a.y || q.a.x - p.a.x);
  let x = 0, y = 0, row = 0;
  const placed = [], left = [];
  for (const p of parts) {
    if (p.a.x > bedX || p.a.y > bedY) { left.push(p); continue; }
    if (x + p.a.x > bedX) { x = 0; y += row + gap; row = 0; }
    if (y + p.a.y > bedY) { left.push(p); continue; }
    placed.push(translate(p.pos, x - p.a.min[0], y - p.a.min[1], -p.a.min[2]));
    x += p.a.x + gap; row = Math.max(row, p.a.y);
  }
  const total = placed.reduce((s, p) => s + p.length, 0), pos = new Float32Array(total);
  let o = 0;
  for (const p of placed) { pos.set(p, o); o += p.length; }
  return { pos, placed: placed.length, left: left.length };
}

/** 67 · Semplificazione per raggruppamento dei vertici in una griglia (veloce, va bene per i file da scanner). */
export function decimate(pos, target) {
  const n = pos.length / 9;
  if (n <= target) return pos;
  const a = analyze(pos), diag = Math.hypot(a.x, a.y, a.z) || 1;
  const run = (cell) => {
    const key = (x, y, z) => `${Math.floor((x - a.min[0]) / cell)},${Math.floor((y - a.min[1]) / cell)},${Math.floor((z - a.min[2]) / cell)}`;
    const sum = new Map();
    for (let i = 0; i < pos.length; i += 3) {
      const k = key(pos[i], pos[i + 1], pos[i + 2]);
      const s = sum.get(k) || [0, 0, 0, 0];
      s[0] += pos[i]; s[1] += pos[i + 1]; s[2] += pos[i + 2]; s[3]++;
      sum.set(k, s);
    }
    const out = [], seen = new Set();
    for (let i = 0; i < pos.length; i += 9) {
      const ka = key(pos[i], pos[i + 1], pos[i + 2]), kb = key(pos[i + 3], pos[i + 4], pos[i + 5]), kc = key(pos[i + 6], pos[i + 7], pos[i + 8]);
      if (ka === kb || kb === kc || ka === kc) continue;
      const tk = [ka, kb, kc].sort().join("|");
      if (seen.has(tk)) continue;
      seen.add(tk);
      for (const k of [ka, kb, kc]) { const s = sum.get(k); out.push(s[0] / s[3], s[1] / s[3], s[2] / s[3]); }
    }
    return new Float32Array(out);
  };
  let lo = diag / 5000, hi = diag / 20, best = pos;
  for (let it = 0; it < 12; it++) {
    const mid = Math.sqrt(lo * hi), r = run(mid), m = r.length / 9;
    if (m > target) lo = mid; else { hi = mid; best = r; }
    if (m <= target && m > target * 0.85) break;
  }
  return best;
}

/** Baricentro del volume (pieno) dai tetraedri con l'origine. */
export function centerOfMass(pos) {
  let v = 0, cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5], qx = pos[i + 6], qy = pos[i + 7], qz = pos[i + 8];
    const d = (ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx)) / 6;
    v += d; cx += d * (ax + bx + qx) / 4; cy += d * (ay + by + qy) / 4; cz += d * (az + bz + qz) / 4;
  }
  return v ? [cx / v, cy / v, cz / v] : null;
}

/** Inviluppo convesso 2D (catena monotona). */
export function hull2d(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Distanza con segno del punto dal bordo del poligono convesso (positiva = dentro). */
function insideMargin(poly, x, y) {
  if (poly.length < 3) return -1;
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey) || 1;
    m = Math.min(m, ((x - ax) * ey - (y - ay) * ex) / -l);
  }
  return m;
}

/** 73 · Stabilità: il baricentro cade dentro l'appoggio? E quanto è alto rispetto alla base? */
export function stability(pos) {
  const a = analyze(pos), com = centerOfMass(pos);
  const foot = [];
  for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] < a.min[2] + 0.3) foot.push([pos[i], pos[i + 1]]);
  const poly = hull2d(foot);
  const margin = com ? insideMargin(poly, com[0], com[1]) : -1;
  let baseW = 0;
  if (poly.length >= 3) for (let i = 0; i < poly.length; i++) for (let j = i + 1; j < poly.length; j++) baseW = Math.max(baseW, Math.hypot(poly[i][0] - poly[j][0], poly[i][1] - poly[j][1]));
  const comH = com ? com[2] - a.min[2] : a.z / 2;
  const tilt = margin > 0 && comH > 0 ? Math.atan(margin / comH) * 180 / Math.PI : 0;   // gradi prima di ribaltarsi
  return { ok: margin > 0, margin, tilt, ratio: baseW ? a.z / baseW : Infinity, comH, baseW, foot: poly.length };
}

/** 51 · Cavità chiuse: gusci separati con volume negativo (superficie rivolta all'interno) = vuoti senza uscita. */
export function cavities(pos) {
  const map = new Map(), ids = new Uint32Array(pos.length / 3);
  let next = 0;
  for (let v = 0; v < ids.length; v++) {
    const k = pos[v * 3].toFixed(3) + "," + pos[v * 3 + 1].toFixed(3) + "," + pos[v * 3 + 2].toFixed(3);
    let id = map.get(k); if (id === undefined) { id = next++; map.set(k, id); } ids[v] = id;
  }
  const parent = new Int32Array(next).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t3 = 0; t3 < ids.length; t3 += 3) { const a = find(ids[t3]), b = find(ids[t3 + 1]), c = find(ids[t3 + 2]); parent[b] = a; parent[find(c)] = a; }
  const vol = new Map();
  for (let i = 0, t3 = 0; i < pos.length; i += 9, t3 += 3) {
    const r = find(ids[t3]);
    const d = (pos[i] * (pos[i + 4] * pos[i + 8] - pos[i + 5] * pos[i + 7]) - pos[i + 1] * (pos[i + 3] * pos[i + 8] - pos[i + 5] * pos[i + 6]) + pos[i + 2] * (pos[i + 3] * pos[i + 7] - pos[i + 4] * pos[i + 6])) / 6;
    vol.set(r, (vol.get(r) || 0) + d);
  }
  const shells = [...vol.values()];
  const holes = shells.filter((v) => v < -1);   // almeno 1 mm³
  return { shells: shells.length, cavities: holes.length, cavityMl: holes.reduce((s, v) => s - v, 0) / 1000 };
}

/** 55 · Scatola consigliata (cm) e peso stimato del pacco. */
const BOXES = [[15, 10, 5], [20, 15, 10], [25, 20, 10], [30, 20, 15], [35, 25, 20], [40, 30, 20], [50, 35, 30], [60, 40, 40], [80, 60, 40]];
export function parcelFor(a, quantity = 1, density = 1.24, infill = 0.3) {
  const dims = [a.x, a.y, a.z].map((d) => d / 10 + 4).sort((p, q) => q - p);   // 2 cm di imbottitura per lato
  if (quantity > 1) dims[2] = dims[2] * Math.min(quantity, 4);
  dims.sort((p, q) => q - p);
  const box = BOXES.find((b) => b[0] >= dims[0] && b[1] >= dims[1] && b[2] >= dims[2]) || null;
  const grams = a.cm3 * density * Math.min(1, infill + 0.25) * quantity;   // pareti piene + riempimento
  const boxG = box ? Math.round((2 * (box[0] * box[1] + box[0] * box[2] + box[1] * box[2])) * 0.05) : 0;   // cartone ~ 0,5 kg/m²
  const total = grams + boxG + 30;
  const volumetric = box ? (box[0] * box[1] * box[2]) / 5000 : null;   // kg, come calcolano i corrieri
  return { box, grams, total, volumetric };
}

// ================================================================ OpenSCAD: generatori

export function toleranceScad(clearances = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5], d = 8) {
  const n = clearances.length, w = n * 14 + 4;
  return `// Prova delle tolleranze PrintPrompt: fori da ${d} mm + gioco, perni da ${d} mm
clear = [${clearances.join(", ")}];
d = ${d};
difference() {
  cube([${w}, 22, 5]);
  for (i = [0 : ${n - 1}]) translate([9 + i * 14, 9, -1]) cylinder(d = d + clear[i], h = 7, $fn = 64);
  for (i = [0 : ${n - 1}]) translate([9 + i * 14, 18.5, 4.4]) linear_extrude(1) text(str(clear[i]), size = 2.6, halign = "center", valign = "center");
}
for (i = [0 : ${n - 1}]) translate([9 + i * 14, 32, 0]) { cylinder(d = d, h = 10, $fn = 64); cylinder(d = d + 4, h = 1.2, $fn = 64); }
`;
}

export function boxScad({ L = 60, W = 40, H = 30, wall = 2, lid = "press", gap = 0.25 } = {}) {
  const oL = L + 2 * wall, oW = W + 2 * wall;
  const base = `difference() { cube([${oL}, ${oW}, ${H + wall}]); translate([${wall}, ${wall}, ${wall}]) cube([${L}, ${W}, ${H + 1}]);`;
  if (lid === "slide") {
    return `// Scatola con coperchio scorrevole PrintPrompt (misure interne ${L} × ${W} × ${H} mm)
${base}
  translate([-1, ${wall / 2}, ${H + wall - 1.5}]) cube([${oL - wall / 2 + 1}, ${W + wall}, 1.2 + ${gap}]);
}
translate([0, ${oW + 10}, 0]) cube([${oL - wall / 2 - gap}, ${W + wall - 2 * gap}, 1.2]);
`;
  }
  return `// Scatola con coperchio a pressione PrintPrompt (misure interne ${L} × ${W} × ${H} mm)
${base} }
translate([0, ${oW + 10}, 0]) {
  cube([${oL}, ${oW}, ${wall}]);
  translate([${wall + gap}, ${wall + gap}, ${wall}]) difference() {
    cube([${L - 2 * gap}, ${W - 2 * gap}, 4]);
    translate([1.6, 1.6, -1]) cube([${L - 2 * gap - 3.2}, ${W - 2 * gap - 3.2}, 6]);
  }
}
`;
}

export function svgScad({ mode = "plate", width = 60, height = 3, base = 2 } = {}) {
  const logo = `resize([${width}, 0], auto = true) import("logo.svg", center = true);`;
  if (mode === "stamp") {
    return `// Timbro dal logo (specchiato): base, impugnatura e rilievo
mirror([1, 0, 0]) translate([0, 0, ${base}]) linear_extrude(${height}) ${logo}
translate([0, 0, 0]) linear_extrude(${base}) offset(r = 3) hull() ${logo}
translate([0, 0, -25]) cylinder(d1 = 14, d2 = 20, h = 25, $fn = 64);
`;
  }
  if (mode === "logo") return `linear_extrude(${height}) ${logo}\n`;
  return `// Placca col logo in rilievo
linear_extrude(${base}) offset(r = 4) hull() ${logo}
translate([0, 0, ${base}]) linear_extrude(${height}) ${logo}
`;
}

// ================================================================ utilità di pagina

export async function pickModelFile() {
  const f = await pickFile(MODEL_ACCEPT);
  if (!f) return null;
  const s = await loadStlFile(f);
  return { name: s.name, pos: s.pos };
}
/** Mette il modello pronto per chiedere un preventivo (come "Carica STL" in Esplora). */
function useForQuote(pos, name) {
  const file = new File([writeStl(pos, name)], name.replace(/\.stl$/i, "") + ".stl", { type: "model/stl" });
  const a = analyze(pos);
  state.stl = { name: file.name, file, original: null, from: "", parts: 1, pos, modified: false, unit: "mm", scale: 100, tiny: Math.max(a.x, a.y, a.z) < 5 };
  toast(t("Modello pronto: scegli un maker per vedere prezzo e tempi"));
  location.hash = "#/";
}
export function modelBar(root, pos, name) {
  root.innerHTML = `<canvas class="stlview" style="width:100%;height:320px"></canvas>
    <p class="small muted" data-info></p>
    <div class="row wrap"><button class="btn" data-dl>⬇️ ${T("Scarica STL")}</button><button class="btn ghost" data-q>🖨️ ${T("Chiedi un preventivo")}</button></div>`;
  const vw = viewer(root.querySelector("canvas"));
  vw.set(pos);
  const a = analyze(pos);
  root.querySelector("[data-info]").textContent = t("{0} × {1} × {2} mm · {3} triangoli", num(a.x, 1), num(a.y, 1), num(a.z, 1), a.triangles.toLocaleString());
  root.querySelector("[data-dl]").onclick = () => saveBlob(writeStl(pos, name), name.replace(/\.stl$/i, "") + ".stl");
  root.querySelector("[data-q]").onclick = () => useForQuote(pos, name);
}
export async function renderScad(out, code, files, name) {
  out.innerHTML = loading(t("Il motore 3D sta costruendo il modello…"));
  try {
    const { render } = await import("../scad.js");
    const { readStl } = await import("../slicer.js");
    const r = await render(code, files);
    if (!r.stl) throw new Error("PP: " + (r.firstError || t("Il modello non si è costruito.")));
    const buf = r.stl.buffer.slice(r.stl.byteOffset, r.stl.byteOffset + r.stl.byteLength);
    modelBar(out, readStl(buf), name);
  } catch (e) { out.innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
}

// ================================================================ pagine

/** Elenco degli strumenti (#/strumenti). */
export function toolsHub() {
  setTitle(t("Strumenti 3D"));
  const L = [
    ["#/strumenti/sezione", "✂️", "Vista in sezione, misure e note", "Taglia il modello, misura due punti, disegna frecce e mandale in chat"],
    ["#/strumenti/controlli", "🧪", "Controlli del pezzo", "Stabilità, cavità senza fori, resina in ml, scatola e peso del pacco"],
    ["#/strumenti/piatto", "🧩", "Più pezzi sul piatto", "Dispone copie e pezzi diversi per stampare tutto insieme"],
    ["#/strumenti/semplifica", "🪶", "Semplifica un modello pesante", "Meno triangoli per i file enormi da scanner"],
    ["#/strumenti/genera", "📦", "Scatole, prova tolleranze, logo SVG", "Modelli pronti da misure o da un logo vettoriale"],
    ["#/strumenti/disegno", "📐", "Da disegno tecnico a modello", "Foto di un disegno quotato: l'AI ricava un modello semplice"],
    ["#/cerca-disegno", "✏️", "Cerca disegnando la sagoma", "Disegni la forma col dito e trovi oggetti simili"],
    ["#/strumenti/slicer", "🧾", "Errori dello slicer spiegati", "Incolla gli avvisi e leggi cosa fare"],
    ["#/strumenti/timer", "⏱️", "Timer lavaggio e post-cura", "Per la resina: minuti di lavaggio e di luce UV"],
    ["#/quale-stampante", "🖨️", "Quale stampante comprare?", "Consigli dal catalogo per iniziare o diventare maker"],
    // migliorie 56 (tools56.js)
    ["#/strumenti/viti", "🔩", "Viti, dadi e fori filettati", "Da M3 a M20, pronti da stampare"],
    ["#/strumenti/ingranaggi", "⚙️", "Ingranaggi su misura", "Denti, modulo e foro: il ricambio pronto"],
    ["#/strumenti/incastri", "🚪", "Cerniere e incastri a scatto", "Pezzi base con le tolleranze giuste"],
    ["#/strumenti/formine", "🍪", "Formine per biscotti", "Da un disegno col dito o da un SVG"],
    ["#/strumenti/braille", "⠃", "Targhette in Braille", "Con le misure standard dei punti"],
    ["#/strumenti/qr3d", "🔳", "QR code in rilievo", "Per vetrine, Wi-Fi o menù"],
    ["#/strumenti/svuota", "🫙", "Svuota per la resina", "Pareti da 2 mm e fori di drenaggio"],
    ["#/strumenti/riempimento", "🧱", "Riempimento consigliato", "Riempimento e pareti in base all'uso"],
    ["#/strumenti/3mf", "🎨", "3MF con impostazioni e colori", "Un colore per parte, apri nello slicer già pronto"],
  ];
  view().innerHTML = `${backBar(t("Strumenti 3D"), "#/novita")}<div class="list menu">${L.map(([h, i, a, b]) =>
    `<a class="mrow" href="${h}"><span class="mrow-ico">${i}</span><span class="grow"><strong>${T(a)}</strong><br><span class="small muted">${T(b)}</span></span><span class="muted">›</span></a>`).join("")}</div>`;
}

// ---------------------------------------------------------------- 68 + 69 + 70 · sezione, misura, note
export async function sectionTool() {
  setTitle(t("Vista in sezione"));
  const rid = new URLSearchParams(location.hash.split("?")[1] || "").get("r");
  const v = view();
  v.innerHTML = `${backBar(t("Vista in sezione"), rid && UUID.test(rid) ? `#/chat/${rid}` : "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Sposta l'altezza del taglio. Tocca due punti per misurarli; con \"Freccia\" o \"Nota\" segni un punto e lo mandi in chat.")}</p>
    <div class="row wrap"><button class="btn" id="open">📂 ${T("Apri un modello")}</button>${state.stl?.pos ? `<button class="btn ghost" id="cur">${T("Usa il modello caricato")}</button>` : ""}</div>
    <div id="work" hidden>
      <label>${T("Altezza del taglio")} <strong id="zl"></strong></label><input type="range" id="z" min="0" max="1000" value="500" style="width:100%">
      <div class="row wrap" role="group"><label class="chip"><input type="radio" name="mode" value="measure" checked> 📏 ${T("Misura")}</label>
        <label class="chip"><input type="radio" name="mode" value="arrow"> ➡️ ${T("Freccia")}</label>
        <label class="chip"><input type="radio" name="mode" value="note"> 📝 ${T("Nota")}</label>
        <button class="btn ghost small" id="clear">${T("Cancella i segni")}</button></div>
      <canvas id="cv" style="width:100%;aspect-ratio:1;background:#fff;border-radius:12px;touch-action:none"></canvas>
      <p id="info" class="small muted"></p>
      <div class="row wrap"><button class="btn ghost" id="png">⬇️ ${T("Scarica l'immagine")}</button>
        ${rid && UUID.test(rid) ? `<button class="btn" id="send">💬 ${T("Manda in chat")}</button>` : ""}</div>
    </div></div>`;
  let pos = null, a = null, segs = [], marks = [], pending = null, scale = 1, ox = 0, oy = 0, z = 0;
  const cv = $("cv"), ctx = cv.getContext("2d");
  const toPx = (x, y) => [ox + (x - a.min[0]) * scale, cv.height - (oy + (y - a.min[1]) * scale)];
  const toMm = (px, py) => [(px - ox) / scale + a.min[0], (cv.height - py - oy) / scale + a.min[1]];
  function draw() {
    cv.width = cv.clientWidth * 2; cv.height = cv.clientWidth * 2;
    const span = Math.max(a.x, a.y) || 1;
    scale = (cv.width * 0.86) / span; ox = (cv.width - a.x * scale) / 2; oy = (cv.height - a.y * scale) / 2;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = "#1565c0"; ctx.lineWidth = 3; ctx.beginPath();
    for (const s of segs) { const p = toPx(s[0], s[1]), q = toPx(s[2], s[3]); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    ctx.stroke();
    ctx.font = `${Math.round(cv.width / 32)}px sans-serif`;
    for (const m of marks) {
      const p = toPx(m.a[0], m.a[1]);
      if (m.kind === "measure" || m.kind === "arrow") {
        const q = toPx(m.b[0], m.b[1]);
        ctx.strokeStyle = m.kind === "arrow" ? "#e65100" : "#2e7d32"; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
        const ang = Math.atan2(q[1] - p[1], q[0] - p[0]), h = cv.width / 40;
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] - h * Math.cos(ang - 0.4), q[1] - h * Math.sin(ang - 0.4));
        ctx.lineTo(q[0] - h * Math.cos(ang + 0.4), q[1] - h * Math.sin(ang + 0.4)); ctx.fill();
        if (m.kind === "measure") ctx.fillText(num(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]), 1) + " mm", (p[0] + q[0]) / 2 + 8, (p[1] + q[1]) / 2 - 8);
        else if (m.text) ctx.fillText(m.text, p[0] + 8, p[1] - 8);
      } else {
        ctx.fillStyle = "#e65100"; ctx.beginPath(); ctx.arc(p[0], p[1], cv.width / 90, 0, 7); ctx.fill();
        ctx.fillText(m.text, p[0] + 12, p[1] - 12);
      }
    }
    ctx.fillStyle = "#555"; ctx.fillText(t("Sezione a {0} mm", num(z - a.min[2], 1)), 14, cv.width / 24);
    if (pending) { const p = toPx(pending[0], pending[1]); ctx.fillStyle = "#2e7d32"; ctx.beginPath(); ctx.arc(p[0], p[1], cv.width / 100, 0, 7); ctx.fill(); }
  }
  function cut() {
    const k = +$("z").value / 1000;
    z = a.min[2] + 0.001 + k * (a.z - 0.002);
    segs = sectionAt(pos, z);
    $("zl").textContent = num(z - a.min[2], 1) + " mm";
    const w = thinnestWall(segs);
    $("info").textContent = segs.length ? (w ? t("Parete più sottile in questa sezione: circa {0} mm", num(w, 1)) + (w < 1 ? " · " + t("sotto 1 mm può rompersi o non stamparsi") : "") : "")
      : t("A questa altezza non c'è materiale.");
    draw();
  }
  function start(p) {
    pos = p.pos; a = analyze(pos); marks = []; pending = null;
    $("work").hidden = false;
    cut();
  }
  $("open").onclick = async () => { try { const m = await pickModelFile(); if (m) start(m); } catch (e) { toast(errText(e)); } };
  $("cur")?.addEventListener("click", () => start({ pos: state.stl.pos, name: state.stl.name }));
  $("z").oninput = () => cut();
  $("clear").onclick = () => { marks = []; pending = null; draw(); };
  cv.addEventListener("pointerdown", async (ev) => {
    if (!a) return;
    const r = cv.getBoundingClientRect(), px = (ev.clientX - r.left) * (cv.width / r.width), py = (ev.clientY - r.top) * (cv.height / r.height);
    // si aggancia al punto della sezione più vicino (entro 12 px)
    let p = toMm(px, py), best = (12 * cv.width) / r.width / scale;
    for (const s of segs) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) { const d = Math.hypot(x - p[0], y - p[1]); if (d < best) { best = d; p = [x, y]; } }
    const mode = v.querySelector("input[name=mode]:checked").value;
    if (mode === "note") {
      const text = prompt(t("Scrivi la nota (es. qui più spesso)"));
      if (text) marks.push({ kind: "note", a: p, text: text.slice(0, 60) });
    } else if (!pending) pending = p;
    else {
      const text = mode === "arrow" ? (prompt(t("Testo vicino alla freccia (facoltativo)")) || "").slice(0, 60) : "";
      marks.push({ kind: mode, a: pending, b: p, text });
      if (mode === "measure") toast(t("Distanza: {0} mm", num(Math.hypot(p[0] - pending[0], p[1] - pending[1]), 2)));
      pending = null;
    }
    draw();
  });
  const blob = () => new Promise((res) => cv.toBlob(res, "image/png"));
  $("png").onclick = async () => saveBlob(await blob(), "sezione.png");
  $("send")?.addEventListener("click", async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try {
      const f = await blob();
      const path = `${myId()}/chat/${crypto.randomUUID()}.png`;
      const { error } = await sb.storage.from("request-files").upload(path, f, { contentType: "image/png" });
      if (error) throw error;
      await rpc("request_message_file", { p_id: rid, p_path: path, p_name: "sezione.png", p_size: f.size, p_mime: "image/png",
        p_caption: t("Sezione a {0} mm con note", num(z - a.min[2], 1)) });
      toast(t("Inviata in chat"));
      location.hash = `#/chat/${rid}`;
    } catch (e) { toast(errText(e)); b.disabled = false; }
  });
  if (state.stl?.pos && !rid) start({ pos: state.stl.pos });
}

// ---------------------------------------------------------------- 73 + 51 + 50 + 55 · controlli del pezzo
export async function checksTool() {
  setTitle(t("Controlli del pezzo"));
  const v = view();
  v.innerHTML = `${backBar(t("Controlli del pezzo"), "#/strumenti")}<div class="narrow">
    <div class="row wrap"><button class="btn" id="open">📂 ${T("Apri un modello")}</button>${state.stl?.pos ? `<button class="btn ghost" id="cur">${T("Usa il modello caricato")}</button>` : ""}</div>
    <div id="out"></div></div>`;
  const run = (pos) => {
    const a = analyze(pos), st = stability(pos), cv = cavities(pos);
    const resinMl = a.cm3 * (a.overhangPct > 20 ? 1.25 : 1.15);
    const card = (icon, title, body) => `<div class="card"><h3>${icon} ${esc(title)}</h3>${body}</div>`;
    $("out").innerHTML =
      card(st.ok ? "✅" : "⚠️", t("Stabilità"), `<p>${st.ok
        ? esc(t("Sta in piedi così com'è: si ribalta solo se inclinato di circa {0}°.", num(st.tilt, 0)))
        : esc(t("Il baricentro cade fuori dall'appoggio: così si ribalta. Ruotalo o aggiungi una base (brim o piedino)."))}</p>
        ${st.ok && st.ratio > 3 ? `<p class="small">⚠️ ${T("È alto più di 3 volte la base: in stampa può oscillare. Usa un brim o stampalo sdraiato.")}</p>` : ""}
        ${st.ok && st.tilt < 10 ? `<p class="small">⚠️ ${T("Basta poco per farlo cadere: aggiungi peso in basso o allarga la base.")}</p>` : ""}`) +
      card(cv.cavities ? "⚠️" : "✅", t("Cavità chiuse (resina)"), `<p>${cv.cavities
        ? esc(t("{0} vuoti chiusi dentro il pezzo (circa {1} ml). In resina la pressione li rompe e la resina resta dentro: fai almeno 2 fori di drenaggio da 3 mm vicino al piatto.", cv.cavities, num(cv.cavityMl, 1)))
        : esc(t("Nessun vuoto chiuso trovato."))}</p><p class="small muted">${T("Controllo sulle superfici del file: un pezzo pieno svuotato dallo slicer non si vede qui.")}</p>`) +
      card("🧴", t("Resina"), `<label>${T("Prezzo della resina al litro (€)")}</label><input id="rp" type="number" value="35" min="5" max="500" step="1">
        <p id="rml"></p><p class="small muted">${T("Pezzo pieno + circa 15–25% per supporti e base.")}</p>`) +
      card("📦", t("Scatola e peso del pacco"), `<label>${T("Quante copie nello stesso pacco")}</label><input id="pq" type="number" value="1" min="1" max="20">
        <p id="pk"></p>`);
    const upd = () => {
      $("rml").textContent = t("Circa {0} ml di resina · {1}", num(resinMl, 0), num(resinMl / 1000 * (+$("rp").value || 0), 2) + " €");
      const p = parcelFor(a, Math.max(1, +$("pq").value || 1));
      $("pk").innerHTML = p.box
        ? esc(t("Scatola consigliata: {0} × {1} × {2} cm · peso del pacco circa {3} g", ...p.box, Math.round(p.total))) + "<br><span class=\"small muted\">" +
          esc(t("Peso volumetrico per il corriere: {0} kg (si paga il maggiore tra i due).", num(p.volumetric, 1))) + "</span>"
        : esc(t("Il pezzo è più grande delle scatole standard: serve un imballo su misura."));
    };
    $("rp").oninput = upd; $("pq").oninput = upd; upd();
  };
  $("open").onclick = async () => { try { const m = await pickModelFile(); if (m) run(m.pos); } catch (e) { toast(errText(e)); } };
  $("cur")?.addEventListener("click", () => run(state.stl.pos));
}

// ---------------------------------------------------------------- 63 · più pezzi sul piatto
export function plateTool() {
  setTitle(t("Più pezzi sul piatto"));
  const v = view();
  const items = [];
  v.innerHTML = `${backBar(t("Più pezzi sul piatto"), "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Aggiungi i modelli e quante copie: li disponiamo sul piatto con 5 mm tra uno e l'altro.")}</p>
    <label>${T("Piatto della stampante")}</label><select id="bed">${[[180, "180 × 180"], [220, "220 × 220"], [256, "256 × 256"], [300, "300 × 300"], [350, "350 × 350"]]
      .map(([x, l]) => `<option value="${x}"${x === 256 ? " selected" : ""}>${l} mm</option>`).join("")}</select>
    <div class="list" id="items"></div>
    <div class="row wrap"><button class="btn ghost" id="add">➕ ${T("Aggiungi un modello")}</button><button class="btn" id="go">${T("Disponi")}</button></div>
    <div id="out"></div></div>`;
  const list = () => ($("items").innerHTML = items.map((it, i) => `<div class="mrow"><span class="grow" translate="no">${esc(it.name)}</span>
    <input type="number" min="1" max="50" value="${esc(it.copies)}" data-i="${i}" style="width:80px" aria-label="${T("Copie")}"></div>`).join(""),
    $("items").querySelectorAll("input").forEach((x) => (x.oninput = () => (items[+x.dataset.i].copies = Math.max(1, Math.min(50, +x.value || 1))))));
  $("add").onclick = async () => { try { const m = await pickModelFile(); if (m) { items.push({ ...m, copies: 1 }); list(); } } catch (e) { toast(errText(e)); } };
  if (state.stl?.pos) { items.push({ name: state.stl.name, pos: state.stl.pos, copies: 2 }); list(); }
  $("go").onclick = () => {
    if (!items.length) return toast(t("Aggiungi almeno un modello."));
    const bed = +$("bed").value;
    const r = arrangePlate(items, bed, bed);
    if (!r.placed) { $("out").innerHTML = `<p class="bad">${T("Nessun pezzo entra nel piatto.")}</p>`; return; }
    $("out").innerHTML = `<p>${esc(t("Sul piatto: {0} pezzi.", r.placed))}${r.left ? " " + esc(t("Non entrano: {0} (servono altre stampe).", r.left)) : ""}</p><div id="mv"></div>`;
    modelBar($("mv"), r.pos, "piatto.stl");
  };
}

// ---------------------------------------------------------------- 67 · semplificazione
export function decimateTool() {
  setTitle(t("Semplifica un modello"));
  const v = view();
  v.innerHTML = `${backBar(t("Semplifica un modello"), "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Per i file enormi (scanner, fotogrammetria): meno triangoli, stessa forma a occhio. I dettagli sotto il decimo di millimetro si perdono.")}</p>
    <button class="btn" id="open">📂 ${T("Apri un modello")}</button><div id="out"></div></div>`;
  $("open").onclick = async () => {
    let m;
    try { m = await pickModelFile(); } catch (e) { return toast(errText(e)); }
    if (!m) return;
    const n = m.pos.length / 9;
    $("out").innerHTML = `<p>${esc(t("Triangoli: {0}", n.toLocaleString()))}</p><label>${T("Obiettivo")}</label>
      <select id="tg">${[200000, 100000, 50000, 20000].filter((x) => x < n).map((x) => `<option value="${x}">${x.toLocaleString()}</option>`).join("") || `<option value="${Math.round(n / 2)}">${Math.round(n / 2).toLocaleString()}</option>`}</select>
      <button class="btn" id="go">${T("Semplifica")}</button><div id="mv"></div>`;
    $("go").onclick = (ev) => {
      ev.currentTarget.disabled = true;
      setTimeout(() => {
        const out = decimate(m.pos, +$("tg").value);
        $("mv").innerHTML = "";
        const box = document.createElement("div"); $("mv").appendChild(box);
        modelBar(box, out, m.name.replace(/\.stl$/i, "") + "-leggero.stl");
        box.insertAdjacentHTML("afterbegin", `<p class="good">${esc(t("Da {0} a {1} triangoli.", n.toLocaleString(), (out.length / 9).toLocaleString()))}</p>`);
        $("go").disabled = false;
      }, 30);
    };
  };
}

// ---------------------------------------------------------------- 65 + 72 + 66 · generatori OpenSCAD
export function makersTool() {
  setTitle(t("Genera un modello"));
  const v = view();
  v.innerHTML = `${backBar(t("Genera un modello"), "#/strumenti")}<div class="narrow">
    <div class="card"><h3>📦 ${T("Scatola su misura con coperchio")}</h3>
      <div class="row wrap"><label>${T("Lunghezza interna")}<input id="bl" type="number" value="60" min="10" max="300"></label>
      <label>${T("Larghezza interna")}<input id="bw" type="number" value="40" min="10" max="300"></label>
      <label>${T("Altezza interna")}<input id="bh" type="number" value="30" min="5" max="300"></label></div>
      <div class="row wrap"><label>${T("Spessore parete")}<input id="bt" type="number" value="2" min="1" max="6" step="0.2"></label>
      <label>${T("Coperchio")}<select id="bk"><option value="press">${T("A pressione")}</option><option value="slide">${T("Scorrevole")}</option></select></label>
      <label>${T("Gioco")}<input id="bg" type="number" value="0.25" min="0.05" max="1" step="0.05"></label></div>
      <button class="btn" id="box">${T("Crea la scatola")}</button></div>
    <div class="card"><h3>🔩 ${T("Stampa di prova delle tolleranze")}</h3>
      <p class="small muted">${T("Fori da 8 mm con gioco da 0,1 a 0,5 mm e perni da 8 mm: stampali, prova quale incastro va bene e usa quel gioco nei tuoi modelli.")}</p>
      <button class="btn" id="tol">${T("Crea la prova")}</button></div>
    <div class="card"><h3>✒️ ${T("Logo SVG in 3D")}</h3>
      <p class="small muted">${T("Un file SVG con forme piene (non solo contorni). I testi vanno convertiti in tracciati.")}</p>
      <div class="row wrap"><label>${T("Tipo")}<select id="sm"><option value="plate">${T("Placca")}</option><option value="stamp">${T("Timbro")}</option><option value="logo">${T("Solo il logo")}</option></select></label>
      <label>${T("Larghezza (mm)")}<input id="sw" type="number" value="60" min="10" max="250"></label>
      <label>${T("Rilievo (mm)")}<input id="sh" type="number" value="2" min="0.4" max="20" step="0.2"></label></div>
      <button class="btn" id="svg">📂 ${T("Scegli l'SVG")}</button></div>
    <div id="out"></div></div>`;
  $("box").onclick = () => renderScad($("out"), boxScad({ L: +$("bl").value, W: +$("bw").value, H: +$("bh").value, wall: +$("bt").value, lid: $("bk").value, gap: +$("bg").value }), {}, "scatola.stl");
  $("tol").onclick = () => renderScad($("out"), toleranceScad(), {}, "prova-tolleranze.stl");
  $("svg").onclick = async () => {
    const f = await pickFile(".svg,image/svg+xml");
    if (!f) return;
    if (f.size > 2_000_000) return toast(t("File troppo grande (massimo 2 MB)."));
    const text = await f.text();
    if (!/<svg[\s>]/i.test(text)) return toast(t("Non sembra un file SVG."));
    renderScad($("out"), svgScad({ mode: $("sm").value, width: +$("sw").value, height: +$("sh").value }), { "logo.svg": text }, "logo.stl");
  };
}

// ---------------------------------------------------------------- 64 · disegno tecnico → modello
export async function drawingTool() {
  setTitle(t("Da disegno tecnico a modello"));
  if (requireAccount(t("Crea un account gratuito per usare l'AI."))) return;
  view().innerHTML = `${backBar(t("Da disegno tecnico a modello"), "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Foto o screenshot di un disegno con le quote (per un PDF fai uno screenshot della pagina). L'AI ricava un modello semplice: controlla sempre le misure prima di stamparlo.")}</p>
    <label>${T("Note (facoltative)")}</label><input id="nt" maxlength="300" placeholder="${T("Es. spessore 5 mm, fori passanti")}">
    <button class="btn" id="go">📷 ${T("Scegli il disegno")}</button><div id="out"></div></div>`;
  $("go").onclick = async (ev) => {
    const f = await pickFile("image/*"); if (!f) return;
    const b = ev.currentTarget; b.disabled = true;
    $("out").innerHTML = loading(t("L'AI legge il disegno…"));
    try {
      const { imageB64 } = await import("../aiphoto.js");
      const { aiAssist } = await import("../ai.js");
      const r = await aiAssist("drawing_scad", { image_b64: (await imageB64(f, 1400)).b64, note: $("nt").value.trim() });
      if (!r.ok || !r.code) { $("out").innerHTML = `<p class="bad">${esc(r.summary || t("Non ho trovato un disegno quotato in questa immagine."))}</p>`; }
      else {
        const box = document.createElement("div");
        $("out").innerHTML = `<p>✨ ${esc(r.summary)}</p>${(r.assumptions || []).length ? `<p class="small">⚠️ ${T("Misure ipotizzate")}: ${esc(r.assumptions.join(" · "))}</p>` : ""}
          <details><summary>${T("Codice OpenSCAD")}</summary><pre style="white-space:pre-wrap" translate="no">${esc(r.code)}</pre></details>`;
        $("out").appendChild(box);
        await renderScad(box, r.code, {}, "da-disegno.stl");
      }
    } catch (e) { $("out").innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
    b.disabled = false;
  };
}

// ---------------------------------------------------------------- 71 · cerca disegnando la sagoma
export async function sketchSearch() {
  setTitle(t("Cerca disegnando"));
  if (requireAccount(t("Crea un account gratuito per usare l'AI."))) return;
  view().innerHTML = `${backBar(t("Cerca disegnando"), "#/cerca")}<div class="narrow">
    <p class="muted">${T("Disegna col dito o col mouse la forma dell'oggetto che cerchi.")}</p>
    <canvas id="cv" style="width:100%;aspect-ratio:1;background:#fff;border:1px solid #ccc;border-radius:12px;touch-action:none"></canvas>
    <div class="row"><button class="btn ghost" id="clr">${T("Cancella")}</button><button class="btn" id="go">🔎 ${T("Cerca")}</button></div><div id="out"></div></div>`;
  const cv = $("cv"), ctx = cv.getContext("2d");
  cv.width = 600; cv.height = 600;
  const white = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 600, 600); };
  white();
  let drawing = false, any = false;
  const at = (ev) => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) * 600 / r.width, (ev.clientY - r.top) * 600 / r.height]; };
  cv.onpointerdown = (ev) => { drawing = true; any = true; const [x, y] = at(ev); ctx.beginPath(); ctx.moveTo(x, y); cv.setPointerCapture(ev.pointerId); };
  cv.onpointermove = (ev) => { if (!drawing) return; const [x, y] = at(ev); ctx.lineTo(x, y); ctx.strokeStyle = "#111"; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.stroke(); };
  cv.onpointerup = () => (drawing = false);
  $("clr").onclick = () => { white(); any = false; $("out").innerHTML = ""; };
  $("go").onclick = async (ev) => {
    if (!any) return toast(t("Disegna prima la forma."));
    const b = ev.currentTarget; b.disabled = true;
    $("out").innerHTML = loading(t("L'AI guarda il disegno…"));
    try {
      const { aiAssist } = await import("../ai.js");
      const r = await aiAssist("sketch_search", { image_b64: cv.toDataURL("image/jpeg", 0.85).split(",")[1] });
      const words = [...new Set([...(r.keywords || []), ...(r.alternatives || [])].map((w) => String(w).trim()).filter(Boolean))].slice(0, 8);
      $("out").innerHTML = `<p>✨ ${esc(t("Sembra: {0}", r.object))}</p><div class="row wrap">${words.map((w) => `<a class="chip" href="#/cerca?q=${encodeURIComponent(w)}">${esc(w)}</a>`).join("")}</div>`;
    } catch (e) { $("out").innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
    b.disabled = false;
  };
}

// ---------------------------------------------------------------- 74 · errori dello slicer
export async function slicerExplain() {
  setTitle(t("Errori dello slicer"));
  if (requireAccount(t("Crea un account gratuito per usare l'AI."))) return;
  view().innerHTML = `${backBar(t("Errori dello slicer spiegati"), "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Incolla gli avvisi di Cura, PrusaSlicer, OrcaSlicer, Bambu Studio o Chitubox.")}</p>
    <textarea id="tx" rows="8" maxlength="3000" placeholder="${T("Es. Detected floating regions… / Empty layers detected…")}"></textarea>
    <button class="btn" id="go">${T("Spiegami")}</button><div id="out"></div></div>`;
  $("go").onclick = async (ev) => {
    const text = $("tx").value.trim();
    if (text.length < 5) return toast(t("Incolla gli avvisi dello slicer."));
    const b = ev.currentTarget; b.disabled = true;
    $("out").innerHTML = loading(t("Leggo…"));
    try {
      const { aiAssist } = await import("../ai.js");
      const r = await aiAssist("slicer_explain", { text });
      const ico = { info: "ℹ️", check: "⚠️", serious: "⛔" };
      $("out").innerHTML = (r.items || []).map((x) => `<div class="card"><p class="small muted" translate="no">${ico[x.severity] || "•"} ${esc(x.warning)}</p>
        <p><strong>${esc(x.meaning)}</strong></p><p>👉 ${esc(x.fix)}</p></div>`).join("") || `<p>${T("Nessun avviso da spiegare.")}</p>`;
    } catch (e) { $("out").innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
    b.disabled = false;
  };
}

// ---------------------------------------------------------------- 49 · timer lavaggio e post-cura
const RESINS = [
  ["standard", "Standard", 3, 3, 5], ["abs", "ABS-like / Tough", 4, 4, 10], ["water", "Lavabile in acqua", 2, 2, 6],
  ["flex", "Flessibile", 3, 3, 15], ["clear", "Trasparente", 2, 2, 3], ["castable", "Calcinabile", 5, 5, 20],
];
export function resinTimer() {
  setTitle(t("Timer resina"));
  view().innerHTML = `${backBar(t("Timer lavaggio e post-cura"), "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Tempi indicativi per pezzi piccoli e medi: segui sempre la scheda del produttore della resina.")}</p>
    <label>${T("Resina")}</label><select id="rs">${RESINS.map(([k, l]) => `<option value="${k}">${esc(t(l))}</option>`).join("")}</select>
    <div class="row wrap"><label>${T("Lavaggio 1 (min)")}<input id="w1" type="number" min="0" max="30"></label>
      <label>${T("Lavaggio 2 (min)")}<input id="w2" type="number" min="0" max="30"></label>
      <label>${T("Luce UV (min)")}<input id="uv" type="number" min="0" max="60"></label></div>
    <button class="btn" id="go">▶️ ${T("Avvia")}</button>
    <div class="card center" id="clock" hidden><p id="ph" class="big"></p><p id="tm" style="font-size:3rem;font-weight:700"></p>
      <button class="btn ghost" id="stop">${T("Ferma")}</button></div></div>`;
  const setR = () => { const r = RESINS.find((x) => x[0] === $("rs").value); $("w1").value = r[2]; $("w2").value = r[3]; $("uv").value = r[4]; };
  $("rs").onchange = setR; setR();
  let timer = null;
  const beep = () => { try { const c = new AudioContext(), o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start(); setTimeout(() => { o.stop(); c.close(); }, 600); } catch (_) {} navigator.vibrate?.([300, 150, 300]); };
  const say = (text) => { if (Notification?.permission === "granted") new Notification("PrintPrompt", { body: text }); };
  $("go").onclick = () => {
    Notification?.requestPermission?.().catch(() => {});
    const steps = [[t("Primo lavaggio"), +$("w1").value], [t("Secondo lavaggio (alcol pulito)"), +$("w2").value], [t("Asciuga il pezzo, poi luce UV"), 0], [t("Post-cura UV"), +$("uv").value]].filter((s) => s[1] > 0);
    let i = 0, end = 0;
    $("clock").hidden = false;
    const next = () => {
      if (i >= steps.length) { clearInterval(timer); $("ph").textContent = t("Fatto: il pezzo è pronto"); $("tm").textContent = "✅"; beep(); say(t("Fatto: il pezzo è pronto")); return; }
      $("ph").textContent = steps[i][0]; end = Date.now() + steps[i][1] * 60000;
    };
    next();
    clearInterval(timer);
    timer = setInterval(() => {
      const left = Math.max(0, end - Date.now());
      $("tm").textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
      if (left === 0) { beep(); say(t("{0}: finito", steps[i][0])); i++; next(); }
    }, 500);
    import("../core.js").then((c) => c.onLeave(() => clearInterval(timer)));
  };
  $("stop").onclick = () => { clearInterval(timer); $("clock").hidden = true; };
}

// ---------------------------------------------------------------- 41 · quale stampante comprare
export async function printerAdvice() {
  setTitle(t("Quale stampante comprare?"));
  view().innerHTML = `${backBar(t("Quale stampante comprare?"), "#/strumenti")}<div class="narrow">
    <p class="muted">${T("Rispondi a 4 domande: ti mostriamo i modelli del catalogo che fanno al caso tuo, prima quelli usati da più maker di PrintPrompt.")}</p>
    <label>${T("Cosa vuoi stampare?")}</label><select id="tech"><option value="FDM">${T("Oggetti utili, ricambi, prototipi (filamento)")}</option>
      <option value="Resina">${T("Miniature, gioielli, dettagli finissimi (resina)")}</option><option value="">${T("Non lo so ancora")}</option></select>
    <label>${T("Pezzo più grande che vuoi stampare (lato, mm)")}</label><select id="size"><option value="0">${T("Piccoli (fino a 15 cm)")}</option><option value="200">${T("Medi (20 cm)")}</option><option value="250">${T("Grandi (25 cm)")}</option><option value="300">${T("Molto grandi (30 cm e oltre)")}</option></select>
    <label class="check"><input type="checkbox" id="mc"> ${T("Voglio stampare a più colori")}</label>
    <label class="check"><input type="checkbox" id="enc"> ${T("Stamperò ABS, ASA o nylon (serve la stampante chiusa)")}</label>
    <button class="btn" id="go">${T("Mostrami i modelli")}</button><div class="list" id="out"></div>
    <p class="small muted">${T("Per diventare maker: scegli un modello diffuso (ricambi facili) e con il piatto almeno 220 mm.")}</p></div>`;
  $("go").onclick = async () => {
    $("out").innerHTML = loading();
    try {
      const rows = await rpc("printer_advice", { p_tech: $("tech").value || null, p_min_side: +$("size").value, p_multicolor: $("mc").checked, p_enclosed: $("enc").checked });
      $("out").innerHTML = rows.length ? rows.map((p) => `<a class="mrow" href="#/stampante/${encodeURIComponent(p.id)}"><span class="mrow-ico">🖨️</span>
        <span class="grow"><strong translate="no">${esc(p.brand + " " + p.model)}</strong><br><span class="small muted">${esc(`${p.technology} · ${num(p.build_x, 0)}×${num(p.build_y, 0)}×${num(p.build_z, 0)} mm · ${p.enclosure}`)}${p.multicolor ? " · " + esc(p.multicolor) : ""}
        ${p.makers_using ? " · " + esc(t("usata da {0} maker", p.makers_using)) : ""}</span></span><span class="muted">›</span></a>`).join("")
        : empty("🖨️", t("Nessun modello con tutte queste caratteristiche: togli un'opzione."));
    } catch (e) { $("out").innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
  };
}
