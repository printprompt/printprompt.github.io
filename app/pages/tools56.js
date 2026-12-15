// PrintPrompt web — migliorie 56: strumenti per i modelli 3D (doc "quarte 100 migliorie", gruppo 4: 67–76).
// Tutto nel browser con il motore OpenSCAD già presente (scad.js); i generatori sono in ../gen56.js.
import { state, t, T, esc, num, rpcOr, toast, errText, view, $, backBar, setTitle, saveBlob } from "../core.js";
import { renderScad, modelBar, pickModelFile } from "./tools53.js";
import { analyze } from "../stl.js";
import * as G from "../gen56.js";

const page = (title, body) => { setTitle(title); view().innerHTML = `${backBar(title, "#/strumenti")}<div class="narrow">${body}</div>`; };
const field = (id, label, value, attrs = "") => `<label>${T(label)} <input id="${id}" value="${esc(String(value))}" ${attrs}></label>`;
const val = (id, def) => { const n = Number(String($(id)?.value ?? "").replace(",", ".")); return Number.isFinite(n) ? n : def; };
const out = () => $("out");

// ---------------------------------------------------------------- 68 · viti e filettature
export function threadsTool() {
  page(t("Viti, dadi e fori filettati"), `<p class="muted">${T("Filettatura metrica ISO a passo grosso. Il gioco rende la vite più facile da avvitare: 0,2 mm va bene per quasi tutte le stampanti.")}</p>
    <div class="card"><label>${T("Pezzo")} <select id="k"><option value="bolt">${T("Vite con testa esagonale")}</option><option value="nut">${T("Dado")}</option><option value="hole">${T("Blocco con foro filettato")}</option></select></label>
      <label>${T("Misura")} <select id="sz">${Object.keys(G.METRIC).map((d) => `<option value="${d}"${d === "8" ? " selected" : ""}>M${d} (${T("passo {0} mm", String(G.METRIC[d]).replace(".", ","))})</option>`).join("")}</select></label>
      ${field("L", "Lunghezza (mm)", 20, 'type="number" min="4" max="120"')}${field("c", "Gioco (mm)", 0.2, 'type="number" step="0.05" min="0" max="0.6"')}
      <button class="btn" id="go">${T("Crea il modello")}</button></div><div id="out"></div>
    <p class="small muted">${T("Stampa le viti in piedi, con la testa sul piatto, strato 0,12–0,16 mm. Per viti che devono reggere peso usa PETG o PA.")}</p>`);
  $("go").onclick = () => {
    const kind = $("k").value, size = Number($("sz").value);
    renderScad(out(), G.threadScad({ kind, size, length: Math.min(120, Math.max(4, val("L", 20))), clearance: Math.min(0.6, Math.max(0, val("c", 0.2))) }), {}, `${kind === "nut" ? "dado" : kind === "hole" ? "foro" : "vite"}-M${size}.stl`);
  };
}

// ---------------------------------------------------------------- 69 · ingranaggi
export function gearsTool() {
  page(t("Ingranaggi su misura"), `<p class="muted">${T("Conta i denti dell'ingranaggio rotto e misura il diametro esterno: il modulo è diametro ÷ (denti + 2).")}</p>
    <div class="card">${field("z", "Numero di denti", 20, 'type="number" min="6" max="200"')}${field("m", "Modulo (mm)", 1.5, 'type="number" step="0.25" min="0.3" max="10"')}
      ${field("d", "Diametro esterno misurato (facoltativo, calcola il modulo)", "", 'type="number" step="0.1"')}
      ${field("h", "Spessore (mm)", 8, 'type="number" min="1" max="100"')}${field("b", "Foro centrale (mm, 0 = nessuno)", 5, 'type="number" step="0.1" min="0"')}
      ${field("z2", "Denti dell'ingranaggio che gira con questo (facoltativo)", "", 'type="number" min="6"')}
      <p class="small" id="info"></p><button class="btn" id="go">${T("Crea il modello")}</button></div><div id="out"></div>`);
  const info = () => {
    const z = val("z", 20), d = val("d", 0), z2 = val("z2", 0);
    if (d > 0) $("m").value = String(Math.round((d / (z + 2)) * 100) / 100);
    const m = val("m", 1.5);
    $("info").textContent = t("Diametro esterno {0} mm · primitivo {1} mm", num(m * (z + 2), 2), num(m * z, 2)) +
      (z2 >= 6 ? " · " + t("distanza tra i centri {0} mm", num(G.gearDistance(z, z2, m), 2)) : "");
  };
  ["z", "m", "d", "z2"].forEach((id) => ($(id).oninput = info)); info();
  $("go").onclick = () => renderScad(out(), G.gearScad({ teeth: Math.round(val("z", 20)), module: val("m", 1.5), thickness: val("h", 8), bore: val("b", 5) }), {}, `ingranaggio-${Math.round(val("z", 20))}denti.stl`);
}

// ---------------------------------------------------------------- 70 · cerniere e incastri
export function jointsTool() {
  page(t("Cerniere e incastri a scatto"), `<p class="muted">${T("Pezzi base da unire ai tuoi progetti. Se si incastrano troppo, aumenta il gioco di 0,05 mm; se ballano, diminuiscilo.")}</p>
    <div class="card"><label>${T("Pezzo")} <select id="k"><option value="hinge">${T("Cerniera stampata già montata")}</option><option value="snap">${T("Incastro a scatto (linguetta e sede)")}</option></select></label>
      ${field("w", "Larghezza (mm)", 30, 'type="number" min="10" max="200"')}${field("c", "Gioco (mm)", 0.35, 'type="number" step="0.05" min="0.1" max="1"')}
      <button class="btn" id="go">${T("Crea il modello")}</button></div><div id="out"></div>`);
  $("go").onclick = () => renderScad(out(), G.jointScad({ kind: $("k").value, width: val("w", 30), clearance: val("c", 0.35) }), {}, $("k").value === "snap" ? "incastro.stl" : "cerniera.stl");
}

// ---------------------------------------------------------------- 71 · formine per biscotti
export function cutterTool() {
  page(t("Formine per biscotti"), `<p class="muted">${T("Disegna la sagoma col dito o col mouse in un solo tratto, oppure carica un SVG. Stampa in PLA o PETG adatto agli alimenti e lava a mano.")}</p>
    <div class="card"><canvas id="cv" width="600" height="600" style="width:100%;aspect-ratio:1;background:#fff;border-radius:12px;touch-action:none"></canvas>
      <div class="row wrap"><button class="btn ghost small" id="clr">${T("Cancella")}</button><button class="btn ghost small" id="svg">📂 ${T("Usa un file SVG")}</button></div>
      ${field("w", "Larghezza della formina (mm)", 70, 'type="number" min="20" max="200"')}${field("h", "Altezza (mm)", 12, 'type="number" min="6" max="30"')}
      <button class="btn" id="go">${T("Crea il modello")}</button></div><div id="out"></div>`);
  const cv = $("cv"), g = cv.getContext("2d");
  let pts = [], svg = null, down = false;
  const xy = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 600, ((e.clientY - r.top) / r.height) * 600]; };
  const draw = () => { g.clearRect(0, 0, 600, 600); g.lineWidth = 4; g.strokeStyle = "#E0245E"; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (pts.length > 2) g.closePath(); g.stroke(); };
  cv.onpointerdown = (e) => { down = true; svg = null; pts = [xy(e)]; cv.setPointerCapture(e.pointerId); draw(); };
  cv.onpointermove = (e) => { if (down) { pts.push(xy(e)); draw(); } };
  cv.onpointerup = () => { down = false; };
  $("clr").onclick = () => { pts = []; svg = null; draw(); };
  $("svg").onclick = async () => {
    const { pickFile } = await import("../core.js");
    const f = await pickFile(".svg,image/svg+xml");
    if (!f) return;
    svg = new Uint8Array(await f.arrayBuffer()); pts = []; draw();
    g.font = "28px sans-serif"; g.fillStyle = "#333"; g.fillText("SVG: " + f.name.slice(0, 30), 20, 300);
  };
  $("go").onclick = () => {
    const width = val("w", 70), height = val("h", 12);
    if (svg) return renderScad(out(), G.cutterScad({ width, height }), { "logo.svg": svg }, "formina.stl");
    const mm = G.sketchToMm(pts, width);
    if (mm.length < 3) return toast(t("Disegna prima la sagoma."));
    renderScad(out(), G.cutterScad({ width, height, points: mm }), {}, "formina.stl");
  };
}

// ---------------------------------------------------------------- 72 · Braille
export function brailleTool() {
  page(t("Targhette in Braille"), `<p class="muted">${T("Lettere, numeri e punteggiatura di base (Braille a 6 punti). Fai controllare la targhetta da chi legge il Braille prima di stamparne tante.")}</p>
    <div class="card"><label>${T("Testo (massimo 6 righe)")} <textarea id="tx" maxlength="240">Bagno</textarea></label>
      <label class="check"><input type="checkbox" id="pr" checked> ${T("Scritta normale piccola sotto i punti")}</label>
      <p id="pv" style="font-size:28px;letter-spacing:4px"></p>
      <button class="btn" id="go">${T("Crea il modello")}</button></div><div id="out"></div>
    <p class="small muted">${T("Misure standard: punti da 1,5 mm alti 0,6 mm, 2,5 mm tra i punti, 6,2 mm tra le celle. Stampa piatta con strato da 0,12 mm.")}</p>`);
  const pv = () => {
    $("pv").textContent = G.brailleCells($("tx").value).map((row) => row.map((c) => String.fromCodePoint(0x2800 + c.reduce((s, d) => s | (1 << (d - 1)), 0))).join("")).join("\n");
  };
  $("tx").oninput = pv; pv();
  $("go").onclick = () => renderScad(out(), G.brailleScad({ text: $("tx").value, printed: $("pr").checked }), {}, "braille.stl");
}

// ---------------------------------------------------------------- 73 · QR in rilievo
export function qrTool() {
  page(t("QR code in rilievo"), `<div class="card"><label>${T("Tipo")} <select id="k"><option value="url">${T("Indirizzo web o testo")}</option><option value="wifi">Wi-Fi</option></select></label>
      <div id="u">${field("tx", "Indirizzo o testo", "https://printpromptapp.com")}</div>
      <div id="w" hidden>${field("ss", "Nome della rete", "")}${field("pw", "Password", "", 'type="password" autocomplete="off"')}</div>
      ${field("s", "Lato (mm)", 60, 'type="number" min="25" max="200"')}
      <label class="check"><input type="checkbox" id="ho" checked> ${T("Occhiello per appenderlo")}</label>
      <button class="btn" id="go">${T("Crea il modello")}</button></div><div id="out"></div>
    <p class="small muted">${T("Per leggerlo bene: QR scuro su base chiara (cambio di filamento all'altezza della base) e almeno 40 mm di lato. La password del Wi-Fi resta nel tuo browser.")}</p>`);
  $("k").onchange = () => { const w = $("k").value === "wifi"; $("w").hidden = !w; $("u").hidden = w; };
  $("go").onclick = async () => {
    const text = $("k").value === "wifi" ? G.wifiText($("ss").value.trim(), $("pw").value) : $("tx").value.trim();
    if (!text) return toast(t("Scrivi cosa deve contenere il QR."));
    const { qrcode } = await import("../vendor/qrcode.mjs");
    qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s));
    const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make();
    const n = q.getModuleCount();
    const m = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => q.isDark(y, x)));
    renderScad(out(), G.qrScad(m, { size: Math.max(25, val("s", 60)), hole: $("ho").checked }), {}, "qr.stl");
  };
}

// ---------------------------------------------------------------- 67 · svuotamento per la resina
export function hollowTool() {
  page(t("Svuota per la resina"), `<p class="muted">${T("Rende cavo il pezzo e aggiunge i fori per far uscire la resina: meno resina e meno costo. Va bene per forme piene e tondeggianti (statuine, busti, sfere); per pezzi sottili o con braccia lunghe usa lo svuotamento dello slicer.")}</p>
    <div class="card"><div class="row wrap"><button class="btn" id="open">📂 ${T("Apri un modello")}</button>${state.stl?.pos ? `<button class="btn ghost" id="cur">${T("Usa il modello caricato")}</button>` : ""}</div>
      <p class="small" id="nm"></p>
      ${field("w", "Spessore delle pareti (mm)", 2, 'type="number" step="0.5" min="1" max="6"')}${field("n", "Fori di drenaggio", 2, 'type="number" min="1" max="6"')}${field("d", "Diametro dei fori (mm)", 3, 'type="number" step="0.5" min="1.5" max="8"')}
      <p class="small" id="sv"></p><button class="btn" id="go" disabled>${T("Svuota")}</button></div><div id="out"></div>`);
  let model = null;
  const set = (m) => {
    model = m; $("go").disabled = false; $("nm").textContent = m.name;
    const a = analyze(m.pos);
    $("sv").textContent = t("Volume pieno {0} cm³ · resina risparmiata ≈ {1} ml", num(a.cm3, 1), num(G.hollowSaving(a, a.cm3, val("w", 2)), 1));
  };
  $("open").onclick = async () => { try { const m = await pickModelFile(); if (m) set(m); } catch (e) { toast(errText(e)); } };
  $("cur")?.addEventListener("click", () => set({ name: state.stl.name, pos: state.stl.pos }));
  $("go").onclick = async () => {
    const { writeStl } = await import("../stl.js");
    const a = analyze(model.pos);
    const box = { x: a.x, y: a.y, z: a.z, cx: (a.min[0] + a.max[0]) / 2, cy: (a.min[1] + a.max[1]) / 2, cz: (a.min[2] + a.max[2]) / 2 };
    const stl = new Uint8Array(await new Blob([writeStl(model.pos, "model")]).arrayBuffer());
    renderScad(out(), G.hollowScad(box, { wall: val("w", 2), holes: Math.round(val("n", 2)), holeD: val("d", 3) }), { "model.stl": stl }, model.name.replace(/\.\w+$/, "") + "-cavo.stl");
  };
}

// ---------------------------------------------------------------- 74 · riempimento consigliato
const USES = [["decor", "Decorativo, da guardare"], ["spare", "Ricambio di casa"], ["mech", "Pezzo meccanico sotto sforzo"], ["outdoor", "Da tenere all'aperto"], ["flex", "Morbido, flessibile"]];
export function infillTool() {
  page(t("Riempimento consigliato"), `<div class="card"><label>${T("A cosa serve il pezzo?")} <select id="u">${USES.map(([k, l]) => `<option value="${k}">${T(l)}</option>`).join("")}</select></label>
      <label>${T("Materiale")} <select id="m">${["PLA", "PETG", "ASA", "ABS", "TPU", "PA"].map((m) => `<option>${m}</option>`).join("")}</select></label></div>
    <div class="card" id="res"></div>`);
  const show = () => {
    const a = G.infillAdvice($("u").value, $("m").value);
    $("res").innerHTML = `<table class="calc"><tr><td>${T("Riempimento")}</td><td><strong>${a.infill}%</strong> (${esc(a.pattern)})</td></tr>
      <tr><td>${T("Pareti")}</td><td><strong>${a.walls}</strong></td></tr><tr><td>${T("Strati sopra e sotto")}</td><td><strong>${a.top}</strong></td></tr>
      <tr><td>${T("Altezza strato")}</td><td><strong>${String(a.layer).replace(".", ",")} mm</strong></td></tr></table>
      <p class="small">${T(a.why)}</p>${a.note ? `<p class="small bad">⚠️ ${T(a.note)}</p>` : ""}
      <a class="btn ghost small" href="#/strumenti/3mf?u=${esc($("u").value)}&m=${esc($("m").value)}">🎨 ${T("Prepara il 3MF con queste impostazioni")}</a>`;
  };
  $("u").onchange = show; $("m").onchange = show; show();
}

// ---------------------------------------------------------------- 75 + 76 · 3MF con impostazioni e un colore per parte
export async function threeMfTool() {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  page(t("3MF con impostazioni e colori"), `<p class="muted">${T("Il file 3MF si apre in PrusaSlicer, OrcaSlicer o Bambu Studio già appoggiato sul piatto, con materiale, strato e riempimento. Se il modello ha più parti staccate, scegli un colore per ciascuna.")}</p>
    <div class="card"><div class="row wrap"><button class="btn" id="open">📂 ${T("Apri un modello")}</button>${state.stl?.pos ? `<button class="btn ghost" id="cur">${T("Usa il modello caricato")}</button>` : ""}</div>
      <p class="small" id="nm"></p><div id="parts"></div><p class="small" id="ex"></p></div>
    <div class="card"><label>${T("A cosa serve il pezzo?")} <select id="u">${USES.map(([k, l]) => `<option value="${k}"${q.get("u") === k ? " selected" : ""}>${T(l)}</option>`).join("")}</select></label>
      <label>${T("Materiale")} <select id="m">${["PLA", "PETG", "ASA", "ABS", "TPU", "PA"].map((m) => `<option${q.get("m") === m ? " selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>${T("Piatto della stampante (mm)")} <select id="bed"><option value="220">220 × 220</option><option value="256">256 × 256 (Bambu)</option><option value="250">250 × 210 (Prusa MK4)</option><option value="180">180 × 180</option><option value="350">350 × 350</option></select></label>
      <button class="btn" id="go" disabled>⬇️ ${T("Scarica il 3MF")}</button></div><div id="pv"></div>`);
  let name = "modello", parts = [];
  const fee = Number(await rpcOr("pp_public_flag56", { p_key: "color_change_fee" }, null)) || 0.5;
  const showParts = () => {
    $("parts").innerHTML = parts.length > 1 ? parts.map((p, i) => `<div class="row"><input type="color" data-i="${i}" value="${esc(p.color)}" style="width:48px;height:36px;padding:0">
      <input data-n="${i}" value="${esc(p.name)}" maxlength="40" class="grow"><span class="small muted">${(p.pos.length / 9).toLocaleString()} ${T("triangoli")}</span></div>`).join("")
      : `<p class="small muted">${T("Il modello è un pezzo unico: un solo colore.")}</p>`;
    $("parts").querySelectorAll("[data-i]").forEach((el) => (el.oninput = () => { parts[el.dataset.i].color = el.value; extra(); }));
    $("parts").querySelectorAll("[data-n]").forEach((el) => (el.oninput = () => { parts[el.dataset.n].name = el.value; }));
    extra();
  };
  const extra = () => {
    const e = G.colorsExtra(parts.map((p) => p.color), fee, 1);
    $("ex").textContent = parts.length > 1 ? (e > 0 ? t("Cambi colore: circa {0} € in più a pezzo (lo conferma il maker)", num(e, 2)) : t("Un solo colore: nessun costo in più")) : "";
  };
  const set = (m) => {
    name = m.name.replace(/\.\w+$/, "");
    const split = G.splitParts(m.pos);
    const palette = ["#E0245E", "#1D9BF0", "#FFD400", "#00BA7C", "#7856FF", "#FFFFFF", "#333333"];
    parts = split.map((pos, i) => ({ pos, name: t("Parte {0}", i + 1), color: palette[i % palette.length] }));
    $("nm").textContent = t("{0}: {1} parti", m.name, parts.length);
    $("go").disabled = false; showParts();
    modelBar($("pv"), m.pos, name + ".stl");
  };
  $("open").onclick = async () => { try { const m = await pickModelFile(); if (m) set(m); } catch (e) { toast(errText(e)); } };
  $("cur")?.addEventListener("click", () => set({ name: state.stl.name, pos: state.stl.pos }));
  $("go").onclick = async () => {
    const a = G.infillAdvice($("u").value, $("m").value), b = Number($("bed").value);
    const files = G.threeMfFiles(parts, { ...a, material: $("m").value, bed: b === 250 ? [250, 210] : [b, b] });
    const { zip } = await import("../slicer.js");
    saveBlob(await zip(files), name + ".3mf");
    state.partColors56 = parts.length > 1 ? parts.map((p, i) => ({ part: i + 1, name: p.name, color: p.color })) : null;
    toast(t("3MF pronto"));
  };
}
