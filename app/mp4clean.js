/**
 * Sicurezza (6): i video del telefono (MP4, MOV, 3GP) contengono spesso la posizione GPS
 * di dove sono stati girati (quasi sempre casa) e il modello del telefono.
 * Questi dati stanno nei blocchi "udta" e "meta": qui li trasformo in blocchi "free",
 * che i lettori video ignorano. Le dimensioni non cambiano, quindi il video resta identico.
 */
const CONTAINERS = new Set(["moov", "trak"]);
const DROP_IN = { moov: new Set(["udta", "meta"]), trak: new Set(["udta", "meta"]) };

function walk(view, start, end, parent, found) {
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos);
    const type = String.fromCharCode(view.getUint8(pos + 4), view.getUint8(pos + 5), view.getUint8(pos + 6), view.getUint8(pos + 7));
    let header = 8;
    if (size === 1) {                       // dimensione a 64 bit
      if (pos + 16 > end) break;
      size = Number(view.getBigUint64(pos + 8));
      header = 16;
    } else if (size === 0) {
      size = end - pos;                     // fino alla fine
    }
    if (size < header || pos + size > end) break;   // file strano: mi fermo senza toccare altro
    if (parent && DROP_IN[parent]?.has(type)) {
      // "free"
      view.setUint8(pos + 4, 0x66); view.setUint8(pos + 5, 0x72); view.setUint8(pos + 6, 0x65); view.setUint8(pos + 7, 0x65);
      found.push(parent + "/" + type);
    } else if (CONTAINERS.has(type)) {
      walk(view, pos + header, pos + size, type, found);
    }
    pos += size;
  }
}

/** Restituisce { data: ArrayBuffer ripulito, removed: ["moov/udta", …] }. Se non è un MP4/MOV lo lascia com'è. */
export function stripVideoMetadata(buffer) {
  const copy = buffer.slice(0);
  const found = [];
  try { walk(new DataView(copy), 0, copy.byteLength, null, found); } catch (_) { return { data: buffer, removed: [] }; }
  return { data: copy, removed: found };
}
