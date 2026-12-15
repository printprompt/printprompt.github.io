// @ts-check
// PrintPrompt web — migliorie 56: generatori di modelli 3D (funzioni pure, provate in strumenti/prova_gen56.mjs).
// 67 svuotamento per la resina · 68 viti e filettature · 69 ingranaggi · 70 cerniere e incastri · 71 formine
// 72 Braille · 73 QR in rilievo · 74 riempimento consigliato · 75 3MF con le impostazioni · 76 parti e colori
// Il codice OpenSCAD lo costruisce il motore già presente nel sito (scad.js).

const f2 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;

// ================================================================ 68 · filettature metriche ISO

/** Passo grosso ISO per i diametri da M3 a M20. */
export const METRIC = /** @type {Record<number, number>} */ ({ 3: 0.5, 4: 0.7, 5: 0.8, 6: 1, 8: 1.25, 10: 1.5, 12: 1.75, 14: 2, 16: 2, 18: 2.5, 20: 2.5 });
/** Chiave dell'esagono (mm) per dadi e teste ISO. */
export const HEX = /** @type {Record<number, number>} */ ({ 3: 5.5, 4: 7, 5: 8, 6: 10, 8: 13, 10: 16, 12: 18, 14: 21, 16: 24, 18: 27, 20: 30 });

/**
 * Sezione della filettatura perpendicolare all'asse: per ogni angolo il raggio del profilo ISO
 * (cresta piatta P/8, fondo piatto P/4, fianchi a 60°). Estrusa con la torsione giusta diventa l'elica.
 * @param {number} d diametro nominale
 * @param {number} pitch passo
 * @param {number} grow mm in più sul raggio (gioco per i fori e i dadi)
 * @param {number} steps punti sul giro
 * @returns {number[][]}
 */
export function threadSection(d, pitch, grow = 0, steps = 72) {
  const rMaj = d / 2 + grow, rMin = d / 2 - 0.5413 * pitch + grow;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const u = i / steps;   // frazione del passo
    let r;
    if (u < 0.125) r = rMaj;
    else if (u < 0.4375) r = rMaj - (rMaj - rMin) * ((u - 0.125) / 0.3125);
    else if (u < 0.6875) r = rMin;
    else r = rMin + (rMaj - rMin) * ((u - 0.6875) / 0.3125);
    const a = u * 2 * Math.PI;
    pts.push([f2(r * Math.cos(a)), f2(r * Math.sin(a))]);
  }
  return pts;
}

/**
 * Vite, dado o blocco con foro filettato.
 * @param {{kind?: "bolt"|"nut"|"hole", size?: number, length?: number, clearance?: number}} o
 */
export function threadScad({ kind = "bolt", size = 8, length = 20, clearance = 0.2 } = {}) {
  const P = METRIC[size] || 1.25, hex = HEX[size] || size * 1.6;
  const thread = (/** @type {number} */ grow, /** @type {number} */ h) =>
    `linear_extrude(height = ${h}, twist = ${f2(-360 * h / P)}, slices = ${Math.ceil(h / P * 24)}, convexity = 10) polygon(${JSON.stringify(threadSection(size, P, grow))});`;
  const hexPrism = (/** @type {number} */ h) => `cylinder(d = ${f2(hex / Math.cos(Math.PI / 6))}, h = ${h}, $fn = 6);`;
  if (kind === "nut") {
    const h = f2(size * 0.8);
    return `// Dado M${size} (passo ${P} mm, gioco ${clearance} mm) PrintPrompt
difference() { ${hexPrism(h)} translate([0, 0, -0.5]) ${thread(clearance, h + 1)} }
`;
  }
  if (kind === "hole") {
    const side = f2(size * 2.5);
    return `// Blocco con foro filettato M${size} (passo ${P} mm, gioco ${clearance} mm) PrintPrompt
difference() { translate([${-side / 2}, ${-side / 2}, 0]) cube([${side}, ${side}, ${length}]); translate([0, 0, -0.5]) ${thread(clearance, length + 1)} }
`;
  }
  const head = f2(size * 0.65);
  return `// Vite M${size} × ${length} (passo ${P} mm) PrintPrompt: stampala in piedi, testa sul piatto
${hexPrism(head)}
translate([0, 0, ${head}]) intersection() { ${thread(-clearance / 2, length)} cylinder(d1 = ${size}, d2 = ${f2(size - P)}, h = ${length}, $fn = 72); }
`;
}

// ================================================================ 69 · ingranaggi a evolvente

/**
 * Profilo 2D di un ingranaggio cilindrico a denti dritti (evolvente, angolo di pressione 20°).
 * @param {number} teeth numero di denti
 * @param {number} module modulo (mm)
 * @param {number} backlash gioco tra i denti (mm sulla circonferenza primitiva)
 * @returns {number[][]}
 */
export function gearProfile(teeth, module, backlash = 0.1) {
  const z = Math.max(6, Math.round(teeth)), m = Math.max(0.3, module);
  const alpha = 20 * Math.PI / 180;
  const r = m * z / 2, rb = r * Math.cos(alpha), ra = r + m, rf = Math.max(0.5, r - 1.25 * m);
  const inv = (/** @type {number} */ a) => Math.tan(a) - a;
  // metà dello spessore angolare del dente sulla circonferenza di base
  const half = Math.PI / (2 * z) + inv(alpha) - backlash / (2 * r);
  const flank = [];
  const r0 = Math.max(rb, rf), N = 8;
  for (let i = 0; i <= N; i++) {
    const R = r0 + (ra - r0) * i / N;
    flank.push([R, half - inv(Math.acos(Math.min(1, rb / R)))]);
  }
  const pts = [];
  const polar = (/** @type {number} */ R, /** @type {number} */ a) => pts.push([f2(R * Math.cos(a)), f2(R * Math.sin(a))]);
  for (let k = 0; k < z; k++) {
    const c = 2 * Math.PI * k / z;
    if (rf < rb) polar(rf, c - half);
    for (const [R, a] of flank) polar(R, c - a);
    for (let i = flank.length - 1; i >= 0; i--) polar(flank[i][0], c + flank[i][1]);
    if (rf < rb) polar(rf, c + half);
    // fondo tra un dente e l'altro
    const next = c + 2 * Math.PI / z;
    polar(rf, (c + half + next - half) / 2);
  }
  return pts;
}

/** @param {{teeth?: number, module?: number, thickness?: number, bore?: number, backlash?: number}} o */
export function gearScad({ teeth = 20, module = 1.5, thickness = 8, bore = 5, backlash = 0.1 } = {}) {
  const ra = module * teeth / 2 + module;
  return `// Ingranaggio PrintPrompt: ${teeth} denti, modulo ${module}, diametro esterno ${f2(ra * 2)} mm, foro ${bore} mm
difference() {
  linear_extrude(height = ${thickness}) polygon(${JSON.stringify(gearProfile(teeth, module, backlash))});
  ${bore > 0 ? `translate([0, 0, -1]) cylinder(d = ${bore}, h = ${thickness + 2}, $fn = 48);` : ""}
}
`;
}
/** Distanza tra i centri di due ingranaggi che lavorano insieme. */
export const gearDistance = (/** @type {number} */ z1, /** @type {number} */ z2, /** @type {number} */ m) => f2(m * (z1 + z2) / 2);

// ================================================================ 70 · cerniere e incastri a scatto

/** @param {{kind?: "hinge"|"snap", width?: number, clearance?: number}} o */
export function jointScad({ kind = "hinge", width = 30, clearance = 0.35 } = {}) {
  const c = clearance;
  if (kind === "snap") {
    return `// Incastro a scatto PrintPrompt (gioco ${c} mm): linguetta e sede. Stampa la linguetta coricata.
// Linguetta: lunga 14 mm, spessa 1.6 mm, dente da 1 mm
cube([${width}, 3, 10]);
translate([0, 0, 10]) cube([${width}, 1.6, 14]);
translate([0, 0, 22]) hull() { cube([${width}, 1.6, 2]); translate([0, -1, 0]) cube([${width}, 0.01, 0.6]); }
// Sede, accanto
translate([0, 12, 0]) difference() {
  cube([${width + 6}, 10, 16]);
  translate([3 - ${c}, 3 - ${c}, 4]) cube([${width + 2 * c}, ${1.6 + 2 * c}, 13]);
  translate([3 - ${c}, 3 - 1 - ${c}, 14]) cube([${width + 2 * c}, ${1 + 2 * c}, 1.2 + ${c}]);
}
`;
  }
  const kn = 5, d = 6, pin = 3, L = width, seg = f2(L / kn);
  return `// Cerniera stampata già montata PrintPrompt (gioco ${c} mm): due ali da ${L} mm, perno interno.
// Stampala così com'è, piatta: si muove appena staccata dal piatto.
$fn = 48;
module kn(first, grow) for (i = [0 : ${kn - 1}]) if ((i % 2 == 0) == first)
  translate([i * ${seg} + (i == 0 ? 0 : ${c / 2}) - grow, 0, 0]) rotate([0, 90, 0]) cylinder(d = ${d} + 2 * grow, h = ${f2(seg - c)} + 2 * grow);
translate([0, 0, ${d / 2}]) {
  // ala A con il perno
  difference() { translate([0, 1.5, ${-d / 2}]) cube([${L}, 22, 2]); kn(false, ${c}); }
  kn(true, 0);
  rotate([0, 90, 0]) cylinder(d = ${pin}, h = ${L});
  // ala B con i fori per il perno
  difference() {
    union() { difference() { translate([0, -23.5, ${-d / 2}]) cube([${L}, 22, 2]); kn(true, ${c}); } kn(false, 0); }
    rotate([0, 90, 0]) translate([0, 0, -1]) cylinder(d = ${pin + 2 * c}, h = ${L + 2});
  }
}
`;
}

// ================================================================ 71 · formine per biscotti

/**
 * Formina da una sagoma: da un SVG ("logo.svg") o da un disegno a mano (punti in mm).
 * @param {{width?: number, height?: number, wall?: number, points?: number[][] | null}} o
 */
export function cutterScad({ width = 70, height = 12, wall = 0.9, points = null } = {}) {
  const shape = points && points.length > 2
    ? `polygon(${JSON.stringify(points.map(([x, y]) => [f2(x), f2(y)]))});`
    : `resize([${width}, 0], auto = true) import("logo.svg", center = true);`;
  return `// Formina per biscotti PrintPrompt: lama da ${wall} mm, alta ${height} mm, bordo per le dita
module s() ${shape}
linear_extrude(${height}) difference() { offset(delta = ${wall}) s(); s(); }
linear_extrude(1.4) difference() { offset(r = 4) s(); offset(delta = -0.01) s(); }
`;
}

/**
 * Semplifica un tratto disegnato col dito (Ramer–Douglas–Peucker) e lo scala alla larghezza voluta.
 * @param {number[][]} pts punti in pixel
 * @param {number} width larghezza finale in mm
 */
export function sketchToMm(pts, width = 70) {
  if (pts.length < 3) return [];
  /** @param {number[][]} p @param {number} eps @returns {number[][]} */
  const rdp = (p, eps) => {
    if (p.length < 3) return p;
    const [ax, ay] = p[0], [bx, by] = p[p.length - 1];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    let iMax = 0, dMax = 0;
    for (let i = 1; i < p.length - 1; i++) {
      const dd = Math.abs((by - ay) * p[i][0] - (bx - ax) * p[i][1] + bx * ay - by * ax) / L;
      if (dd > dMax) { dMax = dd; iMax = i; }
    }
    return dMax > eps ? [...rdp(p.slice(0, iMax + 1), eps).slice(0, -1), ...rdp(p.slice(iMax), eps)] : [p[0], p[p.length - 1]];
  };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const simple = rdp(pts, w / 150);
  const k = width / w, x0 = Math.min(...xs), y1 = Math.max(...ys);
  return simple.map(([x, y]) => [(x - x0) * k, (y1 - y) * k]);   // y verso l'alto come in OpenSCAD
}

// ================================================================ 72 · Braille

// Punti 1–6 di ogni lettera (Braille italiano/inglese di base, grado 1)
const BR = /** @type {Record<string, number[]>} */ ({
  a: [1], b: [1, 2], c: [1, 4], d: [1, 4, 5], e: [1, 5], f: [1, 2, 4], g: [1, 2, 4, 5], h: [1, 2, 5], i: [2, 4], j: [2, 4, 5],
  k: [1, 3], l: [1, 2, 3], m: [1, 3, 4], n: [1, 3, 4, 5], o: [1, 3, 5], p: [1, 2, 3, 4], q: [1, 2, 3, 4, 5], r: [1, 2, 3, 5],
  s: [2, 3, 4], t: [2, 3, 4, 5], u: [1, 3, 6], v: [1, 2, 3, 6], w: [2, 4, 5, 6], x: [1, 3, 4, 6], y: [1, 3, 4, 5, 6], z: [1, 3, 5, 6],
  ".": [2, 5, 6], ",": [2], ";": [2, 3], ":": [2, 5], "?": [2, 6], "!": [2, 3, 5], "-": [3, 6], "'": [3], "/": [3, 4],
  "à": [1, 2, 3, 5, 6], "è": [2, 3, 4, 6], "é": [1, 2, 3, 4, 5, 6], "ì": [3, 4], "ò": [3, 4, 6], "ù": [2, 3, 4, 5, 6],
});
const NUMBER_SIGN = [3, 4, 5, 6], CAPITAL = [4, 6];

/**
 * Celle Braille (elenco di punti 1–6) per un testo: numeri col segno di numero, maiuscole col segno di maiuscola.
 * @param {string} text
 * @returns {number[][][]} righe di celle
 */
export function brailleCells(text) {
  return String(text || "").split(/\n/).slice(0, 6).map((line) => {
    const out = [];
    let inNumber = false;
    for (const ch of line.slice(0, 40)) {
      if (/[0-9]/.test(ch)) {
        if (!inNumber) out.push(NUMBER_SIGN);
        inNumber = true;
        out.push(BR["jabcdefghi"[Number(ch)]]);
        continue;
      }
      inNumber = false;
      if (ch === " ") { out.push([]); continue; }
      const low = ch.toLowerCase();
      if (!BR[low]) continue;
      if (low !== ch) out.push(CAPITAL);
      out.push(BR[low]);
    }
    return out;
  });
}

/**
 * Targhetta Braille con le misure standard: punto 1.5 mm alto 0.6, 2.5 mm tra i punti, 6.2 tra le celle, 10 tra le righe.
 * @param {{text?: string, thickness?: number, printed?: boolean}} o
 */
export function brailleScad({ text = "Ciao", thickness = 2, printed = true } = {}) {
  const rows = brailleCells(text);
  const cells = Math.max(1, ...rows.map((r) => r.length));
  const W = f2(cells * 6.2 + 8), H = f2(rows.length * 10 + 8);
  const dots = [];
  rows.forEach((row, ri) => row.forEach((cell, ci) => cell.forEach((p) => {
    const col = p > 3 ? 1 : 0, rr = (p - 1) % 3;
    dots.push([f2(4 + ci * 6.2 + col * 2.5 + 1.25), f2(H - 4 - ri * 10 - rr * 2.5 - 1.5)]);
  })));
  return `// Targhetta Braille PrintPrompt: "${String(text).replace(/[^\p{L}\p{N} .,!?-]/gu, "").slice(0, 60)}"
// Stampa con la targhetta piatta sul piatto, strato 0.12 mm o meno, per punti ben rotondi.
$fn = 24;
module dot() intersection() { translate([0, 0, -0.169]) sphere(r = 0.769); translate([-1, -1, 0]) cube([2, 2, 1]); }
cube([${W}, ${H}, ${thickness}]);
for (p = ${JSON.stringify(dots)}) translate([p[0], p[1], ${thickness}]) dot();
${printed ? `translate([4, 1.2, ${thickness}]) linear_extrude(0.4) text("${String(text).split("\n")[0].replace(/[^\p{L}\p{N} .,!?-]/gu, "").slice(0, 30)}", size = 2.4);` : ""}
`;
}

// ================================================================ 73 · QR in rilievo

/**
 * QR code in rilievo dalla matrice dei moduli (true = nero).
 * @param {boolean[][]} matrix
 * @param {{size?: number, base?: number, relief?: number, hole?: boolean}} o
 */
export function qrScad(matrix, { size = 60, base = 2, relief = 1, hole = true } = {}) {
  const n = matrix.length, q = 2, cell = size / (n + 2 * q);
  const runs = [];
  // righe di moduli neri uniti in rettangoli: meno pezzi per il motore
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!matrix[y][x]) { x++; continue; }
      const s = x;
      while (x < n && matrix[y][x]) x++;
      runs.push([f2((q + s) * cell), f2((q + n - 1 - y) * cell), f2((x - s) * cell)]);
    }
  }
  return `// QR in rilievo PrintPrompt (${n} × ${n} moduli da ${f2(cell)} mm). Cambia filamento a ${base} mm per il QR scuro su fondo chiaro.
difference() {
  cube([${f2(size)}, ${f2(size)}, ${base}]);
  ${hole ? `translate([${f2(size / 2)}, ${f2(size + 3)}, -1]) cylinder(d = 4, h = ${base + 2}, $fn = 32);` : ""}
}
${hole ? `translate([${f2(size / 2 - 6)}, ${f2(size)}, 0]) difference() { cube([12, 7, ${base}]); translate([6, 3.5, -1]) cylinder(d = 4, h = ${base + 2}, $fn = 32); }` : ""}
for (r = ${JSON.stringify(runs)}) translate([r[0], r[1], ${base}]) cube([r[2] + 0.01, ${f2(cell)} + 0.01, ${relief}]);
`;
}

/** Testo del QR per una rete Wi-Fi (formato standard letto da Android e iPhone). */
export function wifiText(/** @type {string} */ ssid, /** @type {string} */ password, security = "WPA") {
  const e = (/** @type {string} */ s) => String(s || "").replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:${password ? security : "nopass"};S:${e(ssid)};${password ? `P:${e(password)};` : ""};`;
}

// ================================================================ 74 · riempimento consigliato

/**
 * @param {"decor"|"spare"|"mech"|"outdoor"|"flex"} use
 * @param {string} material
 */
export function infillAdvice(use, material = "PLA") {
  const base = {
    decor:   { infill: 10, walls: 2, top: 4, pattern: "gyroid", why: "Si guarda e basta: poco riempimento, superficie curata." },
    spare:   { infill: 25, walls: 3, top: 5, pattern: "gyroid", why: "Un ricambio che deve durare: pareti in più contano più del riempimento." },
    mech:    { infill: 45, walls: 4, top: 6, pattern: "cubic", why: "Pezzo sotto sforzo (staffe, ingranaggi, ganci): pareti spesse e riempimento alto." },
    outdoor: { infill: 30, walls: 4, top: 6, pattern: "gyroid", why: "All'aperto: pareti spesse contro acqua e sole." },
    flex:    { infill: 15, walls: 2, top: 3, pattern: "gyroid", why: "Pezzo morbido (TPU): poco riempimento per restare flessibile." },
  }[use] || { infill: 20, walls: 3, top: 4, pattern: "gyroid", why: "" };
  const m = String(material || "").toUpperCase();
  const note = use === "outdoor" && m === "PLA" ? "Il PLA al sole si deforma: meglio PETG o ASA."
    : use === "mech" && m === "PLA" ? "Per i pezzi che scaldano o prendono colpi è meglio PETG, ASA o PA."
    : use === "flex" && m !== "TPU" ? "Per un pezzo morbido serve il TPU." : "";
  return { ...base, layer: use === "mech" ? 0.2 : use === "decor" ? 0.12 : 0.16, note };
}

// ================================================================ 75 + 76 · parti, colori e file 3MF

/**
 * Divide i triangoli in parti staccate (vertici in comune = stessa parte).
 * @param {Float32Array | number[]} pos 9 numeri per triangolo
 * @returns {Float32Array[]}
 */
export function splitParts(pos) {
  const nTri = Math.floor(pos.length / 9);
  const parent = new Int32Array(nTri).map((_, i) => i);
  const find = (/** @type {number} */ i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const seen = new Map();
  for (let t = 0; t < nTri; t++) {
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3;
      const key = `${Math.round(pos[o] * 1000)},${Math.round(pos[o + 1] * 1000)},${Math.round(pos[o + 2] * 1000)}`;
      const other = seen.get(key);
      if (other === undefined) seen.set(key, t);
      else { const a = find(t), b = find(other); if (a !== b) parent[a] = b; }
    }
  }
  const groups = new Map();
  for (let t = 0; t < nTri; t++) { const r = find(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
  return [...groups.values()].sort((a, b) => b.length - a.length).slice(0, 30).map((tris) => {
    const out = new Float32Array(tris.length * 9);
    tris.forEach((t, i) => out.set(Array.prototype.slice.call(pos, t * 9, t * 9 + 9), i * 9));
    return out;
  });
}

/** Costo dei cambi colore: (colori diversi - 1) × tariffa × quantità (come colors_extra56 nel database). */
export function colorsExtra(/** @type {string[]} */ colors, fee = 0.5, quantity = 1) {
  const n = new Set(colors.map((c) => String(c).toLowerCase())).size;
  return Math.round(Math.max(0, n - 1) * fee * Math.max(1, quantity) * 100) / 100;
}

/**
 * Contenuto di un file 3MF: un oggetto per parte, con colore e impostazioni per PrusaSlicer, Orca e Bambu Studio.
 * @param {{pos: Float32Array | number[], name?: string, color?: string}[]} parts
 * @param {{layer?: number, infill?: number, walls?: number, top?: number, material?: string, pattern?: string, bed?: number[]}} s
 * @returns {Record<string, Uint8Array>}
 */
export function threeMfFiles(parts, s = {}) {
  const enc = new TextEncoder();
  const esc = (/** @type {string} */ x) => String(x).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] || c);
  const bed = s.bed || [220, 220];
  // tutto appoggiato sul piatto e al centro
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) {
    minX = Math.min(minX, p.pos[i]); maxX = Math.max(maxX, p.pos[i]);
    minY = Math.min(minY, p.pos[i + 1]); maxY = Math.max(maxY, p.pos[i + 1]);
    minZ = Math.min(minZ, p.pos[i + 2]);
  }
  const dx = bed[0] / 2 - (minX + maxX) / 2, dy = bed[1] / 2 - (minY + maxY) / 2, dz = -minZ;
  const colors = parts.map((p) => /^#[0-9a-f]{6}$/i.test(p.color || "") ? String(p.color).toUpperCase() : "#FFFFFF");
  const objects = parts.map((p, i) => {
    const vmap = new Map(), verts = [], tris = [];
    for (let t = 0; t < p.pos.length; t += 9) {
      const idx = [0, 1, 2].map((k) => {
        const x = f2(p.pos[t + k * 3] + dx), y = f2(p.pos[t + k * 3 + 1] + dy), z = f2(p.pos[t + k * 3 + 2] + dz);
        const key = `${x},${y},${z}`;
        let v = vmap.get(key);
        if (v === undefined) { v = verts.length; vmap.set(key, v); verts.push(`<vertex x="${x}" y="${y}" z="${z}"/>`); }
        return v;
      });
      if (idx[0] !== idx[1] && idx[1] !== idx[2] && idx[0] !== idx[2]) tris.push(`<triangle v1="${idx[0]}" v2="${idx[1]}" v3="${idx[2]}"/>`);
    }
    return `<object id="${i + 2}" type="model" name="${esc(p.name || "parte " + (i + 1))}" pid="1" pindex="${i}"><mesh><vertices>${verts.join("")}</vertices><triangles>${tris.join("")}</triangles></mesh></object>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="it-IT" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Application">PrintPrompt</metadata>
<metadata name="Description">${esc(`Materiale ${s.material || "PLA"}, strato ${s.layer || 0.2} mm, riempimento ${s.infill ?? 20}%, pareti ${s.walls || 3}`)}</metadata>
<resources><basematerials id="1">${colors.map((c, i) => `<base name="${esc(parts[i].name || "parte " + (i + 1))}" displaycolor="${c}"/>`).join("")}</basematerials>
${objects.join("\n")}
</resources>
<build>${parts.map((_, i) => `<item objectid="${i + 2}"/>`).join("")}</build>
</model>`;
  // PrusaSlicer legge Metadata/Slic3r_PE.config; Orca e Bambu Studio importano le stesse chiavi principali
  const cfg = [
    `; generato da PrintPrompt`,
    `; layer_height = ${s.layer || 0.2}`,
    `; fill_density = ${s.infill ?? 20}%`,
    `; fill_pattern = ${s.pattern || "gyroid"}`,
    `; perimeters = ${s.walls || 3}`,
    `; top_solid_layers = ${s.top || 4}`,
    `; bottom_solid_layers = ${Math.max(3, (s.top || 4) - 1)}`,
    `; filament_type = ${s.material || "PLA"}`,
    `; extruder_colour = ${colors.join(";")}`,
  ].join("\n") + "\n";
  const objCfg = `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${parts.map((_, i) =>
    `<object id="${i + 2}" instances_count="1"><metadata type="object" key="extruder" value="${Math.min(i, 15) + 1}"/></object>`).join("\n")}\n</config>\n`;
  return {
    "[Content_Types].xml": enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/plain"/></Types>`),
    "_rels/.rels": enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    "3D/3dmodel.model": enc.encode(model),
    "Metadata/Slic3r_PE.config": enc.encode(cfg),
    "Metadata/Slic3r_PE_model.config": enc.encode(objCfg),
  };
}

// ================================================================ 67 · svuotamento per la resina

/**
 * Pezzo cavo con pareti di circa "wall" mm e fori di drenaggio sul fondo.
 * La parte interna è il pezzo rimpicciolito verso il suo centro: va bene per forme piene e tondeggianti;
 * per pezzi sottili o a forma di C le pareti vengono irregolari (lo dice la pagina).
 * @param {{x: number, y: number, z: number, cx: number, cy: number, cz: number}} box misure e centro del pezzo
 * @param {{wall?: number, holes?: number, holeD?: number}} o
 */
export function hollowScad(box, { wall = 2, holes = 2, holeD = 3 } = {}) {
  const k = (/** @type {number} */ s) => f2(Math.max(0.05, (s - 2 * wall) / s));
  const zMin = box.cz - box.z / 2;
  const hs = [];
  for (let i = 0; i < holes; i++) {
    const a = (2 * Math.PI * i) / Math.max(holes, 1);
    hs.push([f2(box.cx + Math.cos(a) * box.x * 0.18), f2(box.cy + Math.sin(a) * box.y * 0.18)]);
  }
  return `// Pezzo svuotato per la resina PrintPrompt: pareti ≈ ${wall} mm, ${holes} fori da ${holeD} mm sul fondo
difference() {
  import("model.stl");
  translate([${f2(box.cx)}, ${f2(box.cy)}, ${f2(box.cz)}]) scale([${k(box.x)}, ${k(box.y)}, ${k(box.z)}]) translate([${f2(-box.cx)}, ${f2(-box.cy)}, ${f2(-box.cz)}]) import("model.stl");
  for (h = ${JSON.stringify(hs)}) translate([h[0], h[1], ${f2(zMin - 1)}]) cylinder(d = ${holeD}, h = ${f2(wall + 2)}, $fn = 24);
}
`;
}

/** Resina risparmiata (ml) svuotando un pezzo di volume v cm³ con le stesse proporzioni. */
export function hollowSaving(/** @type {{x: number, y: number, z: number}} */ box, /** @type {number} */ volumeCm3, wall = 2) {
  const k = [box.x, box.y, box.z].reduce((p, s) => p * Math.max(0, (s - 2 * wall) / s), 1);
  return Math.round(volumeCm3 * k * 10) / 10;
}
