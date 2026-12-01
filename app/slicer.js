// PrintPrompt web — collegamento con gli slicer (punti 101 e 102).
//  - make3mf(): trasforma un file STL in 3MF (il formato che tutti gli slicer aprono da un link);
//  - openInSlicer(): carica il 3MF in uno spazio privato, crea un link valido 1 ora e apre lo slicer;
//  - readSlicedFile(): legge tempo di stampa e grammi da un G-code o da un 3MF già preparato.
// Tutto avviene nel browser: il file non passa da altri server.
import { t } from "./i18n.js";

// ------------------------------------------------------------ STL → triangoli
/** Legge un STL (binario o di testo). Restituisce le coordinate dei vertici, 9 numeri per triangolo. */
export function readStl(buf) {
  const dv = new DataView(buf);
  const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  if (buf.byteLength >= 84 && 84 + n * 50 === buf.byteLength) {
    const pos = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k++) pos[i * 9 + k] = dv.getFloat32(o + k * 4, true);
    }
    return pos;
  }
  const text = new TextDecoder().decode(buf);
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  const out = [];
  let m;
  while ((m = re.exec(text))) out.push(+m[1], +m[2], +m[3]);
  const usable = out.length - (out.length % 9);
  if (!usable || out.slice(0, usable).some((v) => !Number.isFinite(v))) throw new Error("PP: " + t("Il file non sembra un STL valido."));
  return new Float32Array(out.slice(0, usable));
}

/** Unisce i vertici uguali (gli slicer vogliono una superficie chiusa, non triangoli staccati). */
export function indexMesh(pos) {
  const triCount = pos.length / 9;
  const bits = new Uint32Array(pos.buffer, pos.byteOffset, pos.length);
  let size = 1;
  while (size < triCount * 3 * 2) size <<= 1;
  const table = new Int32Array(size).fill(-1);
  const verts = new Float32Array(triCount * 9);
  const tris = new Uint32Array(triCount * 3);
  const vbits = new Uint32Array(verts.buffer);
  let nv = 0;
  for (let v = 0; v < triCount * 3; v++) {
    const a = bits[v * 3], b = bits[v * 3 + 1], c = bits[v * 3 + 2];
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (size - 1);
    for (;;) {
      const idx = table[h];
      if (idx < 0) {
        table[h] = nv;
        verts[nv * 3] = pos[v * 3]; verts[nv * 3 + 1] = pos[v * 3 + 1]; verts[nv * 3 + 2] = pos[v * 3 + 2];
        tris[v] = nv++;
        break;
      }
      if (vbits[idx * 3] === a && vbits[idx * 3 + 1] === b && vbits[idx * 3 + 2] === c) { tris[v] = idx; break; }
      h = (h + 1) & (size - 1);
    }
  }
  return { verts: verts.subarray(0, nv * 3), tris };
}

// ------------------------------------------------------------ ZIP (per il 3MF)
const CRC = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tbl[i] = c >>> 0; }
  return tbl;
})();
function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function deflate(data) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const cs = new CompressionStream("deflate-raw");
    const out = new Response(new Blob([data]).stream().pipeThrough(cs));
    return new Uint8Array(await out.arrayBuffer());
  } catch (_) { return null; }
}
/** Crea un file ZIP da { "nome": Uint8Array }. */
export async function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  const enc = new TextEncoder();
  for (const [name, data] of Object.entries(files)) {
    const nameBytes = enc.encode(name);
    const packed = await deflate(data);
    const useDeflate = packed && packed.length < data.length;
    const body = useDeflate ? packed : data;
    const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint16(8, useDeflate ? 8 : 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, body.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, nameBytes.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nameBytes, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(10, useDeflate ? 8 : 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, nameBytes.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nameBytes);
    offset += 30 + nameBytes.length + body.length;
  }
  const centralSize = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, Object.keys(files).length, true); e.setUint16(10, Object.keys(files).length, true);
  e.setUint32(12, centralSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "model/3mf" });
}

/** Legge un file ZIP: { "nome": Uint8Array } (solo i file richiesti da want, se indicato). */
export async function unzip(buf, want) {
  const dv = new DataView(buf);
  let end = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("PP: " + t("Il file non è un 3MF valido."));
  const count = dv.getUint16(end + 10, true);
  let p = dv.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const out = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    p += 46 + nlen + xlen + clen;
    if (want && !want(name)) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const raw = new Uint8Array(buf, start, csize);
    if (method === 0) out[name] = raw;
    else if (method === 8 && typeof DecompressionStream !== "undefined") {
      out[name] = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    }
  }
  return out;
}

// ------------------------------------------------------------ STL → 3MF
const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (v) => { const s = (Math.round(v * 10000) / 10000).toString(); return s === "-0" ? "0" : s; };

/** Trasforma un STL in 3MF, appoggiato sul piano (z = 0) e centrato in 110, 110 mm. */
export async function make3mf(name, stlBuffer) {
  const { verts, tris } = indexMesh(readStl(stlBuffer));
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < verts.length; i += 3) {
    minX = Math.min(minX, verts[i]); maxX = Math.max(maxX, verts[i]);
    minY = Math.min(minY, verts[i + 1]); maxY = Math.max(maxY, verts[i + 1]);
    minZ = Math.min(minZ, verts[i + 2]);
  }
  const dx = 110 - (minX + maxX) / 2, dy = 110 - (minY + maxY) / 2, dz = -minZ;
  const title = xmlEsc(String(name).replace(/\.[^.]+$/, ""));
  const chunks = [`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="it-IT" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">`,
    `<metadata name="Title">${title}</metadata><metadata name="Application">PrintPrompt</metadata>`,
    `<resources><object id="1" type="model" name="${title}"><mesh><vertices>`];
  let buf = [];
  for (let i = 0; i < verts.length; i += 3) {
    buf.push(`<vertex x="${num(verts[i] + dx)}" y="${num(verts[i + 1] + dy)}" z="${num(verts[i + 2] + dz)}"/>`);
    if (buf.length > 20000) { chunks.push(buf.join("")); buf = []; }
  }
  chunks.push(buf.join(""), "</vertices><triangles>");
  buf = [];
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    if (a === b || b === c || a === c) continue;   // triangoli schiacciati: li tolgo
    buf.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
    if (buf.length > 20000) { chunks.push(buf.join("")); buf = []; }
  }
  chunks.push(buf.join(""), `</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`);
  const enc = new TextEncoder();
  return zip({
    "[Content_Types].xml": enc.encode(`<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
    "_rels/.rels": enc.encode(`<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    "3D/3dmodel.model": enc.encode(chunks.join("")),
  });
}

// ------------------------------------------------------------ Apri nello slicer
const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
const enc = encodeURIComponent;
/** Gli slicer che si aprono da un link (come fanno Printables e MakerWorld). */
export const SLICERS = [
  { id: "orca", name: "OrcaSlicer", link: (u) => `orcaslicer://open?file=${enc(u)}` },
  { id: "bambu", name: "Bambu Studio", link: (u) => (isMac ? `bambustudioopen://${enc(u)}` : `bambustudio://open?file=${enc(u)}`) },
  { id: "elegoo", name: "ElegooSlicer", link: (u) => `elegooslicer://open?file=${enc(u)}` },
  { id: "creality", name: "Creality Print", link: (u) => `crealityprintlink://open?file=${enc(u)}` },
  { id: "cura", name: "UltiMaker Cura", link: (u) => `cura://open?file=${enc(u)}` },
  { id: "prusa", name: "PrusaSlicer", link: null },   // accetta solo siti approvati da Prusa: si scarica il file
];
export const preferredSlicer = () => { try { return localStorage.getItem("pp_slicer") || "orca"; } catch (_) { return "orca"; } };

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/**
 * Apre il file di una richiesta nello slicer scelto.
 * sb: client Supabase; userId: chi sta usando il sito; key: nome della copia (es. l'id della richiesta).
 * getStl: funzione che restituisce l'ArrayBuffer dell'STL. Restituisce un testo da mostrare.
 */
export async function openInSlicer({ sb, userId, key, fileName, getStl, slicerId, onStep }) {
  const slicer = SLICERS.find((s) => s.id === slicerId) || SLICERS[0];
  try { localStorage.setItem("pp_slicer", slicer.id); } catch (_) {}
  const base = String(fileName || "modello").replace(/\.[^.]+$/, "");
  onStep?.(t("Preparo il file per {0}…", slicer.name));
  const blob = await make3mf(base, await getStl());
  if (!slicer.link) {
    saveBlob(blob, base + ".3mf");
    return t("File scaricato: aprilo con {0} (File → Importa) o trascinalo nella finestra.", slicer.name);
  }
  const path = `${userId}/${key}.3mf`;
  const up = await sb.storage.from("slicer-files").upload(path, blob, { upsert: true, contentType: "model/3mf" });
  if (up.error) throw up.error;
  const { data, error } = await sb.storage.from("slicer-files").createSignedUrl(path, 3600, { download: base + ".3mf" });
  if (error) throw error;
  let left = false;
  const onBlur = () => (left = true);
  window.addEventListener("blur", onBlur, { once: true });
  location.href = slicer.link(data.signedUrl);
  await new Promise((r) => setTimeout(r, 2500));
  window.removeEventListener("blur", onBlur);
  return left ? t("Aperto in {0}. Se il browser lo chiede, consenti di aprire i link di questo tipo.", slicer.name)
    : t("Se {0} non si è aperto, forse non è installato su questo computer: scarica il file 3MF e aprilo a mano.", slicer.name);
}

/** Scarica il 3MF senza aprire nessuno slicer. */
export async function download3mf(fileName, getStl) {
  const base = String(fileName || "modello").replace(/\.[^.]+$/, "");
  saveBlob(await make3mf(base, await getStl()), base + ".3mf");
}

// ------------------------------------------------------------ 102 · File già preparato dallo slicer
// Gli slicer scrivono nel G-code (o nel 3MF "preparato") quanto dura la stampa e quanto filamento usa.
const LINE = (re) => new RegExp("^;\\s*" + re, "im");
function seconds(text) {
  if (!text) return null;
  const s = String(text).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return +s;                      // Cura, ideaMaker: secondi
  const hms = s.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (hms) return +hms[1] * 3600 + +hms[2] * 60 + +hms[3];
  let total = 0, found = false;
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(d|days?|giorni|h|hours?|ore|m|min|minutes?|minuti|s|sec|seconds?|secondi)\b/gi)) {
    const v = +m[1], u = m[2].toLowerCase();
    total += u.startsWith("d") || u.startsWith("g") ? v * 86400 : u.startsWith("h") || u.startsWith("o") ? v * 3600 : u.startsWith("m") ? v * 60 : v;
    found = true;
  }
  return found ? total : null;
}
const sumList = (s) => String(s).split(/[,;]/).map((x) => parseFloat(x)).filter((x) => Number.isFinite(x)).reduce((a, b) => a + b, 0);

/** Legge i dati di un G-code (testo: inizio e fine del file bastano). */
export function readGcodeText(text) {
  const get = (re) => { const m = text.match(LINE(re)); return m ? m[1].trim() : null; };
  const slicer =
    (text.match(/^;\s*generated by\s+([A-Za-z_ ]+?)[\s_]+v?\d/im) || [])[1] ||
    (text.match(/^;\s*(BambuStudio|OrcaSlicer|ElegooSlicer|Creality_Print|SuperSlicer|PrusaSlicer)\b/im) || [])[1] ||
    (/Cura_SteamEngine/i.test(text) ? "Cura" : /Simplify3D/i.test(text) ? "Simplify3D" : /ideaMaker/i.test(text) ? "ideaMaker" : null);
  const time =
    seconds(get("total estimated time:\\s*([^;\\n]+)")) ??
    seconds(get("model printing time:[^;]*;\\s*total estimated time:\\s*([^;\\n]+)")) ??
    seconds(get("estimated printing time \\(normal mode\\)\\s*[=:]\\s*(.+)")) ??
    seconds(get("estimated printing time\\s*[=:]\\s*(.+)")) ??
    seconds(get("TIME:\\s*(\\d+)\\s*$")) ??
    seconds(get("Print Time:\\s*(\\d+)")) ??
    seconds(get("Build time:\\s*(.+)"));
  let grams = null;
  for (const re of ["total filament weight \\[g\\]\\s*[:=]\\s*(.+)", "total filament used \\[g\\]\\s*[:=]\\s*(.+)", "filament used \\[g\\]\\s*[:=]\\s*(.+)", "Plastic weight:\\s*([\\d.]+)\\s*g"]) {
    const v = get(re);
    if (v != null && sumList(v) > 0) { grams = sumList(v); break; }
  }
  let length = null;
  for (const [re, k] of [["total filament length \\[mm\\]\\s*[:=]\\s*(.+)", 1], ["filament used \\[mm\\]\\s*[:=]\\s*(.+)", 1],
    ["Filament used:\\s*(.+?)m\\s*$", 1000], ["Material#\\d+ Used:\\s*([\\d.]+)", 1], ["Filament length:\\s*([\\d.]+)\\s*mm", 1]]) {
    const v = get(re);
    if (v != null && sumList(v) > 0) { length = sumList(v) * k; break; }
  }
  const density = parseFloat(get("filament_density\\s*[:=]\\s*([\\d.]+)") || "") || null;
  const diameter = parseFloat(get("filament_diameter\\s*[:=]\\s*([\\d.]+)") || "") || null;
  const material = (get("filament_type\\s*[:=]\\s*([^;\\n]+)") || "").split(/[;,]/)[0].trim() || null;
  return { slicer: slicer ? slicer.replace(/_/g, " ").trim() : null, seconds: time, grams, lengthMm: length, density, diameter, material };
}

function readSliceInfo(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  let secs = 0, grams = 0, len = 0, material = null, any = false;
  for (const plate of doc.getElementsByTagName("plate")) {
    const meta = {};
    for (const m of plate.getElementsByTagName("metadata")) meta[m.getAttribute("key")] = m.getAttribute("value");
    if (meta.prediction) { secs += +meta.prediction || 0; any = true; }
    let g = +meta.weight || 0;
    let fg = 0;
    for (const f of plate.getElementsByTagName("filament")) {
      fg += +f.getAttribute("used_g") || 0;
      len += (+f.getAttribute("used_m") || 0) * 1000;
      material = material || f.getAttribute("type");
    }
    grams += g || fg;
  }
  const client = [...doc.getElementsByTagName("header_item")].find((h) => h.getAttribute("key") === "X-BBL-Client-Type");
  return any ? { slicer: client ? "Bambu Studio / OrcaSlicer" : null, seconds: secs, grams: grams || null, lengthMm: len || null, material, density: null, diameter: null } : null;
}

/** Legge tempo e grammi da un file preparato: .gcode, .gco, .bgcode (testo dei dati) o .3mf "preparato". */
export async function readSlicedFile(file) {
  const name = (file.name || "").toLowerCase();
  let info = null;
  if (name.endsWith(".3mf")) {
    const files = await unzip(await file.arrayBuffer(), (n) => /slice_info\.config$|plate_\d+\.gcode$/i.test(n));
    const si = Object.keys(files).find((n) => /slice_info\.config$/i.test(n));
    if (si) info = readSliceInfo(new TextDecoder().decode(files[si]));
    if (!info || !info.seconds) {
      const g = Object.keys(files).filter((n) => /\.gcode$/i.test(n));
      if (g.length) {
        const parts = g.map((n) => readGcodeText(new TextDecoder().decode(files[n])));
        info = { ...parts[0], seconds: parts.reduce((a, p) => a + (p.seconds || 0), 0) || null, grams: parts.reduce((a, p) => a + (p.grams || 0), 0) || null };
      }
    }
    if (!info) throw new Error("PP: " + t("Questo 3MF non è stato ancora preparato (sliced): fai Slice nello slicer ed esporta il file preparato, oppure carica il G-code."));
  } else {
    const CH = 1024 * 1024;
    const head = await file.slice(0, CH).text();
    const tail = file.size > CH ? await file.slice(Math.max(CH, file.size - CH)).text() : "";
    info = readGcodeText(head + "\n" + tail);
  }
  if (info.grams == null && info.lengthMm) {
    const d = info.diameter || 1.75, rho = info.density || 1.24;
    info.grams = (info.lengthMm * Math.PI * (d / 2) ** 2 / 1000) * rho;
  }
  if (!info.seconds && !info.grams) throw new Error("PP: " + t("Non trovo tempo e filamento in questo file. Carica il G-code o il 3MF esportato dopo lo Slice."));
  return info;
}

/** Stesse regole dell'app (Pricing): P = (g · €/g + ore · €/h + 2 €) · 1,12 + spedizione. */
export const PRICING = { SETUP_FEE: 2, COMMISSION: 0.12, SHIPPING_ITALY: 7, QUEUE_DAYS: 1, MARGIN_DAYS: 1, PRINT_HOURS_PER_DAY: 20 };
export function quoteFromSliced(info, { hourlyRate, gramRate, quantity = 1, piecesInFile = 1, shipping = false }) {
  const k = Math.max(1, quantity) / Math.max(1, piecesInFile);
  const minutes = ((info.seconds || 0) / 60) * k, grams = (info.grams || 0) * k;
  const subtotal = grams * gramRate + (minutes / 60) * hourlyRate + PRICING.SETUP_FEE;
  const total = subtotal * (1 + PRICING.COMMISSION) + (shipping ? PRICING.SHIPPING_ITALY : 0);
  const printDays = Math.max(1, Math.ceil(minutes / 60 / PRICING.PRINT_HOURS_PER_DAY));
  return { minutes, grams, total: Math.round(total * 100) / 100, readyDays: Math.max(1, PRICING.QUEUE_DAYS + printDays + PRICING.MARGIN_DAYS - 1) };
}
