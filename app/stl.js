// PrintPrompt web — file STL: lettura, misure, controlli, riparazione, orientamento e anteprima 3D.
// Gli stessi controlli che l'app fa sul telefono (StlUi, FileCheck, StlRepair, FileInsight). Tutto nel browser.
import { readStl } from "./slicer.js";
import { needsConversion, toTriangles, formatLabel } from "./formats.js";
import { t, locale } from "./i18n.js";

export const UNITS = { mm: 1, cm: 10, in: 25.4 };
export const UNIT_LABEL = { mm: "millimetri", cm: "centimetri", in: "pollici" };

/** Analizza un STL: misure (mm), volume (cm³), triangoli, bordi aperti, sbalzi. */
export function analyze(pos) {
  const n = pos.length / 9;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity, vol = 0, area = 0, over = 0, base = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], bx = pos[i + 3], by = pos[i + 4], bz = pos[i + 5], cx = pos[i + 6], cy = pos[i + 7], cz = pos[i + 8];
    minX = Math.min(minX, ax, bx, cx); maxX = Math.max(maxX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy); maxY = Math.max(maxY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz); maxZ = Math.max(maxZ, az, bz, cz);
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const a2 = Math.hypot(nx, ny, nz);
    area += a2 / 2;
    if (a2 > 0) {
      const cos = nz / a2;   // normale verso il basso: sbalzo
      const low = Math.min(az, bz, cz);
      if (cos < -0.7071 && low > minZ + 0.2) over += a2 / 2;
      if (cos < -0.99 && Math.max(az, bz, cz) < minZ + 0.2) base += a2 / 2;
    }
  }
  return {
    triangles: n, x: maxX - minX, y: maxY - minY, z: maxZ - minZ, min: [minX, minY, minZ], max: [maxX, maxY, maxZ],
    cm3: Math.abs(vol) / 1000, areaMm2: area, overhangPct: area ? (over / area) * 100 : 0, baseMm2: base,
    open: openEdges(pos) > 0, openEdges: openEdges(pos),
  };
}

// Spigoli usati da un solo triangolo = buchi nella superficie
function edgeKey(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
function vertexIds(pos) {
  const map = new Map(), ids = new Uint32Array(pos.length / 3);
  let next = 0;
  for (let v = 0; v < ids.length; v++) {
    const k = pos[v * 3].toFixed(4) + "," + pos[v * 3 + 1].toFixed(4) + "," + pos[v * 3 + 2].toFixed(4);
    let id = map.get(k);
    if (id === undefined) { id = next++; map.set(k, id); }
    ids[v] = id;
  }
  return { ids, count: next };
}
function openEdges(pos) {
  if (pos.length / 9 > 600000) return 0;   // file enormi: salto il controllo
  const { ids } = vertexIds(pos);
  const count = new Map();
  for (let t = 0; t < ids.length; t += 3) for (const [a, b] of [[ids[t], ids[t + 1]], [ids[t + 1], ids[t + 2]], [ids[t + 2], ids[t]]]) {
    if (a === b) continue;
    const k = edgeKey(a, b);
    count.set(k, (count.get(k) || 0) + 1);
  }
  let open = 0;
  for (const c of count.values()) if (c === 1) open++;
  return open;
}

/**
 * Prova a riparare: toglie i triangoli schiacciati e doppi, gira le facce al contrario,
 * chiude i buchi semplici (a ventaglio). Restituisce { pos, closed, failed, removed, flipped }.
 */
export function repair(pos) {
  const { ids } = vertexIds(pos);
  const coords = [];
  for (let v = 0; v < ids.length; v++) coords[ids[v]] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  let tris = [];
  const seen = new Set();
  let removed = 0;
  for (let t = 0; t < ids.length; t += 3) {
    const a = ids[t], b = ids[t + 1], c = ids[t + 2];
    if (a === b || b === c || a === c) { removed++; continue; }
    const k = [a, b, c].sort((x, y) => x - y).join(",");
    if (seen.has(k)) { removed++; continue; }
    seen.add(k);
    tris.push([a, b, c]);
  }
  // orientamento coerente: due triangoli vicini devono percorrere lo spigolo comune in versi opposti
  const edgeTris = new Map();
  tris.forEach((tr, i) => { for (let e = 0; e < 3; e++) { const k = edgeKey(tr[e], tr[(e + 1) % 3]); (edgeTris.get(k) || edgeTris.set(k, []).get(k)).push(i); } });
  const done = new Uint8Array(tris.length);
  let flipped = 0;
  for (let s = 0; s < tris.length; s++) {
    if (done[s]) continue;
    done[s] = 1;
    const stack = [s];
    while (stack.length) {
      const i = stack.pop(), tr = tris[i];
      for (let e = 0; e < 3; e++) {
        const a = tr[e], b = tr[(e + 1) % 3];
        for (const j of edgeTris.get(edgeKey(a, b)) || []) {
          if (j === i || done[j]) continue;
          const o = tris[j];
          const same = (o[0] === a && o[1] === b) || (o[1] === a && o[2] === b) || (o[2] === a && o[0] === b);
          if (same) { o.reverse(); flipped++; }
          done[j] = 1;
          stack.push(j);
        }
      }
    }
  }
  // buchi: spigoli di bordo concatenati in anelli
  const boundary = new Map();
  const cnt = new Map();
  for (const tr of tris) for (let e = 0; e < 3; e++) { const k = edgeKey(tr[e], tr[(e + 1) % 3]); cnt.set(k, (cnt.get(k) || 0) + 1); }
  for (const tr of tris) for (let e = 0; e < 3; e++) {
    const a = tr[e], b = tr[(e + 1) % 3];
    if (cnt.get(edgeKey(a, b)) === 1) boundary.set(b, a);   // percorso al contrario: il tappo ha il verso giusto
  }
  let closed = 0, failed = 0;
  const used = new Set();
  for (const start of boundary.keys()) {
    if (used.has(start)) continue;
    const loop = [start];
    used.add(start);
    let cur = boundary.get(start), guard = 0;
    while (cur !== undefined && cur !== start && guard++ < 5000) {
      if (used.has(cur)) { cur = undefined; break; }
      loop.push(cur); used.add(cur);
      cur = boundary.get(cur);
    }
    if (cur !== start || loop.length < 3 || loop.length > 400) { failed++; continue; }
    for (let i = 1; i < loop.length - 1; i++) tris.push([loop[0], loop[i], loop[i + 1]]);
    closed++;
  }
  // se le facce guardano tutte verso l'interno (volume negativo) le giro tutte
  let signed = 0;
  for (const [a, b, c] of tris) { const A = coords[a], B = coords[b], C = coords[c]; signed += A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]); }
  if (signed < 0) { tris.forEach((tr) => tr.reverse()); flipped = tris.length - flipped; }
  const out = new Float32Array(tris.length * 9);
  tris.forEach((tr, i) => tr.forEach((id, k) => { out[i * 9 + k * 3] = coords[id][0]; out[i * 9 + k * 3 + 1] = coords[id][1]; out[i * 9 + k * 3 + 2] = coords[id][2]; }));
  return { pos: out, closed, failed, removed, flipped: Math.min(flipped, tris.length - flipped) };
}

/** Le 6 orientazioni "appoggiato su un lato": quella con meno sbalzi (a parità, più bassa). */
export function bestOrientation(pos) {
  const rots = [
    (x, y, z) => [x, y, z], (x, y, z) => [x, -y, -z], (x, y, z) => [x, -z, y],
    (x, y, z) => [x, z, -y], (x, y, z) => [-z, y, x], (x, y, z) => [z, y, -x],
  ];
  const score = (a) => a.overhangPct * 2 + (a.z / Math.max(1, a.x, a.y)) * 5 - Math.min(20, a.baseMm2 / 100);
  let best = null;
  rots.forEach((r, i) => {
    const p = rotate(pos, r);
    const a = analyze(p);
    const s = score(a);
    if (!best || s < best.s - 0.5) best = { i, s, a, pos: p };
  });
  return best;
}
export function rotate(pos, f) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { const r = f(pos[i], pos[i + 1], pos[i + 2]); out[i] = r[0]; out[i + 1] = r[1]; out[i + 2] = r[2]; }
  return out;
}
/** Difficoltà da 1 (facile) a 5 (difficile), come nell'app. */
export function difficulty(a) {
  let d = 1;
  if (a.overhangPct > 5) d++;
  if (a.overhangPct > 20) d++;
  if (a.z > 150 || a.triangles > 400000) d++;
  if (Math.min(a.x, a.y, a.z) < 2 || a.open) d++;
  return Math.min(5, d);
}

/** Scrive un STL binario (per mandare al maker il file riparato o girato). */
export function writeStl(pos, name = "PrintPrompt") {
  const n = pos.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
  const head = new TextEncoder().encode(String(name).slice(0, 79));
  new Uint8Array(buf, 0, head.length).set(head);
  dv.setUint32(80, n, true);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50, p = i * 9;
    const ux = pos[p + 3] - pos[p], uy = pos[p + 4] - pos[p + 1], uz = pos[p + 5] - pos[p + 2];
    const vx = pos[p + 6] - pos[p], vy = pos[p + 7] - pos[p + 1], vz = pos[p + 8] - pos[p + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, pos[p + k], true);
  }
  return new Blob([buf], { type: "model/stl" });
}

/** Legge un file scelto dall'utente: STL, oppure 3MF, OBJ, STEP e IGES convertiti in STL (108). */
export async function loadStlFile(file) {
  if (needsConversion(file.name)) {
    const { pos, parts } = await toTriangles(file);
    const base = file.name.replace(/\.[^.]+$/, "").slice(0, 60) || "modello";
    const stl = new File([writeStl(pos, base)], base + ".stl", { type: "model/stl" });
    return { name: stl.name, size: stl.size, buf: null, pos, info: analyze(pos), file: stl, original: file, parts, from: formatLabel(file.name) };
  }
  if (!/\.stl$/i.test(file.name)) throw new Error("PP: " + t("Scegli un file STL, 3MF, OBJ o STEP."));
  const buf = await file.arrayBuffer();
  const pos = readStl(buf);
  return { name: file.name, size: file.size, buf, pos, info: analyze(pos) };
}

/** Controlli sul file per una stampante (FileCheckCard): problemi bloccanti e avvisi. */
export function checks(info, scale, model) {
  const out = [];
  const x = info.x * scale, y = info.y * scale, z = info.z * scale;
  if (model?.build_x) {
    const dims = [x, y, z].sort((a, b) => b - a), bed = [model.build_x, model.build_y, model.build_z].sort((a, b) => b - a);
    if (dims[0] > bed[0] || dims[1] > bed[1] || dims[2] > bed[2]) out.push({ block: true, text: t("Non entra: il pezzo misura {0}, il piano è {1}. Riduci la scala o dividilo in parti.", size(x, y, z), size(model.build_x, model.build_y, model.build_z)) });
  }
  if (Math.min(x, y, z) < 0.4) out.push({ block: true, text: t("Una misura è sotto 0,4 mm: troppo sottile per essere stampata.") });
  else if (Math.max(x, y, z) < 5) out.push({ text: t("Il pezzo è molto piccolo: se il file è in centimetri o pollici, cambia l'unità qui sotto.") });
  if (info.open) out.push({ text: t("Il modello sembra aperto (ha dei buchi): volume e prezzo potrebbero essere imprecisi. Conviene ripararlo prima di stamparlo.") });
  if (info.overhangPct > 20) out.push({ text: t("Servono supporti: {0}% della superficie sporge oltre 45°.", Math.round(info.overhangPct)) });
  return out;
}
export const size = (x, y, z) => `${fmt(x)} × ${fmt(y)} × ${fmt(z)} mm`;
const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString(locale(), { maximumFractionDigits: 1 });

/**
 * Anteprima 3D su un <canvas>: trascina per ruotare (come nell'app). Nessuna libreria esterna.
 * Restituisce { set(pos), destroy() }.
 */
// 89: anteprima del colore scelto (parole italiane/inglesi o #rrggbb) e della finitura
const COLOR_WORDS = [
  [/nero|black/, [40, 40, 44]], [/bianc|white|avorio|ivory/, [235, 235, 230]], [/ross|red/, [200, 40, 40]], [/blu|blue|navy/, [40, 80, 200]],
  [/azzurr|celest|light blue|sky/, [110, 170, 230]], [/verd|green/, [50, 150, 70]], [/giall|yellow/, [235, 200, 40]], [/arancio|orange/, [240, 130, 30]],
  [/grigi|grey|gray|antracite/, [130, 130, 135]], [/argent|silver/, [190, 192, 198]], [/oro|gold|dorat/, [212, 175, 55]], [/rosa|pink/, [240, 150, 180]],
  [/viola|purple|lilla/, [130, 70, 170]], [/marron|brown|legno|wood/, [140, 95, 55]], [/trasparent|clear|natural/, [215, 225, 230]], [/bronz|rame|copper/, [184, 115, 51]],
];
export function colorOf(text) {
  const s = String(text || "").toLowerCase();
  const hex = s.match(/#([0-9a-f]{6})\b/);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  for (const [re, rgb] of COLOR_WORDS) if (re.test(s)) return rgb;
  return null;
}
export function viewer(canvas) {
  const ctx = canvas.getContext("2d");
  let tris = null, rotY = -0.6, rotX = 0.5, drag = null, raf = 0, color = null, shine = 0;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  function resize() { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; draw(); }
  function set(pos) {
    const n = pos.length / 9, step = Math.max(1, Math.ceil(n / 40000));   // al massimo 40.000 triangoli disegnati
    const a = analyze(pos), cx = (a.min[0] + a.max[0]) / 2, cy = (a.min[1] + a.max[1]) / 2, cz = (a.min[2] + a.max[2]) / 2;
    const r = Math.max(a.x, a.y, a.z) / 2 || 1;
    const list = [];
    for (let i = 0; i < n; i += step) {
      const p = i * 9, v = [];
      for (let k = 0; k < 9; k += 3) v.push([(pos[p + k] - cx) / r, (pos[p + k + 1] - cy) / r, (pos[p + k + 2] - cz) / r]);
      list.push(v);
    }
    tris = list;
    draw();
  }
  function draw() {
    if (!tris) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const w = canvas.width, h = canvas.height, s = Math.min(w, h) * 0.38;
      ctx.clearRect(0, 0, w, h);
      const cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
      const proj = (p) => { // z in su: ruoto attorno a z (rotY) poi inclino (rotX)
        const x1 = p[0] * cy - p[1] * sy, y1 = p[0] * sy + p[1] * cy, z1 = p[2];
        return [x1, y1 * cx - z1 * sx, y1 * sx + z1 * cx];
      };
      const faces = [];
      for (const tr of tris) {
        const a = proj(tr[0]), b = proj(tr[1]), c = proj(tr[2]);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
        const light = Math.max(0.15, Math.abs((nx * 0.3 - ny * 0.8 + nz * 0.5) / l));
        const spec = shine ? Math.pow(Math.max(0, Math.abs((nx * 0.2 - ny * 0.9 + nz * 0.4) / l)), 24) * shine : 0;
        faces.push([a, b, c, (a[1] + b[1] + c[1]) / 3, light, spec]);
      }
      faces.sort((p, q) => q[3] - p[3]);
      const dark = matchMedia("(prefers-color-scheme: dark)").matches || document.documentElement.dataset.theme === "dark";
      for (const [a, b, c, , l, sp] of faces) {
        if (color) {
          const k = 0.35 + l * 0.75, ch = (v) => Math.min(255, Math.round(v * k + (sp || 0) * 255));
          ctx.fillStyle = `rgb(${ch(color[0])},${ch(color[1])},${ch(color[2])})`;
        } else {
          const g = Math.round((dark ? 90 : 60) + l * 150);
          ctx.fillStyle = `rgb(${g},${g},${Math.min(255, g + 12)})`;
        }
        ctx.beginPath();
        ctx.moveTo(w / 2 + a[0] * s, h / 2 - a[2] * s);
        ctx.lineTo(w / 2 + b[0] * s, h / 2 - b[2] * s);
        ctx.lineTo(w / 2 + c[0] * s, h / 2 - c[2] * s);
        ctx.closePath();
        ctx.fill();
      }
    });
  }
  const down = (e) => { drag = [e.clientX, e.clientY, rotY, rotX]; canvas.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (!drag) return; rotY = drag[2] + (e.clientX - drag[0]) / 120; rotX = Math.max(-1.4, Math.min(1.4, drag[3] + (e.clientY - drag[1]) / 120)); draw(); };
  const up = () => (drag = null);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.style.touchAction = "none";
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  /** Colore e finitura dal testo del cliente ("rosso lucido", "silk gold", "#33aa55"). */
  function setColor(text) {
    color = colorOf(text);
    const s = String(text || "").toLowerCase();
    shine = /lucid|gloss|silk|seta|metall/.test(s) ? 0.55 : /opac|matt/.test(s) ? 0 : 0.15;
    draw();
  }
  return { set, setColor, destroy() { ro.disconnect(); cancelAnimationFrame(raf); } };
}
