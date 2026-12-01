// PrintPrompt web — 114 · motore 3D: OpenSCAD (WebAssembly) in un worker, così la pagina non si blocca.
// È lo stesso motore dell'app Android (cartella openscad/, licenza GPL: vedi openscad/NOTICE.txt).
// Riceve { id, code, files } e risponde { id, ok, stl, log }.
import { createOpenSCAD } from "./openscad/openscad.js";

const FONT_FILES = ["LiberationSans-Regular.ttf", "LiberationSans-Bold.ttf"];
const FONTS_CONF = '<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>/fonts</dir></fontconfig>';
let fonts = null;
const loadFonts = async () => (fonts ??= await Promise.all(FONT_FILES.map(async (n) => [n, new Uint8Array(await (await fetch(new URL("./openscad/" + n, import.meta.url))).arrayBuffer())])));

async function render(code, files) {
  const log = [];
  const ff = await loadFonts();
  // ogni modello usa un'istanza nuova (il programma compilato resta in memoria)
  const openscad = await createOpenSCAD({ print: (x) => log.push(x), printErr: (x) => log.push(x) });
  const inst = openscad.getInstance();
  inst.FS.mkdir("/fonts");
  for (const [n, d] of ff) inst.FS.writeFile("/fonts/" + n, d);
  inst.FS.writeFile("/fonts/fonts.conf", FONTS_CONF);
  inst.FS.writeFile("/in.scad", code);
  for (const [n, d] of Object.entries(files || {})) inst.FS.writeFile("/" + n, d);
  let rc;
  try { rc = inst.callMain(["/in.scad", "--backend=manifold", "--export-format=binstl", "-o", "/out.stl"]); }
  catch (e) { rc = -1; log.push("ERROR: il motore 3D si è fermato (" + (e?.message || e) + ")"); }
  let bytes = null;
  try { bytes = inst.FS.readFile("/out.stl"); } catch (_) {}
  return { ok: rc === 0 && !!bytes && bytes.length > 84, stl: rc === 0 && bytes && bytes.length > 84 ? bytes : null, log: log.join("\n").slice(-4000) };
}

self.onmessage = async (ev) => {
  const { id, code, files, warm } = ev.data || {};
  try {
    if (warm) { await loadFonts(); await createOpenSCAD({ print: () => {}, printErr: () => {} }); self.postMessage({ id, ok: true, warm: true }); return; }
    const r = await render(code, files);
    self.postMessage({ id, ...r }, r.stl ? [r.stl.buffer] : []);
  } catch (e) {
    self.postMessage({ id, ok: false, stl: null, log: "ERROR: " + (e?.message || e) });
  }
};
