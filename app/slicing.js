// PrintPrompt — 103 · Slicing automatico (lo stesso file gira nel sito e, dentro una WebView, nell'app).
// Taglia il modello a strati come uno slicer: per ogni strato calcola contorno e area piena, pareti, pelle sopra e
// sotto, riempimento e supporti sotto gli sbalzi. Dai volumi estrusi ricava tempo (con il flusso della stampante
// del catalogo) e filamento. Restituisce anche gli strati per l'anteprima (104). Nessuna libreria esterna.

export const SLICE_DEFAULTS = {
  tech: "FDM", layer: 0.2, lineWidth: 0.42, walls: 2, topMm: 1.0, bottomMm: 0.8, infill: 0.15, overlap: 1.05,
  flow: 8, density: 1.24, supports: true, supportAngle: 45, supportDensity: 0.15, minLayerTime: 6,
  zSpeed: 40, resinSupport: 0.1, filamentDiameter: 1.75, previewSegments: 1_500_000,
};

/**
 * pos: Float32Array con 9 numeri per triangolo (mm). opts: vedi SLICE_DEFAULTS.
 * Restituisce { stats, layers } dove layers = [{ z, segs: Float32Array (x1,y1,x2,y2…), sup: Uint32Array (celle) }].
 */
export function slice(pos, options = {}, onProgress = () => {}) {
  const o = { ...SLICE_DEFAULTS, ...options };
  const h = Math.max(0.025, Math.min(1, +o.layer || 0.2)), lw = Math.max(0.2, +o.lineWidth || 0.42);
  const nTri = (pos.length / 9) | 0;
  if (!nTri) throw new Error("empty");
  // ---- misure e appoggio sul piatto (z minima = 0)
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const H = maxZ - minZ, W = maxX - minX, D = maxY - minY;
  const N = Math.max(1, Math.ceil(H / h - 1e-9));
  // ---- triangoli ordinati per altezza minima (per il taglio a scorrimento)
  const tz0 = new Float32Array(nTri), tz1 = new Float32Array(nTri), order = new Uint32Array(nTri);
  const down = new Uint8Array(nTri);   // triangoli rivolti verso il basso oltre l'angolo: servono supporti
  const lim = -Math.sin(((90 - (+o.supportAngle || 45)) * Math.PI) / 180);
  for (let t = 0; t < nTri; t++) {
    const p = t * 9, a = pos[p + 2] - minZ, b = pos[p + 5] - minZ, c = pos[p + 8] - minZ;
    tz0[t] = Math.min(a, b, c); tz1[t] = Math.max(a, b, c); order[t] = t;
    const ux = pos[p + 3] - pos[p], uy = pos[p + 4] - pos[p + 1], uz = pos[p + 5] - pos[p + 2];
    const vx = pos[p + 6] - pos[p], vy = pos[p + 7] - pos[p + 1], vz = pos[p + 8] - pos[p + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l > 0 && nz / l < lim && tz0[t] > h * 0.75) down[t] = 1;
  }
  order.sort((a, b) => tz0[a] - tz0[b]);
  // ---- griglia per pelle (sopra/sotto) e supporti
  const cell = Math.max(0.5, Math.max(W, D) / 220), GX = Math.max(1, Math.ceil(W / cell) + 1), GY = Math.max(1, Math.ceil(D / cell) + 1);
  const words = Math.ceil((GX * GY) / 32);
  const occ = new Array(N);
  // ---- 1) taglio: segmenti orientati (contorno esterno antiorario, buchi orari) e area con il segno
  const layers = new Array(N), area = new Float64Array(N), perim = new Float64Array(N);
  let active = [], next = 0, totalSegs = 0;
  for (let k = 0; k < N; k++) {
    const z = Math.min(H - 1e-4, (k + 0.5) * h) + 1e-7;
    while (next < nTri && tz0[order[next]] <= z) active.push(order[next++]);
    active = active.filter((t) => tz1[t] > z);
    const segs = [];
    let A = 0, P = 0;
    for (const t of active) {
      const p = t * 9;
      const ax = pos[p], ay = pos[p + 1], az = pos[p + 2] - minZ, bx = pos[p + 3], by = pos[p + 4], bz = pos[p + 5] - minZ, cx = pos[p + 6], cy = pos[p + 7], cz = pos[p + 8] - minZ;
      const pts = [];
      const cut = (x1, y1, z1, x2, y2, z2) => { if ((z1 <= z) !== (z2 <= z)) { const f = (z - z1) / (z2 - z1); pts.push(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f); } };
      cut(ax, ay, az, bx, by, bz); cut(bx, by, bz, cx, cy, cz); cut(cx, cy, cz, ax, ay, az);
      if (pts.length !== 4) continue;
      // verso del segmento: la normale del triangolo deve stare a destra (contorni pieni antiorari)
      const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      let x1 = pts[0] - minX, y1 = pts[1] - minY, x2 = pts[2] - minX, y2 = pts[3] - minY;
      if (nx * (y2 - y1) - ny * (x2 - x1) < 0) { const tx = x1, ty = y1; x1 = x2; y1 = y2; x2 = tx; y2 = ty; }
      segs.push(x1, y1, x2, y2);
      A += (x1 * y2 - x2 * y1) / 2;
      P += Math.hypot(x2 - x1, y2 - y1);
    }
    area[k] = A; perim[k] = P;
    const s = new Float32Array(segs);
    layers[k] = { z: +(Math.min(H, (k + 1) * h)).toFixed(3), segs: s, sup: null };
    totalSegs += s.length / 4;
    occ[k] = raster(s, cell, GX, GY, words);
    if (k % 20 === 0) onProgress(0.6 * (k / N));
  }
  const flip = area.reduce((a, b) => a + b, 0) < 0 ? -1 : 1;   // normali al contrario: si gira tutto
  // ---- 2) supporti: celle sotto gli sbalzi, dal pezzo (o dal piatto) fino allo sbalzo
  const supCells = Array.from({ length: N }, () => []);
  let supVolume = 0;
  if (o.supports && o.tech !== "Resina") {
    const top = new Map();   // cella → strati in cui comincia uno sbalzo
    for (let t = 0; t < nTri; t++) {
      if (!down[t]) continue;
      const p = t * 9;
      const x = [pos[p] - minX, pos[p + 3] - minX, pos[p + 6] - minX], y = [pos[p + 1] - minY, pos[p + 4] - minY, pos[p + 7] - minY], zz = [pos[p + 2] - minZ, pos[p + 5] - minZ, pos[p + 8] - minZ];
      const i0 = Math.max(0, Math.floor(Math.min(...x) / cell)), i1 = Math.min(GX - 1, Math.floor(Math.max(...x) / cell));
      const j0 = Math.max(0, Math.floor(Math.min(...y) / cell)), j1 = Math.min(GY - 1, Math.floor(Math.max(...y) / cell));
      const det = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
      if (Math.abs(det) < 1e-12) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = (i + 0.5) * cell, py = (j + 0.5) * cell;
        const l1 = ((y[1] - y[2]) * (px - x[2]) + (x[2] - x[1]) * (py - y[2])) / det, l2 = ((y[2] - y[0]) * (px - x[2]) + (x[0] - x[2]) * (py - y[2])) / det, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const k = Math.floor((l1 * zz[0] + l2 * zz[1] + l3 * zz[2]) / h);
        if (k <= 0) continue;
        const key = j * GX + i;
        const list = top.get(key);
        if (!list) top.set(key, [k]); else if (!list.includes(k)) list.push(k);
      }
    }
    for (const [key, list] of top) {
      const w = key >>> 5, bit = 1 << (key & 31);
      for (const k0 of list) {
        let k = k0 - 1;
        while (k >= 0 && !(occ[k][w] & bit)) { supCells[k].push(key); k--; }
        supVolume += (k0 - 1 - k) * cell * cell * h;
      }
    }
    for (let k = 0; k < N; k++) layers[k].sup = new Uint32Array(supCells[k]);
  }
  onProgress(0.75);
  // ---- 3) per ogni strato: pareti, pelle sopra/sotto, riempimento
  const topN = Math.max(1, Math.round(o.topMm / h)), botN = Math.max(1, Math.round(o.bottomMm / h));
  const tmp = new Uint32Array(words);
  let vWall = 0, vSkin = 0, vInfill = 0, vSup = 0, time = 0;
  const flow = Math.max(0.5, +o.flow || 8), lineArea = lw * h;
  for (let k = 0; k < N; k++) {
    const A = Math.max(0, area[k] * flip), P = perim[k];
    const wallA = Math.min(A, o.walls * P * lw);
    const inner = A - wallA;
    // celle "coperte" sopra e sotto per topN/botN strati: il resto dell'interno è pelle piena
    let skinCells = 0, allCells = 0;
    for (let w = 0; w < words; w++) {
      const me = occ[k][w];
      if (!me) continue;
      let up = me, dn = me;
      for (let d = 1; d <= topN; d++) up &= k + d < N ? occ[k + d][w] : 0;
      for (let d = 1; d <= botN; d++) dn &= k - d >= 0 ? occ[k - d][w] : 0;
      tmp[w] = me & ~(up & dn);
      skinCells += popcount(tmp[w]); allCells += popcount(me);
    }
    const skinA = allCells ? inner * (skinCells / allCells) : inner;
    const sparseA = Math.max(0, inner - skinA);
    const lWall = wallA / lw, lSkin = skinA / lw, lInf = (sparseA * Math.min(1, Math.max(0, o.infill))) / lw;
    const lSup = ((layers[k].sup?.length || 0) * cell * cell * o.supportDensity) / lw;
    const v = (lWall + lSkin + lInf + lSup) * lineArea;
    vWall += lWall * lineArea; vSkin += lSkin * lineArea; vInfill += lInf * lineArea; vSup += lSup * lineArea;
    // tempo dello strato: pareti più lente, primo strato a metà velocità, tempo minimo per raffreddare
    let tl = (lWall * lineArea) / (flow * 0.8) + ((lSkin + lInf + lSup) * lineArea) / (flow * 1.1) + 1.2;
    if (k === 0) tl *= 2;
    if (v > 0) tl = Math.max(tl, o.minLayerTime);
    time += tl;
    if (k % 50 === 0) onProgress(0.75 + 0.25 * (k / N));
  }
  let stats;
  const netVol = Math.abs(area.reduce((a, b) => a + b, 0)) * h;   // mm³ del pezzo pieno
  if (o.tech === "Resina") {
    const vol = netVol * (1 + o.resinSupport);
    stats = { layers: N, height: H, minutes: (H / Math.max(1, +o.zSpeed || 40)) * 60 + 6, grams: (vol / 1000) * o.density, solidCm3: netVol / 1000, resin: true };
  } else {
    const vol = (vWall + vSkin + vInfill + vSup) * o.overlap;   // sovrapposizioni, primo strato più largo, linea di spurgo
    const lengthM = vol / (Math.PI * (o.filamentDiameter / 2) ** 2) / 1000;
    stats = { layers: N, height: H, minutes: time / 60 + 3, grams: (vol / 1000) * o.density, lengthM, solidCm3: netVol / 1000, resin: false,
      supportGrams: (vSup / 1000) * o.density, wallsGrams: (vWall / 1000) * o.density, skinGrams: (vSkin / 1000) * o.density, infillGrams: (vInfill / 1000) * o.density,
      needsSupport: supVolume > 0.5 };
  }
  // ---- anteprima leggera: se i segmenti sono troppi, se ne tiene uno ogni tanto
  if (totalSegs * 4 > o.previewSegments) {
    const keep = Math.ceil((totalSegs * 4) / o.previewSegments);
    for (const L of layers) { const s = L.segs, out = new Float32Array(Math.ceil(s.length / 4 / keep) * 4); let j = 0; for (let i = 0; i < s.length; i += 4 * keep) { out[j++] = s[i]; out[j++] = s[i + 1]; out[j++] = s[i + 2]; out[j++] = s[i + 3]; } L.segs = out.subarray(0, j); }
  }
  onProgress(1);
  return { stats, layers, grid: { cell, GX, GY, width: W, depth: D, height: H } };
}

function popcount(v) { v = v - ((v >>> 1) & 0x55555555); v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; }

/** Celle piene dello strato (regola "non zero" con il verso dei segmenti), come bit. */
function raster(segs, cell, GX, GY, words) {
  const bits = new Uint32Array(words);
  const rows = new Array(GY);
  for (let i = 0; i < segs.length; i += 4) {
    const x1 = segs[i], y1 = segs[i + 1], x2 = segs[i + 2], y2 = segs[i + 3];
    if (y1 === y2) continue;
    const up = y2 > y1, lo = Math.min(y1, y2), hi = Math.max(y1, y2);
    const j0 = Math.max(0, Math.ceil(lo / cell - 0.5)), j1 = Math.min(GY - 1, Math.ceil(hi / cell - 0.5) - 1);
    for (let j = j0; j <= j1; j++) {
      const yc = (j + 0.5) * cell, x = x1 + ((yc - y1) / (y2 - y1)) * (x2 - x1);
      (rows[j] || (rows[j] = [])).push(x, up ? 1 : -1);
    }
  }
  for (let j = 0; j < GY; j++) {
    const r = rows[j];
    if (!r) continue;
    const idx = [];
    for (let i = 0; i < r.length; i += 2) idx.push(i);
    idx.sort((a, b) => r[a] - r[b]);
    let wind = 0;
    for (let n = 0; n < idx.length; n++) {
      const prev = wind;
      wind += r[idx[n] + 1];
      if (prev !== 0 && n > 0) {
        const xa = r[idx[n - 1]], xb = r[idx[n]];
        const i0 = Math.max(0, Math.ceil(xa / cell - 0.5)), i1 = Math.min(GX - 1, Math.ceil(xb / cell - 0.5) - 1);
        for (let i = i0; i <= i1; i++) { const key = j * GX + i; bits[key >>> 5] |= 1 << (key & 31); }
      }
    }
  }
  return bits;
}

/**
 * 104 · Strati letti da un G-code (quello del maker): estrusioni raggruppate per altezza, supporti a parte.
 * Capisce i commenti ;TYPE: (PrusaSlicer, Cura) e ; FEATURE: (Bambu Studio, OrcaSlicer).
 */
export function gcodeLayers(text, maxSegments = 1_500_000) {
  const layers = [], byZ = new Map();
  let x = 0, y = 0, z = 0, e = 0, relE = false, relXYZ = false, support = false, count = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const num = (line, k) => { const m = line.match(new RegExp("[ \\t]" + k + "(-?[\\d.]+)", "i")); return m ? parseFloat(m[1]) : null; };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] === ";") {
      const m = /^;\s*(?:TYPE|FEATURE)\s*:\s*(.+)$/i.exec(line);
      if (m) support = /support/i.test(m[1]);
      continue;
    }
    const cmd = line.split(/[\s;]/)[0].toUpperCase();
    if (cmd === "M82") relE = false; else if (cmd === "M83") relE = true;
    else if (cmd === "G90") { relXYZ = false; relE = false; } else if (cmd === "G91") relXYZ = true;
    else if (cmd === "G92") { const ne = num(" " + line, "E"); if (ne != null) e = ne; }
    else if (cmd === "G0" || cmd === "G1" || cmd === "G2" || cmd === "G3") {
      const s = " " + line.split(";")[0];
      const nx = num(s, "X"), ny = num(s, "Y"), nz = num(s, "Z"), ne = num(s, "E");
      const tx = nx == null ? x : relXYZ ? x + nx : nx, ty = ny == null ? y : relXYZ ? y + ny : ny, tz = nz == null ? z : relXYZ ? z + nz : nz;
      let extrude = false;
      if (ne != null) { const de = relE ? ne : ne - e; extrude = de > 1e-5; e = relE ? e + ne : ne; }
      if (extrude && (tx !== x || ty !== y) && count < maxSegments) {
        const key = Math.round(tz * 1000);
        let L = byZ.get(key);
        if (!L) { L = { z: Math.round(tz * 1000) / 1000, s: [], p: [] }; byZ.set(key, L); layers.push(L); }
        (support ? L.p : L.s).push(x, y, tx, ty);
        count++;
        minX = Math.min(minX, x, tx); maxX = Math.max(maxX, x, tx); minY = Math.min(minY, y, ty); maxY = Math.max(maxY, y, ty);
      }
      x = tx; y = ty; z = tz;
    }
  }
  layers.sort((a, b) => a.z - b.z);
  const out = layers.filter((L) => L.s.length + L.p.length >= 8).map((L) => ({ z: L.z, segs: Float32Array.from(L.s, (v, i) => v - (i % 2 ? minY : minX)), supSegs: Float32Array.from(L.p, (v, i) => v - (i % 2 ? minY : minX)) }));
  return { layers: out, grid: { width: maxX - minX, depth: maxY - minY, height: out.length ? out[out.length - 1].z : 0 } };
}
