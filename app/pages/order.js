// PrintPrompt web — 113 · Ordinare: nuova richiesta a un maker (NewRequestScreen), richieste aperte con offerte
// dei maker vicini (OpenRequestsScreen), pagamenti e riepilogo (PaymentsScreen, CheckoutScreen), ordini di gruppo.
import {
  sb, state, t, T, esc, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, avatar, fmtDay, fmtDateTime, fmtWhen, euro, num, km, stars, needAccount, requireAccount, share,
  every, onLeave, hasRoute, parseDecimal, fmtMinutes, notify, pushCall, statusPill, pickFile, saveBlob, photo as photoUrl, edge,
} from "../core.js";
import { lang } from "../i18n.js";
import { quote, MATERIALS, shellFraction, shipCost, shipSizeClass, shipRatesOk } from "../estimate.js";
import { UNITS, UNIT_LABEL, analyze, repair, bestOrientation, difficulty, writeStl, loadStlFile, checks, size as sizeLabel, viewer } from "../stl.js";
import { aiAssist } from "../ai.js";
import { weaponGate } from "../stlcheck.js";
import { openExternal } from "../native.js";
import { render as scadRender, holeScad } from "../scad.js";
import { readStl } from "../slicer.js";
import { MODEL_ACCEPT, isModelName, formatLabel } from "../formats.js";
import { sliceCard, sliceOptions, quoteFromSlice } from "../sliceui.js";
import { offerCompare } from "../idee.js";

// --------------------------------------------------------------- modifiche al pezzo (StlEdit nell'app)
const bbox = (p) => { const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < min[a]) min[a] = p[i]; if (p[i] > max[a]) max[a] = p[i]; } return { min, max }; };
const AX = { x: 0, y: 1, z: 2 };
/** Allunga (mm > 0) o accorcia il pezzo spostando la metà "alta" lungo l'asse: fori e bordi restano della loro misura. */
function stretch(p, a, mm) {
  const b = bbox(p), len = b.max[a] - b.min[a], d = Math.min(len * 2, Math.max(-len * 0.45, mm)), mid = (b.min[a] + b.max[a]) / 2, out = p.slice();
  for (let i = a; i < out.length; i += 3) if (out[i] > mid) out[i] += d;
  return out;
}
const scaleAll = (p, pct) => { const f = Math.min(20, Math.max(0.05, pct / 100)); return p.map((x) => x * f); };
/** Specchia lungo un asse e rigira i triangoli, così il file resta valido. */
function mirror(p, a) {
  const out = p.slice();
  for (let o = 0; o < out.length; o += 9) {
    for (let k = 0; k < 3; k++) out[o + k * 3 + a] = -out[o + k * 3 + a];
    for (let c = 0; c < 3; c++) { const tmp = out[o + 3 + c]; out[o + 3 + c] = out[o + 6 + c]; out[o + 6 + c] = tmp; }
  }
  return out;
}
/** Applica le operazioni scelte dall'AI (misure in mm reali → unità del file, k = mm per unità). */
async function applyPlan(pos, ops, k) {
  if (pos.length / 9 > 300000) throw new Error("PP: " + t("Il file è troppo pesante per essere modificato nel browser."));
  let p = pos;
  for (const op of ops.slice(0, 6)) {
    const a = AX[op.axis] ?? 2;
    if (op.op === "stretch") p = stretch(p, a, op.mm / k);
    else if (op.op === "scale") p = scaleAll(p, op.percent);
    else if (op.op === "mirror") p = mirror(p, a);
  }
  for (const op of ops.filter((o) => o.op === "hole" && o.diameter > 0).slice(0, 4)) {
    const bytes = new Uint8Array(await writeStl(p, "model").arrayBuffer());
    if (bytes.length > 6e6) throw new Error("PP: " + t("Il file è troppo pesante per fare fori nel browser."));
    const r = await scadRender(holeScad(bbox(p), op.axis, op.diameter / k, op.at_u, op.at_v), { "model.stl": bytes });
    if (!r.ok) throw new Error("PP: " + t("Non riesco a fare il foro: il modello deve essere chiuso, senza buchi."));
    p = readStl(r.stl.buffer.slice(r.stl.byteOffset, r.stl.byteOffset + r.stl.byteLength));
  }
  return p;
}

const MAX_UPLOAD = 50 * 1024 * 1024;
const fitsIn = (info, m) => {
  if (!info || !m?.build_x) return true;
  const d = [info.x, info.y, info.z].sort((a, b) => b - a), b = [m.build_x, m.build_y, m.build_z].sort((a, c) => c - a);
  return d[0] <= b[0] && d[1] <= b[1] && d[2] <= b[2];
};
const round2 = (v) => Math.round(v * 100) / 100;

// ================================================================ il modello 3D (StlCard e dintorni)
/**
 * Gestisce il file STL scelto: anteprima, unità, scala, riparazione, orientamento, analisi.
 * Il file scelto resta in state.stl anche cambiando pagina (come AppState.stl nell'app).
 */
function stlBox(root, onChange) {
  let vw = null;
  const S = () => state.stl;
  const scaled = () => {
    const s = S();
    if (!s) return null;
    const k = UNITS[s.unit] * s.scale / 100;
    if (s._k !== k || !s._info) {
      const p = new Float32Array(s.pos.length);
      for (let i = 0; i < p.length; i++) p[i] = s.pos[i] * k;
      s._k = k; s._info = analyze(p); s._scaledPos = p;
    }
    return s._info;
  };
  const changed = () => { scaled(); draw(); onChange?.(); };
  async function load(file) {
    if (!file) return;
    if (file.size > MAX_UPLOAD) return toast(t("Il file supera 50 MB: esportalo con meno dettagli e riprova."));
    root.innerHTML = loading(t("Leggo il file…"));
    try {
      const s = await loadStlFile(file);
      const tiny = Math.max(s.info.x, s.info.y, s.info.z) < 5;
      state.stl = { name: s.name, file: s.file || file, original: s.original || null, from: s.from || "", parts: s.parts || 1, pos: s.pos, modified: false, unit: "mm", scale: 100, tiny };
    } catch (e) { toast(errText(e)); state.stl = null; }
    changed();
  }
  function draw() {
    vw?.destroy(); vw = null;
    const s = S();
    if (!s) {
      root.innerHTML = `<div class="card dropzone" id="drop"><h2>${T("Il tuo modello 3D")}</h2>
        <p class="muted">${T("Carica il file STL del pezzo: calcoliamo misure e volume esatti e controlliamo se entra nella stampante.")}</p>
        <button type="button" class="btn" id="stl-pick">📎 ${T("Carica file STL")}</button>
        <p class="small muted">${T("Oppure trascina qui il file.")} ${T("Vanno bene anche 3MF, OBJ e STEP: li trasformiamo noi in STL.")}</p>
        <div class="row">${hasRoute("#/crea") ? `<a class="btn ghost small" href="#/crea">✨ ${T("Non hai il file? Crealo con l'AI")}</a>` : ""}
          <a class="btn ghost small" href="#/aiuto">${T("Cos'è un file STL? Dove lo trovo?")}</a></div>
        <p class="small muted">${T("Il file resta sul tuo computer: va online solo se invii una richiesta, e lo vede solo il maker scelto.")}</p></div>`;
      $("stl-pick").onclick = async () => load(await pickFile(MODEL_ACCEPT));
      const dz = $("drop");
      dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("over"); };
      dz.ondragleave = () => dz.classList.remove("over");
      dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove("over"); load(e.dataTransfer.files[0]); };
      return;
    }
    const a = scaled(), raw = analyze(s.pos), dif = difficulty(a);
    root.innerHTML = `<div class="card"><div class="row"><h2 class="grow" translate="no">🧊 ${esc(s.name)}</h2>
        <button type="button" class="btn ghost small" id="stl-change">${T("Cambia file")}</button><button type="button" class="btn ghost small" id="stl-del">${T("Togli il modello")}</button></div>
      ${s.original ? `<p class="small muted">🔁 ${T("Convertito da {0} in STL per misure, anteprima e prezzo.", s.from)}${s.parts > 1 ? " " + T("Contiene {0} pezzi, uniti in un solo file.", s.parts) : ""}</p>` : ""}
      <canvas class="stlview" id="stl-canvas" aria-label="${T("Anteprima 3D")}"></canvas><p class="small muted" style="text-align:center;margin:2px 0 8px">${T("Trascina per ruotare")}</p>
      <table class="calc"><tr><td>${T("Misure")}</td><td>${esc(sizeLabel(a.x, a.y, a.z))}</td></tr>
        <tr><td>${T("Volume del pezzo")}</td><td>${num(a.cm3, 1)} cm³</td></tr><tr><td>${T("Triangoli")}</td><td>${num(a.triangles, 0)}</td></tr></table>
      ${a.open ? `<p class="bad small">${T("Il modello sembra aperto (ha dei buchi): volume e prezzo potrebbero essere imprecisi. Conviene ripararlo prima di stamparlo.")}</p>` : ""}
      ${s.tiny && s.unit === "mm" ? `<p class="small">${T("Il pezzo è molto piccolo: se il file è in centimetri o pollici, cambia l'unità qui sotto.")}</p>` : ""}
      <div class="row"><label>${T("Unità del file")} <select id="stl-unit" style="width:auto">${Object.keys(UNITS).map((k) => `<option value="${k}"${k === s.unit ? " selected" : ""}>${T(UNIT_LABEL[k])}</option>`).join("")}</select></label>
        <label>${T("Scala: {0}%", s.scale)} <input id="stl-scale" type="range" min="10" max="400" step="5" value="${s.scale}" style="width:160px"></label>
        <button type="button" class="btn ghost small" id="stl-real">📏 ${T("Scala da una misura reale")}</button></div></div>
    ${a.open ? `<div class="card"><h3>${T("Il file sembra avere dei buchi")}</h3><p class="small muted">${T("Posso provare a ripararlo da solo: chiudo i buchi, tolgo i triangoli doppi e giro le facce dal lato giusto. Il maker riceverà il file riparato.")}</p>
      <button type="button" class="btn ghost small" id="stl-fix">${T("Ripara il file")}</button></div>` : ""}
    <details class="card"><summary><strong>${T("Analisi del file")}</strong></summary>
      <p>${T("Difficoltà di stampa")}: <strong>${"●".repeat(dif)}${"○".repeat(5 - dif)}</strong></p>
      <p class="small">${a.overhangPct > 5 ? T("Servono supporti: {0}% della superficie sporge oltre 45°.", Math.round(a.overhangPct)) : T("Quasi niente sbalzi: di solito si stampa senza supporti.")}</p>
      <p class="small">${T("Appoggio sul piatto: {0} mm².", num(a.baseMm2, 0))} ${T("Altezza in stampa: {0} mm.", num(a.z, 0))}</p>
      <button type="button" class="btn ghost small" id="stl-orient">${T("Trova l'orientamento migliore")}</button><div id="stl-orient-res"></div>
      <h4>${T("Taglie dello stesso modello")}</h4><div class="row">${[["S", 70], ["M", 100], ["L", 130]].map(([l, pct]) => { const f = UNITS[s.unit] * pct / 100;
        return `<button type="button" class="chip${s.scale === pct ? " dark" : ""}" data-size="${pct}">${l} · ${num(raw.x * f, 0)}×${num(raw.y * f, 0)}×${num(raw.z * f, 0)}</button>`; }).join("")}</div>
      <p class="small muted">${T("Cambia la scala del pezzo: prezzo e tempi si aggiornano da soli. Per tre taglie diverse invia una richiesta per ognuna.")}</p>
      <label for="ai-q">${T("Chiedi qualcosa sul pezzo")}</label><input id="ai-q" maxlength="300" placeholder="${T("Es. entra in una scatola da 10 cm?")}">
      <button type="button" class="btn ghost small" id="ai-ask">✨ ${T("Chiedi all'AI")}</button><p id="ai-ans"></p>
      <h4>${T("Modifica il pezzo a parole")}</h4><label for="ai-e">${T("Cosa vuoi cambiare?")}</label><input id="ai-e" maxlength="200" placeholder="${T("Es. allungalo di 2 cm, aggiungi un foro da 5 mm")}">
      <button type="button" class="btn ghost small" id="ai-edit">✨ ${T("Modifica con l'AI")}</button><p id="ai-edit-res"></p>
      <p class="small muted">${T("Allunga, accorcia, ingrandisce, specchia e fa fori dritti. Controlla l'anteprima: se il risultato non ti piace, ricarica il file originale.")}</p></details>`;
    vw = viewer($("stl-canvas"));
    vw.set(s.pos);
    // 89: anteprima del colore scritto dal cliente
    const colEl = $("col");
    if (colEl) {
      vw.setColor(colEl.value);
      if (!colEl.dataset.pv) { colEl.dataset.pv = "1"; colEl.addEventListener("input", () => vw?.setColor?.(colEl.value)); }
    }
    onLeave(() => vw?.destroy());
    $("stl-change").onclick = async () => load(await pickFile(MODEL_ACCEPT));
    $("stl-del").onclick = () => { state.stl = null; changed(); };
    $("stl-unit").onchange = (e) => { s.unit = e.target.value; changed(); };
    const sc = $("stl-scale");
    sc.oninput = () => { sc.previousSibling.textContent = t("Scala: {0}%", sc.value) + " "; };
    sc.onchange = () => { s.scale = +sc.value; changed(); };
    $("stl-real").onclick = async () => {
      const base = { x: raw.x * UNITS[s.unit], y: raw.y * UNITS[s.unit], z: raw.z * UNITS[s.unit] };
      const r = await formBox({ title: t("Scala da una misura reale"), text: t("Misura il pezzo vero (o lo spazio dove deve entrare) e scrivi quanto deve venire: la scala si calcola da sola."),
        fields: [{ id: "ax", type: "select", value: "x", options: [["x", t("Larghezza")], ["y", t("Profondità")], ["z", t("Altezza")]] }, { id: "mm", label: t("Misura voluta (mm)"), required: true, max: 8 }], ok: t("Applica"),
        validate: (x) => { const v = parseDecimal(x.mm), pct = v ? Math.round((v / base[x.ax]) * 100) : 0; return pct >= 10 && pct <= 400 ? null : t("Servirebbe una scala del {0}%: si può scegliere tra 10% e 400%.", pct); } });
      if (!r) return;
      s.scale = Math.round((parseDecimal(r.mm) / base[r.ax]) * 100);
      changed();
      const n = scaled();
      toast(t("Scala {0}%: il pezzo diventa {1} × {2} × {3} mm", s.scale, num(n.x, 1), num(n.y, 1), num(n.z, 1)));
    };
    const fix = $("stl-fix");
    if (fix) fix.onclick = () => {
      fix.disabled = true; fix.textContent = t("Riparo…");
      setTimeout(() => {
        const r = repair(s.pos);
        s.pos = r.pos; s.modified = true; s._info = null;
        toast(r.failed ? t("Riparato in parte: {0} buchi chiusi, {1} troppo complicati. Il maker potrà sistemarlo.", r.closed, r.failed)
          : t("File riparato: {0} buchi chiusi, {1} triangoli tolti, {2} facce girate.", r.closed, r.removed, r.flipped));
        changed();
      }, 30);
    };
    root.querySelectorAll("[data-size]").forEach((b) => (b.onclick = () => { s.scale = +b.dataset.size; changed(); }));
    const facts = () => {
      const k = UNITS[s.unit] * s.scale / 100, n = analyze(s.pos), f = (x) => x.toFixed(1);
      return `File: ${s.name}. Real size in mm (width X, depth Y, height Z): ${f(a.x)} x ${f(a.y)} x ${f(a.z)}. Volume: ${a.cm3.toFixed(1)} cm3. Triangles: ${a.triangles}. ` +
        `Overhang surface: ${Math.round(n.overhangPct)}%. Print difficulty: ${difficulty(n)}/5. Height as printed: ${f(n.z * k)} mm.`;
    };
    const aiNeed = () => needAccount(t("Per chiedere all'AI serve un account gratuito."));
    $("ai-ask").onclick = async () => {
      const qq = $("ai-q").value.trim();
      if (qq.length < 3 || aiNeed()) return;
      const b = $("ai-ask"); b.disabled = true; b.textContent = t("Penso…");
      try { $("ai-ans").textContent = (await aiAssist("ask_file", { question: qq.slice(0, 300), facts: facts().slice(0, 1500) })).answer; }
      catch (e) { toast(errText(e)); } finally { b.disabled = false; b.textContent = "✨ " + t("Chiedi all'AI"); }
    };
    $("ai-edit").onclick = async () => {
      const ins = $("ai-e").value.trim();
      if (ins.length < 3 || aiNeed()) return;
      const b = $("ai-edit"); b.disabled = true; b.textContent = t("Modifico…");
      try {
        const plan = await aiAssist("edit_stl", { instruction: ins.slice(0, 200), facts: facts().slice(0, 800) });
        if (!plan.ops?.length) { $("ai-edit-res").textContent = plan.unsupported || plan.reply || t("Non ho capito cosa cambiare: prova a dirlo in modo più semplice."); return; }
        s.pos = await applyPlan(s.pos, plan.ops, UNITS[s.unit] * s.scale / 100);
        s.modified = true; s._info = null;
        const msg = (plan.reply || t("Fatto: il modello è stato modificato.")) + (plan.unsupported ? "\n" + plan.unsupported : "");
        changed();
        const det = root.querySelector("details"); if (det) det.open = true;
        if ($("ai-edit-res")) $("ai-edit-res").textContent = msg;
        toast(t("Fatto: il modello è stato modificato."));
      } catch (e) { toast(errText(e)); }
      finally { if ($("ai-edit")) { $("ai-edit").disabled = false; $("ai-edit").textContent = "✨ " + t("Modifica con l'AI"); } }
    };
    $("stl-orient").onclick = () => {
      const b = bestOrientation(s.pos);
      const now = analyze(s.pos);
      if (!b || b.i === 0) { $("stl-orient-res").innerHTML = `<p class="small">${T("L'orientamento attuale è già buono.")}</p>`; return; }
      const k = UNITS[s.unit] * s.scale / 100;
      $("stl-orient-res").innerHTML = `<p class="small">${T("Girandolo il pezzo passa da difficoltà {0} a {1}: sbalzi {2}% → {3}%, altezza {4} → {5} mm.", difficulty(now), difficulty(b.a), Math.round(now.overhangPct), Math.round(b.a.overhangPct), num(now.z * k, 0), num(b.a.z * k, 0))}</p>
        <button type="button" class="btn small" id="stl-orient-ok">${T("Usa questo orientamento")}</button>`;
      $("stl-orient-ok").onclick = () => { s.pos = b.pos; s.modified = true; s._info = null; toast(t("Pezzo girato: il maker riceverà il file già orientato")); changed(); };
    };
  }
  draw();
  return {
    info: () => (S() ? scaled() : null),
    /** Triangoli con unità e scala applicate (per lo slicing). */
    pos: () => { const s = S(); if (!s) return null; scaled(); return s._scaledPos; },
    /** Byte da caricare: il file originale, o quello riparato/girato. */
    async bytes() { const s = S(); return s.modified ? writeStl(s.pos, s.name) : s.file; },
    scaleNote() {
      const s = S();
      if (!s || (s.scale === 100 && s.unit === "mm")) return "";
      const a = scaled();
      return t("Stampa in scala {0}% (unità del file: {1}). Misure finali: {2}.", s.scale, t(UNIT_LABEL[s.unit]), sizeLabel(a.x, a.y, a.z));
    },
    /** Il maker riceve le misure del file originale: le dimensioni vanno scalate a mano. */
    shell: () => { const a = scaled(); return a ? shellFraction(a.cm3, a.areaMm2) : 0.3; },
  };
}

function addressFields(prefix = "a") {
  return `<div id="${prefix}-box"><label for="${prefix}1">${T("Nome e cognome")}</label><input id="${prefix}1" maxlength="100" autocomplete="name">
    <label for="${prefix}2">${T("Via e numero civico")}</label><input id="${prefix}2" maxlength="150" autocomplete="street-address">
    <div class="row"><div style="width:110px"><label for="${prefix}3">${T("CAP")}</label><input id="${prefix}3" maxlength="5" inputmode="numeric" autocomplete="postal-code"></div>
      <div class="grow"><label for="${prefix}4">${T("Città")}</label><input id="${prefix}4" maxlength="80" autocomplete="address-level2"></div>
      <div style="width:80px"><label for="${prefix}5">${T("Prov.")}</label><input id="${prefix}5" maxlength="2"></div></div>
    <label for="${prefix}6">${T("Telefono (per il corriere)")}</label><input id="${prefix}6" maxlength="30" inputmode="tel" autocomplete="tel"></div>`;
}
const readAddress = (p = "a") => ({ full_name: $(p + "1").value.trim(), street: $(p + "2").value.trim(), zip: $(p + "3").value.trim(), city: $(p + "4").value.trim(), province: $(p + "5").value.trim().toUpperCase(), phone: $(p + "6").value.trim() });
function addressError(a) {
  if (a.full_name.length < 3) return t("Scrivi nome e cognome per la spedizione.");
  if (a.street.length < 3) return t("Scrivi via e numero civico.");
  if (!/^\d{5}$/.test(a.zip)) return t("Il CAP deve avere 5 cifre.");
  if (a.city.length < 2) return t("Scrivi la città.");
  return null;
}
async function uploadRequestStl(id, body) {
  const path = `${myId()}/${id}.stl`;
  const { error } = await sb.storage.from("request-files").upload(path, body, { contentType: "application/octet-stream" });
  if (error) throw error;
  return path;
}
async function sendExtraFile(requestId, f) {
  const ext = (f.name.split(".").pop() || "stl").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "stl";
  const mime = { stl: "model/stl", "3mf": "model/3mf", obj: "model/obj", step: "model/step", stp: "model/step", iges: "model/iges", igs: "model/iges" }[ext] || "application/octet-stream";
  const path = `${myId()}/chat/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage.from("request-files").upload(path, f, { contentType: "application/octet-stream" });
  if (up.error) throw up.error;
  const original = f === state.stl?.original;
  await rpc("request_message_file", { p_id: requestId, p_path: path, p_name: f.name, p_size: f.size, p_mime: mime,
    p_caption: original ? t("File originale ({0}): lo STL della richiesta è stato creato da questo.", formatLabel(f.name)) : t("File aggiuntivo per questa richiesta") });
}

// ================================================================ Nuova richiesta a un maker
export async function newRequest(makerId) {
  makerId = makerId.toLowerCase();
  if (isGuest()) { location.hash = "#/accedi?next=" + encodeURIComponent("#/nuova/" + makerId); return; }
  setTitle(t("Richiedi una stampa"));
  const v = view();
  v.innerHTML = backBar(t("Richiedi una stampa"), "#/m/" + makerId) + loading(t("Carico il maker…"));
  const [{ data: m }, printersAll] = await Promise.all([
    sb.from("makers").select("*").eq("id", makerId).maybeSingle(),
    q(sb.from("maker_printers").select("*,model:printer_models(*)").eq("maker_id", makerId).eq("active", true)).catch(() => []),
  ]);
  const printers = printersAll.filter((p) => !p.model || p.model.status === "approved" || makerId === myId());
  if (makerId === myId()) { v.innerHTML = backBar(t("Richiedi una stampa"), "#/") + empty("🙂", t("Questo è il tuo profilo"), t("Non puoi chiedere una stampa a te stesso.")); return; }
  if (!m || !m.active || !printers.length) { v.innerHTML = backBar(t("Richiedi una stampa"), "#/") + empty("⏸️", t("Al momento non accetta richieste"), t("Questo maker è in pausa o non ha stampanti disponibili. Prova con un altro maker vicino a te."), `<a class="btn" href="#/">${T("Trova un maker")}</a>`); return; }
  const [firstPct, bonusPct, edu, loyalty, services, similar] = await Promise.all([
    rpcOr("first_order_pct", { p_maker: makerId }, 0), rpcOr("bonus_pct", {}, 0),
    m.edu_discount_pct > 0 ? rpcOr("edu_status", {}, null) : null, rpcOr("loyalty_status", { p_maker: makerId }, null),
    q(sb.from("maker_services").select("*").eq("maker_id", makerId)).catch(() => []), rpcOr("similar_makers", { p_maker: makerId }, []),
  ]);
  const eduPct = edu?.status === "approved" ? m.edu_discount_pct : null;
  const loyaltyPct = loyalty?.eligible && loyalty.pct > 0 ? loyalty.pct : null;
  const flashPct = m.flash_pct > 0 && m.flash_until && new Date(m.flash_until) > new Date() ? m.flash_pct : null;
  const today = new Date().toISOString().slice(0, 10);
  const away = m.away_to && m.away_to >= today ? (m.away_from && m.away_from > today ? t("In ferie dal {0} al {1}: se ti serve prima, scrivigli ora.", fmtDay(m.away_from), fmtDay(m.away_to)) : t("In ferie: rientra il {0}. Puoi scrivergli: le richieste partono al rientro.", fmtDay(m.away_to))) : "";
  const DKEY = "pp_draft_" + makerId;
  await import("./extra55.js").then((x) => x.draftPull55(DKEY, makerId)).catch(() => {});   // 46: bozza iniziata su un altro dispositivo
  const draft = (() => { try { return JSON.parse(localStorage.getItem(DKEY) || "null"); } catch (_) { return null; } })();
  const f = { printer: null, material: "", qty: 1, delivery: m.offers_pickup ? "pickup" : "shipping", urgent: false, date: "", layer: 0.2, infill: 15, walls: 2, promo: null, gift: false, services: new Set(), also: new Set(), extra: [] };

  v.innerHTML = `${backBar(t("Richiedi una stampa"), "#/m/" + makerId)}
    <div class="row" style="margin:6px 0 12px">${avatar(m.display_name, m.avatar_path)}<div><span class="small muted">${T("Richiesta a")}</span><br><strong translate="no">${esc(m.display_name)}</strong></div></div>
    ${draft ? `<div class="notice row" id="draft"><span class="grow">📝 ${T("Hai una bozza per questo maker")}${draft.fileName ? ` (<span translate="no">${esc(draft.fileName)}</span>)` : ""}</span><button class="btn ghost small" id="draft-ok">${T("Riprendi")}</button></div>` : ""}
    <div class="form-grid"><div>
    <div id="stlbox"></div>
    <div class="card"><h3>${T("Altri file")}</h3><p class="small muted">${T("Ti servono più pezzi diversi? Aggiungi qui gli altri file: il maker fa un'unica offerta.")}</p><div id="extra-list"></div>
      <button type="button" class="btn ghost small" id="extra-add">${T("Aggiungi un file STL")}</button></div>
    <h2>${T("Stampante")}</h2><div class="row" id="printers"></div><div id="fit"></div><div id="checks"></div><div id="slc"></div>
    <h2>${T("Materiale")}</h2><div class="row" id="mats"></div>
    <details class="small" id="adv"><summary>✨ ${T("Non sai quale scegliere? Chiedi all'AI")}</summary>
      <label for="adv-use">${T("A cosa serve l'oggetto?")}</label><input id="adv-use" maxlength="300" placeholder="${T("Es. un gancio per il giardino, sta al sole tutto il giorno")}">
      <button type="button" class="btn ghost small" id="adv-go">${T("Consigliami")}</button><p id="adv-res"></p></details>
    <p class="small"><a href="#/materiali">${T("Quale materiale scegliere?")}</a></p>
    <label for="col">${T("Colore")}</label><input id="col" maxlength="80"><p class="small muted" id="col-hint"></p>
    <label for="ncol">${T("Quanti colori nello stesso pezzo")}</label><select id="ncol">${[1, 2, 3, 4, 5, 6, 8, 12, 16].map((n) => `<option value="${n}">${n === 1 ? T("Un colore") : T("{0} colori (stampante multimateriale)", n)}</option>`).join("")}</select>
    <div class="row"><strong class="grow">${T("Quantità")}</strong><button type="button" class="btn ghost small" id="qm">−</button><strong id="qv" style="min-width:32px;text-align:center">1</strong><button type="button" class="btn ghost small" id="qp">+</button></div>
    <details><summary>${T("Opzioni avanzate: strato, riempimento, pareti")}</summary>
      <p class="small"><strong>${T("Altezza dello strato")}</strong></p><div class="row">${[[0.12, "Fine"], [0.16, "Buona"], [0.2, "Normale"], [0.28, "Veloce"]].map(([x, l]) => `<label class="chip"><input type="radio" name="layer" value="${x}"${x === 0.2 ? " checked" : ""}> ${T(l)} ${num(x, 2)} mm</label>`).join("")}</div>
      <p class="small"><strong>${T("Riempimento")}</strong></p><div class="row">${[10, 15, 20, 40, 60, 100].map((x) => `<label class="chip"><input type="radio" name="infill" value="${x}"${x === 15 ? " checked" : ""}> ${x}%</label>`).join("")}</div>
      <p class="small"><strong>${T("Pareti")}</strong></p><div class="row">${[2, 3, 4, 6].map((x) => `<label class="chip"><input type="radio" name="walls" value="${x}"${x === 2 ? " checked" : ""}> ${x}</label>`).join("")}</div>
      <p class="small" id="strength"></p>
      <p class="small muted">${T("Strati più sottili sono più belli ma più lenti; riempimento e pareti rendono il pezzo più robusto e un po' più caro. La stima si aggiorna da sola.")}</p></details>
    <h2>${T("Consegna")}</h2><div class="row">${m.offers_pickup ? `<label class="chip"><input type="radio" name="dl" value="pickup"${f.delivery === "pickup" ? " checked" : ""}> ${T("Ritiro di persona")}</label>` : ""}
      ${m.offers_shipping ? `<label class="chip"><input type="radio" name="dl" value="shipping"${f.delivery === "shipping" ? " checked" : ""}> ${T("Spedizione")}</label>` : ""}</div>
    <p class="small" id="pickup-line">${m.city ? "📍 " + T("Ritiro in zona {0}: l'indirizzo esatto lo concordate in chat.", m.city) : ""}</p>
    <div id="ship"><p class="ship-cost" id="shipcost"></p>${addressFields("a")}<p class="small muted">${T("Il maker vedrà l'indirizzo solo dopo che avrai accettato la sua offerta.")}</p></div>
    <div class="card"><label for="pdate" id="pdate-l"></label><input type="date" id="pdate" min="${today}">
      ${m.urgent_pct > 0 ? `<label class="check"><input type="checkbox" id="urgent"> ⚡ ${T("Urgente (+{0}%)", m.urgent_pct)} <span class="small muted">${T("Il maker lo mette in cima alla coda.")}</span></label>` : ""}</div>
    <label for="nt">${T("Note per il maker (facoltative)")}</label><textarea id="nt" maxlength="900" rows="3" placeholder="${T("Es. serve resistente al calore, finitura liscia, entro venerdì")}"></textarea>
    ${services.length || m.gift_enabled ? `<div class="card"><h3>${T("Servizi extra del maker")}</h3>
      ${services.map((s) => `<label class="check"><input type="checkbox" data-svc="${esc(s.id)}"> <span translate="no">${esc(s.name)}</span> · ${euro(s.price)} ${s.per_piece ? T("al pezzo") : T("a ordine")}</label>`).join("")}
      ${services.some((s) => s.per_piece) ? `<p class="small muted" id="svc-note"></p>` : ""}
      ${m.gift_enabled ? `<label class="check"><input type="checkbox" id="gift"> 🎁 ${T("È un regalo: confezione e biglietto")} · ${Number(m.gift_price) > 0 ? euro(m.gift_price) : T("gratis")}</label>
        <div id="gift-box" hidden><input id="gift-card" maxlength="200" placeholder="${T("Es. Buon compleanno Marco!")}" aria-label="${T("Biglietto (facoltativo)")}"><p class="small muted">${T("Il maker incarta il pezzo, scrive il biglietto e non mette il prezzo nel pacco.")}</p></div>` : ""}</div>` : ""}
    <div class="row"><input id="promo" maxlength="16" placeholder="${T("Codice sconto (facoltativo)")}" style="text-transform:uppercase" class="grow"><button type="button" class="btn ghost small" id="promo-ok">${T("Applica")}</button></div>
    <label class="check"><input type="checkbox" id="conf"> <span><strong>🔒 ${T("Richiesta riservata")}</strong><br><span class="small muted">${T("Il maker apre il file solo dopo aver accettato un accordo di riservatezza. Utile per prototipi e pezzi non ancora pubblici.")}</span></span></label>
    ${similar.length ? `<details class="card"><summary><strong>📨 ${T("Chiedi anche ad altri maker (fino a 3)")}</strong></summary><p class="small muted">${T("Mandi la stessa richiesta anche a loro e poi confronti le offerte. Accetti solo quella che preferisci.")}</p>
      ${similar.slice(0, 6).map((s) => `<label class="check"><input type="checkbox" data-also="${esc(s.id)}"> <strong translate="no">${esc(s.display_name)}</strong> <span class="small muted">${esc([s.city, km(s.distance_km), s.rating_count ? "★ " + num(s.rating_avg, 1) : ""].filter(Boolean).join(" · "))}</span></label>`).join("")}</details>` : ""}
    ${away ? `<p>🏖 ${esc(away)}</p>` : ""}${m.min_price > 0 ? `<p>💶 ${T("Ordine minimo {0} €", num(m.min_price))}</p>` : ""}
    </div><aside><div class="card sticky" id="est"></div>
      <p class="small muted">${T("Il maker vedrà il file, le tue scelte e il tuo nome, mai la tua email. Il pagamento per ora lo concordi direttamente con lui.")}</p>
      <p class="bad small" id="err" hidden></p><button class="btn wide" id="send" disabled>${T("Prima carica il file STL")}</button></aside></div>`;

  let slc = null;
  const stl = stlBox($("stlbox"), () => { pickPrinterForFile(); update(); drawExtra(); });
  // 108: dal 3MF, OBJ o STEP nasce lo STL; il file originale va al maker in chat insieme agli altri
  const extras = () => [...(state.stl?.original && !f.noOrig ? [state.stl.original] : []), ...f.extra];
  const mp = () => printers.find((p) => p.id === f.printer) || printers[0];
  const mats = () => { const p = mp(); return (p.materials?.length ? p.materials : p.model?.materials) || []; };
  function pickPrinterForFile() {
    const a = stl.info();
    if (!a || fitsIn(a, mp().model)) return;
    const ok = printers.find((p) => fitsIn(a, p.model));
    if (ok) { f.printer = ok.id; drawPrinters(); }
  }
  function drawPrinters() {
    $("printers").innerHTML = printers.map((p) => `<label class="chip"><input type="radio" name="pr" value="${esc(p.id)}"${p.id === mp().id ? " checked" : ""}> <span translate="no">${esc(p.nickname || (p.model ? p.model.brand + " " + p.model.model : t("Stampante")))}</span></label>`).join("");
    v.querySelectorAll("input[name=pr]").forEach((r) => (r.onchange = () => { f.printer = r.value; drawMats(); update(); }));
    drawMats();
  }
  function drawMats() {
    const list = mats();
    if (!list.includes(f.material)) f.material = list.find((x) => x === "PLA") || list[0] || "";
    $("mats").innerHTML = list.map((x) => `<label class="chip"><input type="radio" name="mat" value="${esc(x)}"${x === f.material ? " checked" : ""}> ${T(x)}</label>`).join("");
    v.querySelectorAll("input[name=mat]").forEach((r) => (r.onchange = () => { f.material = r.value; update(); }));
    const cols = mp().colors;
    $("col").placeholder = cols || t("Es. nero");
    $("col-hint").textContent = cols ? t("Disponibili: {0}", cols) : "";
  }
  function strength() {
    const mm = (f.material || "").toUpperCase();
    const base = /PC|NYLON|PA|CF/.test(mm) ? 0.85 : /PETG|ABS|ASA/.test(mm) ? 0.7 : /TPU/.test(mm) ? 0.65 : /RESIN/.test(mm) ? 0.45 : 0.6;
    const s = Math.min(1, base * (0.45 + 0.35 * (f.infill / 100) + 0.05 * f.walls));
    return "💪 " + t("Resistenza stimata") + ": " + (s < 0.35 ? t("Debole: va bene per oggetti decorativi") : s < 0.5 ? t("Normale: oggetti di uso quotidiano") : s < 0.65 ? t("Robusto: supporti, ganci, pezzi che lavorano") : t("Molto robusto: ricambi meccanici e pezzi sotto sforzo"));
  }
  const addOns = () => services.filter((s) => f.services.has(s.id)).reduce((a, s) => a + Number(s.price) * (s.per_piece ? f.qty : 1), 0) + (f.gift && m.gift_enabled ? Number(m.gift_price || 0) : 0);
  // 103: chiave del file e delle impostazioni, per sapere se lo slicing è ancora valido
  const posIds = new WeakMap();
  const sliceKey = () => {
    const s = state.stl, p = mp(), pos = stl.pos();
    if (!s || !pos || !p?.model) return null;
    if (!posIds.has(pos)) posIds.set(pos, Math.random().toString(36).slice(2));
    return [posIds.get(pos), p.model.id, f.material, f.layer, f.infill, f.walls].join("|");
  };
  function compute() {
    const a = stl.info(), p = mp();
    if (!a || !p.model) return null;
    const sliced = f.sliced && f.sliced.key === sliceKey() ? f.sliced.stats : null;
    const shipFn = (goods) => shipCost(m.ship_rates, a.x, a.y, a.z, f.qty, goods);
    const qd = sliced ? quoteFromSlice(sliced, { hourlyRate: Number(p.hourly_rate), gramRate: Number(p.gram_rate), quantity: f.qty, shipping: f.delivery === "shipping", shipFn })
      : quote({ model: p.model, hourlyRate: Number(p.hourly_rate), gramRate: Number(p.gram_rate), material: f.material, volumeCm3: a.cm3, heightMm: a.z,
      quantity: f.qty, shipping: f.delivery === "shipping", params: { shell: stl.shell(), infill: f.infill / 100 }, shipFn });
    if (!qd) return null;
    const qtyPct = m.qty_discount_pct > 0 && f.qty >= (m.qty_discount_min || 5) ? m.qty_discount_pct : null;
    const discounts = [qtyPct, firstPct > 0 ? firstPct : null, f.promo?.pct, bonusPct > 0 ? bonusPct : null, eduPct, flashPct, loyaltyPct].filter((x) => x > 0);
    const machineShare = qd.subtotal > 0 ? Math.min(1, qd.machineCost / qd.subtotal) : 0;
    const factor = qd.sliced ? 1 : 1 + (Math.min(2, Math.max(0.6, 0.2 / f.layer)) - 1) * machineShare + (f.walls - 2) * 0.04;   // con lo slicing strato e pareti sono già contati
    const urgent = f.urgent && m.urgent_pct > 0 ? 1 + m.urgent_pct / 100 : 1;
    const matF = Number(m.material_prices?.[f.material] || 1);
    const base = Math.max(Number(m.min_price || 0), round2(discounts.reduce((acc, pct) => (acc * (100 - pct)) / 100, qd.total * matF * factor * urgent)));
    return { qd, qtyPct, total: round2(base + addOns()) };
  }
  function update() {
    const a = stl.info(), p = mp();
    $("fit").innerHTML = a && p.model?.build_x ? (fitsIn(a, p.model) ? `<p class="small">✓ ${T("Il tuo modello entra ({0})", sizeLabel(a.x, a.y, a.z))}</p>`
      : `<p class="small bad">${T("Non entra: il pezzo misura {0}, il piano è {1}. Riduci la scala o dividilo in parti.", sizeLabel(a.x, a.y, a.z), sizeLabel(p.model.build_x, p.model.build_y, p.model.build_z))}</p>`) : "";
    const ch = a ? checks(a, 1, p.model) : [];
    $("checks").innerHTML = a ? `<div class="card"><h3>${T("Controllo del file")}</h3><p>${ch.some((c) => c.block) ? `<strong class="bad">${T("Ci sono problemi da risolvere prima di inviare.")}</strong>` : ch.length ? T("Si può stampare, ma guarda gli avvisi.") : "✓ " + T("Tutto a posto: il file è pronto.")}</p>
      ${ch.map((c) => `<p class="small${c.block ? " bad" : ""}">${c.block ? "⛔" : "⚠️"} ${esc(c.text)}</p>`).join("")}<p class="small muted">${T("Sono controlli automatici sulle misure del file: il maker lo verificherà comunque nel suo slicer.")}</p></div>` : "";
    $("strength").textContent = strength();
    const ship = f.delivery === "shipping";
    $("ship").hidden = !ship; $("pickup-line").hidden = ship;
    if (ship) { const sc = $("shipcost"), cr = a ? compute() : null; if (sc) sc.innerHTML = !cr ? "" : cr.qd.shipping === 0 ? `📦 ${T("Spedizione gratis (ordini sopra {0} €)", num(+m.ship_rates?.free_over || 0))}`
      : shipRatesOk(m.ship_rates) ? `📦 ${T("Spedizione {0} € · {1}", num(cr.qd.shipping), { s: t("pacco piccolo"), m: t("pacco medio"), l: t("pacco grande") }[shipSizeClass(a.x, a.y, a.z, f.qty)])}${m.ship_rates.free_over > 0 ? `<br><span class="small muted">${T("Gratis sopra {0} €", num(+m.ship_rates.free_over))}</span>` : ""}`
      : `📦 ${T("Spedizione stimata {0} €", num(cr.qd.shipping))}`; }
    $("pdate-l").textContent = "🗓 " + (ship ? t("Entro quando ti serve?") : t("Quando vorresti ritirarlo?"));
    const sn = $("svc-note"); if (sn) sn.textContent = t("I servizi \"al pezzo\" contano per {0} pezzi.", f.qty);
    const r = compute();
    $("est").innerHTML = r ? `<span class="small muted">${T("Stima")}</span><p class="big">≈ ${euro(r.total)}</p>
      <p class="small muted">${[r.qtyPct ? t("Sconto quantità del maker: −{0}%.", r.qtyPct) : "", firstPct > 0 ? t("Sconto prima stampa: −{0}%.", firstPct) : "", f.promo ? t("Codice {0}: −{1}%.", f.promo.code, f.promo.pct) : "",
        bonusPct > 0 ? t("Bonus invito: −{0}%.", bonusPct) : "", eduPct ? t("Sconto scuole e FabLab: −{0}%.", eduPct) : "", flashPct ? t("Offerta a tempo: −{0}%.", flashPct) : "", loyaltyPct ? t("Fedeltà: −{0}% su questa stampa.", loyaltyPct) : "",
        addOns() > 0 ? t("Extra: +{0} €.", num(addOns())) : "", r.qd.sliced ? t("Tempo e filamento dalla prova di stampa: {0}, {1} g.", fmtMinutes(r.qd.minutes), num(r.qd.grams, 0)) : "",
        t("Il prezzo finale te lo propone il maker: lo accetti tu prima che inizi a stampare.")].filter(Boolean).map(esc).join(" ")}</p>
      <p class="small">${f.delivery === "shipping" ? T("Pronto in ~{0} gg · a casa tua in ~{1} gg lavorativi", r.qd.readyInDays, r.qd.deliveryInDays) : T("Pronto da ritirare in ~{0} gg lavorativi", r.qd.readyInDays)}</p>
      <a class="small" href="#/aiuto">${T("Come si calcola il prezzo?")}</a>`
      : `<p class="muted">${a ? T("Per questa stampante mancano i dati per stimare il tempo.") : T("Carica il file STL per vedere la stima.")}</p>`;
    const btn = $("send");
    btn.disabled = !a; btn.textContent = a ? t("Invia richiesta") : t("Prima carica il file STL");
    slc?.refresh();
    saveDraft();
  }
  let dt;
  function saveDraft() {
    clearTimeout(dt);
    dt = setTimeout(() => {
      if (!$("col")) return;   // pagina già chiusa
      const d = { material: f.material, color: $("col").value, quantity: f.qty, delivery: f.delivery, notes: $("nt").value, ...readAddress("a"), fileName: state.stl?.name || "" };
      const empty = !d.color && !d.notes && !d.full_name && !d.street && d.quantity === 1 && !d.fileName;
      d._at = Date.now();
      try { empty ? localStorage.removeItem(DKEY) : localStorage.setItem(DKEY, JSON.stringify(d)); } catch (_) {}
      import("./extra55.js").then((x) => x.draftPush55(makerId, empty ? null : d)).catch(() => {});
    }, 600);
  }
  // collegamenti
  onLeave(() => clearTimeout(dt));
  drawPrinters();
  $("adv-go").onclick = async () => {
    const use = $("adv-use").value.trim();
    if (use.length < 3) return;
    if (needAccount(t("Per chiedere all'AI serve un account gratuito."))) return;
    const b = $("adv-go"); b.disabled = true; b.textContent = t("Ci penso…");
    try {
      const a = await aiAssist("material", { use: use.slice(0, 300), materials: mats() });
      const hit = mats().find((x) => x.toLowerCase() === String(a.material).toLowerCase());
      if (hit) { f.material = hit; drawMats(); update(); }
      $("adv-res").innerHTML = `<strong>${esc(t(a.material))}</strong>: ${esc(a.reason)}`;
    } catch (e) { toast(errText(e)); } finally { b.disabled = false; b.textContent = t("Consigliami"); }
  };
  $("qm").onclick = () => { if (f.qty > 1) { f.qty--; $("qv").textContent = f.qty; update(); } };
  $("qp").onclick = () => { if (f.qty < 50) { f.qty++; $("qv").textContent = f.qty; update(); } };
  v.querySelectorAll("input[name=layer]").forEach((r) => (r.onchange = () => { f.layer = +r.value; update(); }));
  v.querySelectorAll("input[name=infill]").forEach((r) => (r.onchange = () => { f.infill = +r.value; update(); }));
  v.querySelectorAll("input[name=walls]").forEach((r) => (r.onchange = () => { f.walls = +r.value; update(); }));
  v.querySelectorAll("input[name=dl]").forEach((r) => (r.onchange = () => { f.delivery = r.value; update(); }));
  ["col", "nt", "a1", "a2", "a3", "a4", "a5", "a6"].forEach((x) => $(x).addEventListener("input", saveDraft));
  $("a3").addEventListener("input", (e) => (e.target.value = e.target.value.replace(/\D/g, "").slice(0, 5)));
  $("a5").addEventListener("input", (e) => (e.target.value = e.target.value.replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase()));
  $("pdate").onchange = (e) => (f.date = e.target.value);
  $("urgent")?.addEventListener("change", (e) => { f.urgent = e.target.checked; update(); });
  v.querySelectorAll("[data-svc]").forEach((c) => (c.onchange = () => { c.checked ? f.services.add(c.dataset.svc) : f.services.delete(c.dataset.svc); update(); }));
  $("gift")?.addEventListener("change", (e) => { f.gift = e.target.checked; $("gift-box").hidden = !f.gift; update(); });
  v.querySelectorAll("[data-also]").forEach((c) => (c.onchange = () => {
    if (c.checked && f.also.size >= 3) { c.checked = false; return toast(t("Puoi sceglierne al massimo 3.")); }
    c.checked ? f.also.add(c.dataset.also) : f.also.delete(c.dataset.also);
  }));
  $("promo").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16); if (f.promo) { f.promo = null; $("promo-ok").textContent = t("Applica"); update(); } };
  $("promo-ok").onclick = async () => {
    const code = $("promo").value;
    if (code.length < 4 || f.promo) return;
    try { const pct = await rpc("promo_check", { p_maker: makerId, p_code: code }); f.promo = { code, pct }; $("promo-ok").textContent = "✓"; toast(t("Codice valido: −{0}%", pct)); update(); }
    catch (e) { toast(errText(e)); }
  };
  function drawExtra() {
    const el = $("extra-list");
    if (!el) return;
    const orig = state.stl?.original || null;
    if (f.origFor !== orig) { f.origFor = orig; f.noOrig = false; }
    el.innerHTML = (orig && !f.noOrig ? `<div class="row small"><span class="grow" translate="no">📎 ${esc(orig.name)}</span><span class="small muted">${T("file originale")}</span><button type="button" class="btn ghost small" data-rmo>✕</button></div>` : "")
      + f.extra.map((x, i) => `<div class="row small"><span class="grow" translate="no">📎 ${esc(x.name)}</span><button type="button" class="btn ghost small" data-rm="${i}">✕</button></div>`).join("");
    el.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { f.extra.splice(+b.dataset.rm, 1); drawExtra(); }));
    el.querySelector("[data-rmo]")?.addEventListener("click", () => { f.noOrig = true; drawExtra(); });
  }
  $("extra-add").onclick = async () => {
    const x = await pickFile(MODEL_ACCEPT);
    if (!x) return;
    if (!isModelName(x.name)) return toast(t("Scegli un file STL, 3MF, OBJ o STEP."));
    if (x.size > MAX_UPLOAD) return toast(t("File troppo grande (massimo 50 MB)."));
    f.extra.push(x); drawExtra();
  };
  drawExtra();
  slc = sliceCard($("slc"), () => {
    const key = sliceKey();
    return key ? { pos: stl.pos(), key, opts: sliceOptions(mp().model, f.material, { layer: f.layer, infill: f.infill, walls: f.walls }) } : null;
  }, (stats, key) => { const had = !!f.sliced; f.sliced = stats ? { stats, key } : null; if (had || stats) update(); });
  onLeave(() => slc.destroy());
  slc.refresh();
  const dok = $("draft-ok");
  if (dok) dok.onclick = () => {
    if (mats().includes(draft.material)) f.material = draft.material;
    f.qty = Math.min(50, Math.max(1, draft.quantity || 1)); $("qv").textContent = f.qty;
    if ((draft.delivery === "pickup" && m.offers_pickup) || (draft.delivery === "shipping" && m.offers_shipping)) { f.delivery = draft.delivery; v.querySelector(`input[name=dl][value=${f.delivery}]`).checked = true; }
    $("col").value = draft.color || ""; $("nt").value = draft.notes || "";
    [["a1", "full_name"], ["a2", "street"], ["a3", "zip"], ["a4", "city"], ["a5", "province"], ["a6", "phone"]].forEach(([id, k]) => ($(id).value = draft[k] || ""));
    $("draft").remove(); drawMats(); update();
  };
  update();

  $("send").onclick = async () => {
    const a = stl.info(), p = mp(), err = $("err");
    const ship = f.delivery === "shipping", addr = ship ? readAddress("a") : null;
    const problem = !a ? t("Carica il file STL del pezzo.")
      : !p ? t("Scegli una stampante.")
      : !fitsIn(a, p.model) ? t("Il pezzo non entra in questa stampante: riduci la scala o scegline un'altra.")
      : checks(a, 1, p.model).some((c) => c.block) ? t("Risolvi prima i problemi del file segnalati qui sopra.")
      : !f.material ? t("Scegli il materiale.")
      : ship ? addressError(addr) : null;
    err.hidden = !problem; err.textContent = problem || "";
    if (problem) return;
    const r = compute();
    const svc = services.filter((s) => f.services.has(s.id));
    const notes = [stl.scaleNote(), firstPct > 0 ? t("Prima stampa con te: sconto del {0}% come da profilo.", firstPct) : "", $("nt").value.trim(),
      f.layer !== 0.2 || f.infill !== 15 || f.walls !== 2 ? t("Opzioni scelte: strato {0} mm, riempimento {1}%, {2} pareti.", num(f.layer, 2), f.infill, f.walls) : "",
      f.urgent && m.urgent_pct > 0 ? t("⚡ Urgente: +{0}% per metterlo in cima alla coda.", m.urgent_pct) : "",
      f.date ? t("Data preferita: {0}.", fmtDay(f.date)) : "",
      [svc.length ? t("Servizi extra: {0}.", svc.map((s) => s.name + " " + euro(Number(s.price) * (s.per_piece ? f.qty : 1))).join(", ")) : "",
        f.gift && m.gift_enabled ? t("🎁 È un regalo: confezione regalo e niente prezzo nel pacco.") + ($("gift-card")?.value.trim() ? " " + t("Biglietto: «{0}»", $("gift-card").value.trim()) : "") : "",
        flashPct ? t("Offerta a tempo: −{0}%.", flashPct) : "", loyaltyPct ? t("Fedeltà: −{0}% su questa stampa.", loyaltyPct) : ""].filter(Boolean).join(" "),
      extras().length ? t("File in più nella chat: {0}.", extras().length) : ""].filter(Boolean).join("\n").slice(0, 1000);
    const btn = $("send");
    btn.disabled = true; btn.textContent = t("Invio in corso…");
    const id = crypto.randomUUID();
    let path = null;
    try {
      await weaponGate(state.stl);   // sicurezza: niente armi
      const body = await stl.bytes();
      if (body.size > MAX_UPLOAD) throw new Error("PP: " + t("Il file supera 50 MB: esportalo con meno dettagli e riprova."));
      path = await uploadRequestStl(id, body);
      const base = { p_file_name: state.stl.name, p_file_size: body.size, p_material: f.material, p_color: $("col").value.trim(), p_quantity: f.qty, p_delivery: f.delivery,
        p_est_volume: round2(a.cm3), p_size_x: round2(a.x), p_size_y: round2(a.y), p_size_z: round2(a.z), p_address: addr };
      const ncol = +($("ncol")?.value || 1);
      const notesC = ncol > 1 ? [t("🎨 Multicolore: {0} colori nello stesso pezzo (AMS/MMU)", ncol), notes].filter(Boolean).join("\n").slice(0, 1000) : notes;
      await rpc("create_request", { p_id: id, p_maker: makerId, p_printer: p.id, p_file_path: path, p_notes: notesC, p_est_total: r?.total ?? null, ...base });
      path = null;
      if ($("conf")?.checked) await rpc("request_set_confidential", { p_id: id, p_on: true }).catch(() => {});   // 125: prima delle copie
      if (f.promo) await rpc("promo_redeem", { p_request: id, p_code: f.promo.code }).catch(() => {});
      if (bonusPct > 0) await rpc("bonus_use", { p_request: id }).catch(() => {});
      if ((f.urgent && m.urgent_pct > 0) || f.date) await rpc("request_set_prefs", { p_request: id, p_urgent: f.urgent && m.urgent_pct > 0, p_date: f.date || null }).catch(() => {});
      for (const x of extras()) await sendExtraFile(id, x).catch(() => {});
      notify(id);
      // copie per gli altri maker scelti
      let copies = 0;
      for (const oid of f.also) {
        try {
          const { data: om } = await sb.from("makers").select("id,active,offers_pickup,offers_shipping").eq("id", oid).maybeSingle();
          if (!om?.active || (f.delivery === "shipping" && !om.offers_shipping) || (f.delivery === "pickup" && !om.offers_pickup)) continue;
          const ops = (await q(sb.from("maker_printers").select("id,materials,model:printer_models(status)").eq("maker_id", oid).eq("active", true))).filter((x) => x.model?.status === "approved");
          const op = ops.find((x) => (x.materials || []).some((mm) => mm.toLowerCase() === f.material.toLowerCase())) || ops[0];
          if (!op) continue;
          const cid = crypto.randomUUID(), cpath = await uploadRequestStl(cid, body);
          try { await rpc("create_request", { p_id: cid, p_maker: oid, p_printer: op.id, p_file_path: cpath, p_notes: (notes + "\n" + t("(Richiesta mandata anche ad altri maker.)")).trim().slice(0, 1000), p_est_total: null, ...base }); }
          catch (e) { await sb.storage.from("request-files").remove([cpath]); throw e; }
          for (const x of extras()) await sendExtraFile(cid, x).catch(() => {});
          notify(cid);
          copies++;
        } catch (_) {}
      }
      clearTimeout(dt);
      try { localStorage.removeItem(DKEY); } catch (_) {}
      import("./extra55.js").then((x) => x.draftPush55(makerId, null)).catch(() => {});
      state.stl = null;
      toast(copies ? t("Richiesta inviata a {0} e ad altri {1} maker", m.display_name, copies) : t("Richiesta inviata a {0}", m.display_name));
      location.hash = "#/chat/" + id;
    } catch (e) {
      if (path) await sb.storage.from("request-files").remove([path]).catch(() => {});
      err.hidden = false; err.textContent = errText(e);
      btn.disabled = false; btn.textContent = t("Invia richiesta");
    }
  };
}

// ================================================================ Richieste aperte
function countdown(iso) {
  const left = Math.floor((new Date(iso) - Date.now()) / 60000);
  return "⏱ " + (left <= 0 ? t("Tempo scaduto: scegli un'offerta") : left < 60 ? t("Scade tra {0} min", left) : left < 2880 ? t("Scade tra {0} h {1} min", Math.floor(left / 60), left % 60) : t("Scade tra {0} giorni", Math.floor(left / 1440)));
}
export async function openRequests() {
  if (requireAccount(t("Accedi per vedere richieste, offerte e messaggi."))) return;
  setTitle(t("Richieste aperte"));
  const tab = new URLSearchParams(location.hash.split("?")[1] || "").get("t") === "near" ? "near" : "mine";
  const isMaker = !!state.maker;
  const v = view();
  v.innerHTML = `${backBar(t("Richieste aperte"), "#/richieste", `<a class="btn small" href="#/aperte/nuova">${T("Nuova richiesta aperta")}</a>`)}
    <div class="segs"><a class="seg${tab === "mine" ? " on" : ""}" href="#/aperte">${T("Le mie")}</a>${isMaker ? `<a class="seg${tab === "near" ? " on" : ""}" href="#/aperte?t=near">${T("Vicino a me (maker)")}</a>` : ""}</div><div id="ol"></div>`;
  if (tab === "near" && isMaker) return nearOpen();
  let open = null;
  const load = async () => {
    let list;
    try { list = await rpc("my_open_requests"); } catch (e) { $("ol").innerHTML = empty("⚠️", t("Non riesco a caricare"), errText(e)); return; }
    const offers = open ? await rpcOr("open_request_offers", { p_id: open }, []) : [];
    $("ol").innerHTML = list.length ? list.map((o) => `<div class="card"><div class="row"><div class="grow"><strong translate="no">${esc(o.file_name)}</strong>
        <div class="small muted">${esc(t(o.material))} × ${o.quantity} · ${o.delivery === "shipping" ? T("Spedizione") : T("Ritiro")} · <span translate="no">${esc(o.city || "")}</span></div></div>
        ${o.status === "open" ? chip(T("Aperta"), "dark") : o.status === "assigned" ? chip(T("Maker scelto"), "green") : chip(T("Chiusa"))}</div>
      <p><strong>${o.offer_count === 0 ? T("Ancora nessuna offerta: i maker vicini ricevono la tua richiesta.") : o.offer_count === 1 ? T("1 offerta · {0} €", num(o.best_price || 0)) : T("{0} offerte · dalla più bassa {1} €", o.offer_count, num(o.best_price || 0))}</strong></p>
      ${o.status === "open" ? `<p class="small">${esc(countdown(o.expires_at))}</p>` : ""}
      ${o.status === "assigned" && o.request_id ? `<a class="btn wide" href="#/chat/${esc(o.request_id)}">${T("Apri la richiesta")}</a>`
        : o.status === "open" ? `<div class="row">${o.quantity > 50 ? `<button class="btn small" data-x="split" data-id="${esc(o.id)}" ${o.offer_count ? "" : "disabled"}>🧩 ${T("Dividi tra i maker")}</button>` : ""}<button class="btn small${o.quantity > 50 ? " ghost" : ""}" data-x="toggle" data-id="${esc(o.id)}" ${o.offer_count ? "" : "disabled"}>${open === o.id ? T("Nascondi offerte") : T("Vedi offerte")}</button>
          <button class="btn ghost small" data-x="close" data-id="${esc(o.id)}">${T("Chiudi")}</button></div>` : ""}
      ${open === o.id ? offerCompare(offers) : ""}${open === o.id ? [...offers].sort((a, b) => a.price - b.price).map((x, i) => `<div class="offer-row">${i === 0 && offers.length > 1 ? `<p class="small"><strong>🏆 ${T("Offerta più bassa")}</strong></p>` : ""}
        <div class="row">${avatar(x.maker_name)}<div class="grow"><strong translate="no">${esc(x.maker_name)}</strong><br><span class="small">${x.rating_count ? `★ ${num(x.rating_avg, 1)} (${x.rating_count})` : T("Nuovo")}</span></div><strong class="big">${euro(x.price)}</strong></div>
        <p class="small muted">${esc([x.printer_name, t("pronta il {0}", fmtDay(x.ready_date)), x.distance_km != null ? km(x.distance_km) : ""].filter(Boolean).join(" · "))}</p>
        ${x.note ? `<p translate="no">“${esc(x.note)}”</p>` : ""}<div class="row"><button class="btn small" data-x="choose" data-id="${esc(x.id)}|${esc(x.maker_name)}|${x.price}">${T("Scegli")}</button><a class="btn ghost small" href="#/m/${esc(x.maker_id)}">${T("Profilo")}</a></div></div>`).join("") : ""}</div>`).join("")
      : empty("📣", t("Nessuna richiesta aperta"), t("Pubblica il tuo file: i maker vicini ti mandano un'offerta e tu scegli la migliore."), `<a class="btn" href="#/aperte/nuova">${T("Pubblica una richiesta")}</a>`);
    $("ol").querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => {
      const id = b.dataset.id;
      if (b.dataset.x === "toggle") { open = open === id ? null : id; load(); }
      if (b.dataset.x === "close") { try { await rpc("open_request_close", { p_id: id }); load(); } catch (e) { toast(errText(e)); } }
      if (b.dataset.x === "split") seriesSplit(id, load);
      if (b.dataset.x === "choose") {
        const [oid, name, price] = id.split("|");
        if (!await confirmBox({ title: t("Scegli {0} per {1} €?", name, num(+price)), text: t("La richiesta passa a questo maker, già confermata: potrà iniziare a stampare. Le altre offerte vengono chiuse."), ok: t("Scegli") })) return;
        try { const rid = await rpc("open_request_choose", { p_offer: oid }); toast(t("Maker scelto!")); notify(rid); location.hash = "#/chat/" + rid; } catch (e) { toast(errText(e)); }
      }
    }));
  };
  await load();
  every(20000, load);
}

/** Piccola serie (idea 49): mostra come verrebbe divisa e, se il cliente conferma, crea una richiesta per ogni maker. */
async function seriesSplit(id, reload) {
  let plan;
  try { plan = await rpc("open_series_plan", { p_id: id }); } catch (e) { toast(errText(e)); return; }
  const dl = dialog(`<h2>🧩 ${T("Dividi la serie tra i maker")}</h2>
    <p>${T("{0} pezzi su {1} coperti · totale {2}", plan.covered, plan.quantity, euro(plan.total))}</p>
    <div class="list">${plan.parts.map((x) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(x.maker_name)}</strong><br>
      <span class="small muted">${T("{0} pezzi · {1} al pezzo · pronti il {2}", x.quantity, euro(x.unit_price), fmtDay(x.ready_date))}</span></span><strong>${euro(x.price)}</strong></div>`).join("")}</div>
    ${plan.missing > 0 ? `<div class="notice">⚠️ ${T("Mancano {0} pezzi: puoi aspettare altre offerte o partire solo con questi.", plan.missing)}</div>` : ""}
    <p class="small muted">${T("Scelgo prima le offerte più convenienti per pezzo e, a parità, i maker con voto più alto. Ogni maker riceve una richiesta già confermata con la sua parte.")}</p>
    <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${plan.missing > 0 ? T("Parti con {0} pezzi", plan.covered) : T("Conferma la divisione")}</button></div>`);
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-ok]").onclick = async (e) => {
    e.currentTarget.disabled = true;
    try {
      const n = await rpc("open_series_split", { p_id: id, p_partial: plan.missing > 0 });
      dl.close(); toast(t("Serie divisa tra {0} maker: trovi le richieste in Richieste.", n)); reload();
    } catch (err) { toast(errText(err)); e.currentTarget.disabled = false; }
  };
}

async function nearOpen() {
  const printers = await q(sb.from("maker_printers").select("id,nickname,model:printer_models(brand,model)").eq("maker_id", myId()).eq("active", true)).catch(() => []);
  const load = async () => {
    let list;
    try { list = await rpc("open_requests_near"); } catch (e) { $("ol").innerHTML = empty("⚠️", t("Non riesco a caricare"), errText(e)); return; }
    $("ol").innerHTML = list.length ? list.map((o) => `<div class="card"><strong translate="no">${esc(o.file_name)}</strong>
      <p class="small muted">${esc([`${t(o.material)} × ${o.quantity}`, o.color, o.delivery === "shipping" ? t("Spedizione") : t("Ritiro"), [o.city, o.distance_km != null ? km(o.distance_km) : ""].filter(Boolean).join(" · ")].filter(Boolean).join(" · "))}</p>
      ${o.size_x != null ? `<p class="small">${T("Misure")}: ${esc(sizeLabel(o.size_x, o.size_y, o.size_z))}</p>` : ""}${o.est_volume_cm3 != null ? `<p class="small">${T("Volume del pezzo")}: ${num(o.est_volume_cm3, 1)} cm³</p>` : ""}
      ${o.notes ? `<p translate="no">“${esc(o.notes)}”</p>` : ""}<p class="small"><strong>${o.offer_count === 0 ? T("Nessuna offerta per ora: sii il primo!") : T("{0} offerte già fatte", o.offer_count)}</strong> · ${esc(countdown(o.expires_at))}</p>
      ${o.my_price != null ? chip(T("La tua offerta: {0} €", num(o.my_price)), "dark") : ""}
      ${o.reverse_auction ? `<p class="small reverse-note">🔻 ${o.best_price != null ? T("Asta al ribasso: l'offerta più bassa è {0} €. Per entrare fai meno.", num(+o.best_price)) : T("Asta al ribasso: fai la prima offerta.")}</p>` : ""}
      <div class="row">${o.quantity > 50 ? `<p class="small">🧩 ${T("Piccola serie: puoi offrirti per una parte dei pezzi.")}</p>` : ""}<button class="btn small" data-offer="${esc(o.id)}" data-qty="${o.quantity}">${o.my_price == null ? T("Fai un'offerta") : T("Cambia offerta")}</button><button class="btn ghost small" data-file="${esc(o.file_path)}" data-name="${esc(o.file_name)}">⬇ ${T("File")}</button></div></div>`).join("")
      : empty("📍", t("Nessuna richiesta aperta vicino a te"), t("Quando qualcuno nella tua zona pubblica un file, lo trovi qui. Mettiti \"Disponibile ora\" dal Profilo per farti trovare."));
    $("ol").querySelectorAll("[data-file]").forEach((b) => (b.onclick = async () => { try { const { data, error } = await sb.storage.from("request-files").download(b.dataset.file); if (error) throw error; saveBlob(data, b.dataset.name); rpc("file_opened", { p_path: b.dataset.file }).catch(() => {}); toast(t("File salvato")); } catch (e) { toast(errText(e)); } }));
    $("ol").querySelectorAll("[data-offer]").forEach((b) => (b.onclick = async () => {
      if (!printers.length) return toast(t("Non hai stampanti attive: aggiungine una dal Profilo."));
      const seriesQty = +b.dataset.qty || 0, isSeries = seriesQty > 50;
      const r = await formBox({ title: t("La tua offerta"), fields: [
        { id: "p", label: t("Stampante"), type: "select", value: printers[0].id, options: printers.map((x) => [x.id, x.nickname || (x.model ? x.model.brand + " " + x.model.model : "")]) },
        ...(isSeries ? [{ id: "qty", label: t("Quanti pezzi puoi fare (su {0})", seriesQty), type: "number", value: String(seriesQty), min: 1, maxv: seriesQty, required: true }] : []),
        { id: "price", label: isSeries ? t("Prezzo per i tuoi pezzi (€)") : t("Prezzo totale (€)"), required: true },
        { id: "d", label: t("Pronta tra"), type: "select", value: "3", options: [1, 2, 3, 5, 7, 10, 14].map((n) => [n, n === 1 ? t("1 giorno") : t("{0} giorni", n)]) },
        { id: "n", label: t("Nota per il cliente (facoltativa)"), type: "textarea", max: 500 }], ok: t("Invia offerta"),
        validate: (x) => { const pr = parseDecimal(x.price); return pr > 0 && pr <= 10000 ? null : t("Scrivi un prezzo valido, es. 12,50."); } });
      if (!r) return;
      try {
        const ready = new Date(Date.now() + +r.d * 864e5).toISOString().slice(0, 10);
        if (isSeries) await rpc("open_series_offer", { p_id: b.dataset.offer, p_printer: r.p, p_quantity: Math.round(r.qty), p_price: parseDecimal(r.price), p_ready: ready, p_note: r.n || "" });
        else await rpc("open_request_offer", { p_id: b.dataset.offer, p_printer: r.p, p_price: parseDecimal(r.price), p_ready: ready, p_note: r.n || "" });
        toast(t("Offerta inviata")); load();
      } catch (e) { toast(errText(e)); }
    }));
  };
  await load();
  every(30000, load);
}

export async function newOpenRequest() {
  if (isGuest()) { location.hash = "#/accedi?next=" + encodeURIComponent("#/aperte/nuova"); return; }
  setTitle(t("Nuova richiesta aperta"));
  const v = view();
  const f = { tech: "FDM", material: "PLA", qty: 1, delivery: "pickup", radius: 30, hours: 168, lat: null, lng: null };
  v.innerHTML = `${backBar(t("Nuova richiesta aperta"), "#/aperte")}
    <p class="muted">${T("Pubblica il file: i maker entro il raggio scelto ti mandano un prezzo e tu scegli il migliore. Il file lo vedono solo i maker, mai il tuo indirizzo.")}</p>
    <div class="form-grid"><div><div id="stlbox"></div>
    <h2>${T("Materiale")}</h2><div class="row">${[["FDM", "Filamento"], ["Resina", "Resina"]].map(([k, l]) => `<label class="chip"><input type="radio" name="tech" value="${k}"${k === "FDM" ? " checked" : ""}> ${T(l)}</label>`).join("")}</div><div class="row" id="mats"></div>
    <label for="col">${T("Colore (facoltativo)")}</label><input id="col" maxlength="80">
    <label for="qty">${T("Quantità")}</label><input id="qty" type="number" min="1" max="500" value="1" style="width:100px">
    <p class="small muted">${T("Oltre 50 pezzi diventa una piccola serie: più maker possono prenderne una parte e tu la dividi tra loro con un tocco.")}</p>
    <h2>${T("Consegna")}</h2><div class="row"><label class="chip"><input type="radio" name="dl" value="pickup" checked> ${T("Ritiro di persona")}</label><label class="chip"><input type="radio" name="dl" value="shipping"> ${T("Spedizione")}</label></div>
    <div id="ship" hidden>${addressFields("b")}<p class="small muted">${T("L'indirizzo lo vede solo il maker che scegli, dopo la scelta.")}</p></div>
    <h2>${T("Dove sei")}</h2><div class="row"><input id="place" class="grow" maxlength="80" placeholder="${T("Città")}"><button type="button" class="btn ghost small" id="gps">📍 ${T("Usa la mia posizione")}</button></div><p class="small muted" id="gps-l"></p>
    <h3>${T("Maker entro")}</h3><div class="row">${[10, 30, 60, 100, 300].map((r) => `<label class="chip"><input type="radio" name="rad" value="${r}"${r === 30 ? " checked" : ""}> ${r} km</label>`).join("")}</div><p class="small" id="rad-hint" hidden>${T("Con un raggio così ampio conviene la spedizione.")}</p>
    <h3>${T("Per quanto tempo accetti offerte")}</h3><div class="row">${[[24, "⚡ " + t("24 ore (asta lampo)")], [72, t("3 giorni")], [168, t("7 giorni")]].map(([h, l]) => `<label class="chip"><input type="radio" name="hrs" value="${h}"${h === 168 ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div>
    <p class="small muted">${T("Alla fine ti avvisiamo con il numero di offerte e la più bassa: scegli tu il maker.")}</p>
    <label class="row"><input type="checkbox" id="rev"> 🔻 ${T("Asta al ribasso")}</label>
    <p class="small muted">${T("I maker vedono l'offerta più bassa e per entrare devono fare meno.")}</p>
    <label for="nt">${T("Note per i maker (facoltative)")}</label><textarea id="nt" maxlength="900" rows="3"></textarea></div>
    <aside><p class="bad small" id="err" hidden></p><button class="btn wide" id="send">${T("Pubblica la richiesta")}</button></aside></div>`;
  const stl = stlBox($("stlbox"), () => {});
  const drawMats = () => {
    const list = f.tech === "Resina" ? MATERIALS.RESIN : MATERIALS.FDM;
    if (!list.includes(f.material)) f.material = list[0];
    $("mats").innerHTML = list.map((x) => `<label class="chip"><input type="radio" name="mat" value="${esc(x)}"${x === f.material ? " checked" : ""}> ${T(x)}</label>`).join("");
    v.querySelectorAll("input[name=mat]").forEach((r) => (r.onchange = () => (f.material = r.value)));
  };
  drawMats();
  v.querySelectorAll("input[name=tech]").forEach((r) => (r.onchange = () => { f.tech = r.value; drawMats(); }));
  v.querySelectorAll("input[name=dl]").forEach((r) => (r.onchange = () => { f.delivery = r.value; $("ship").hidden = f.delivery !== "shipping"; }));
  v.querySelectorAll("input[name=rad]").forEach((r) => (r.onchange = () => { f.radius = +r.value; $("rad-hint").hidden = f.radius < 300; }));
  v.querySelectorAll("input[name=hrs]").forEach((r) => (r.onchange = () => (f.hours = +r.value)));
  $("place").oninput = () => { f.lat = f.lng = null; $("gps-l").textContent = ""; };
  $("gps").onclick = () => {
    if (!navigator.geolocation) return toast(t("Posizione non disponibile: scrivi la tua città."));
    navigator.geolocation.getCurrentPosition(async (p) => {
      f.lat = p.coords.latitude; f.lng = p.coords.longitude;
      $("gps-l").textContent = t("La mia posizione");
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=${f.lat}&lon=${f.lng}`).then((x) => x.json());
        const c = r.address?.city || r.address?.town || r.address?.village || "";
        if (c && !$("place").value) $("place").value = c;
      } catch (_) {}
    }, () => toast(t("Posizione non disponibile: scrivi la tua città.")));
  };
  $("send").onclick = async () => {
    const a = stl.info(), err = $("err"), place = $("place").value.trim(), ship = f.delivery === "shipping", addr = ship ? readAddress("b") : null;
    const problem = !a ? t("Carica il file STL del pezzo.") : checks(a, 1, null).some((c) => c.block) ? t("Risolvi prima i problemi del file segnalati qui sopra.")
      : !place && f.lat == null ? t("Indica dove sei: usa la tua posizione o scrivi la città.") : ship ? addressError(addr) : null;
    err.hidden = !problem; err.textContent = problem || "";
    if (problem) return;
    const btn = $("send");
    btn.disabled = true; btn.textContent = t("Pubblico…");
    let path = null;
    try {
      let { lat, lng } = f;
      if (lat == null) {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it,sm,va,ch,es&q=${encodeURIComponent(place)}`).then((r) => r.json()).catch(() => []);
        if (!res[0]) throw new Error("PP: " + t("Non trovo \"{0}\": prova con città e provincia.", place));
        lat = +res[0].lat; lng = +res[0].lon;
      }
      await weaponGate(state.stl);   // sicurezza: niente armi
      const body = await stl.bytes();
      if (body.size > MAX_UPLOAD) throw new Error("PP: " + t("Il file supera 50 MB: esportalo con meno dettagli e riprova."));
      const id = crypto.randomUUID();
      path = await uploadRequestStl(id, body);
      await rpc("open_request_create", { p_id: id, p_file_path: path, p_file_name: state.stl.name, p_file_size: body.size, p_material: f.material, p_color: $("col").value.trim(),
        p_quantity: Math.min(50, Math.max(1, +$("qty").value || 1)), p_delivery: f.delivery, p_notes: [stl.scaleNote(), $("nt").value.trim()].filter(Boolean).join("\n").slice(0, 1000),
        p_est_volume: round2(a.cm3), p_size_x: round2(a.x), p_size_y: round2(a.y), p_size_z: round2(a.z), p_lat: lat, p_lng: lng, p_city: place, p_radius_km: f.radius, p_address: addr });
      path = null;
      if (f.hours !== 168) await rpc("open_request_set_duration", { p_id: id, p_hours: f.hours }).catch(() => {});
      const wanted = Math.min(500, Math.max(1, +$("qty").value || 1));
      if (wanted > 50) await rpc("open_request_set_series", { p_id: id, p_quantity: wanted });
      else if ($("rev")?.checked) await rpc("open_request_set_reverse", { p_id: id, p_on: true }).catch(() => {});
      pushCall({ open_request_id: id });
      state.stl = null;
      toast(t("Richiesta pubblicata: i maker vicini possono farti un'offerta."));
      location.hash = "#/aperte";
    } catch (e) {
      if (path) await sb.storage.from("request-files").remove([path]).catch(() => {});
      err.hidden = false; err.textContent = errText(e);
      btn.disabled = false; btn.textContent = t("Pubblica la richiesta");
    }
  };
}

// ================================================================ Pagamenti (Stripe)
// La pagina Stripe si apre nella stessa scheda; al ritorno l'indirizzo porta ?session=cs_… e qui controllo com'è andata.
// Se si arriva dall'app Android (from=app), dopo il pagamento si dice di tornare all'app.
const hashParams = () => new URLSearchParams((location.hash.split("?")[1] || ""));
const payStatus = (s) => ({ paid: [T("Trattenuto"), ""], releasing: [T("Trattenuto"), ""], released: [T("Pagato al maker"), "dark"], refunded: [T("Rimborsato"), ""] }[s] || [esc(s), ""]);
const kindLabel = (k) => ({ full: t("Stampa"), deposit: t("Acconto"), balance: t("Saldo"), tip: t("Mancia"), gift: t("Buono regalo") }[k] || k);

export const payCall = (body) => import("./extra51.js").then((x) => x.payEdge({ ...body, language: lang, from: "web" }));
/** Ritorno da Stripe partito dall'app Android: il browser di solito non ha l'accesso, quindi dico solo di tornare all'app. */
export function appReturn(title, backHref) {
  const p = hashParams();
  if (p.get("from") !== "app") return false;
  const ok = !p.get("cancelled") && (p.get("session") || p.get("stripe") === "done");
  setTitle(t(title));
  view().innerHTML = backBar(t(title), backHref) + `<div class="narrow">${appBanner(ok, p.get("stripe") ? t("Conto Stripe aggiornato") : null)}</div>`;
  return true;
}
/** Torno da Stripe: controllo il pagamento e pulisco l'indirizzo. */
async function backFromStripe(hashBase) {
  const p = hashParams();
  const session = p.get("session");
  if (p.get("cancelled")) { history.replaceState(null, "", "#" + hashBase); toast(t("Pagamento annullato: non ti è stato addebitato nulla.")); return null; }
  if (!session) return null;
  history.replaceState(null, "", "#" + hashBase);
  try {
    const r = await payCall({ action: "confirm", session_id: session });
    if (r?.request_id) notify(r.request_id);
    return { ok: ["paid", "released", "releasing"].includes(r?.status), kind: r?.kind };
  } catch (e) { toast(errText(e)); return { ok: false }; }
}
const appBanner = (ok, title) => `<div class="card" style="text-align:center"><p class="big">${ok ? "✅" : "↩️"}</p>
  <h2>${title ? esc(title) : ok ? T("Pagamento riuscito") : T("Pagamento non completato")}</h2>
  <p>${T("Puoi chiudere questa pagina e tornare all'app PrintPrompt: lì trovi tutto aggiornato.")}</p></div>`;

export async function payments() {
  if (appReturn("Pagamenti", "#/profilo")) return;
  if (requireAccount(t("Per i pagamenti serve un account gratuito."))) return;
  setTitle(t("Pagamenti"));
  const v = view();
  v.innerHTML = backBar(t("Pagamenti"), "#/profilo") + loading();
  const back = await backFromStripe("/pagamenti");
  if (back?.ok && back.kind === "gift") toast(t("Buono regalo pronto: trovi il codice qui sotto."));
  const [credit, moves, gifts] = await Promise.all([rpcOr("my_credit", {}, 0), rpcOr("my_payments", {}, []), rpcOr("my_gift_cards", {}, [])]);
const cb = await rpcOr("my_cashback_status", {}, null);
  const cashback = cb ? `<div class="card"><h3>🔁 ${T("Cashback clienti abituali")}</h3><p class="small">${+cb.orders >= 5 ? T("Attivo: ricevi il 2% in credito su ogni ordine pagato con carta.") : T("Dal 5° ordine pagato nell'app ricevi il 2% in credito. Ordini fatti: {0} su 5.", cb.orders)}</p>${+cb.earned > 0 ? `<p class="small muted">${T("Guadagnato finora: {0}", euro(+cb.earned))}</p>` : ""}</div>` : "";
  v.innerHTML = `${backBar(t("Pagamenti"), "#/profilo")}<div class="narrow">
    <div class="card"><h2>${T("Credito PrintPrompt")}</h2><p class="big">${euro(credit || 0)}</p>
      <p class="small muted">${T("Lo usi per pagare le stampe. Arriva dai buoni regalo e dai rimborsi.")}</p>
      <div class="row"><input id="gcode" class="grow" placeholder="${T("Codice del buono")}" maxlength="20" style="text-transform:uppercase"><button class="btn" id="redeem">${T("Usa")}</button></div></div>
    <h2>${T("Metodi di pagamento")}</h2>
    <div class="list"><div class="mrow"><span class="mrow-ico">💳</span><span class="grow"><strong>${T("Carta, Google Pay, Apple Pay, PayPal")}</strong><br><span class="small muted">${T("Su una pagina sicura di Stripe. PrintPrompt non vede i dati della carta.")}</span></span>${chip(T("Attivo"), "dark")}</div>
      <div class="mrow"><span class="mrow-ico">💬</span><span class="grow"><strong>${T("Accordo con il maker")}</strong><br><span class="small muted">${T("Contanti al ritiro o bonifico: vi accordate in chat")}</span></span>${chip(T("Attivo"), "dark")}</div></div>
    <div class="notice">🛡️ ${T("Quando paghi nell'app, PrintPrompt tiene i soldi e li gira al maker solo dopo la consegna. Se la richiesta viene annullata, ti vengono restituiti.")}</div>
    ${cashback}<h2>${T("Buoni regalo")}</h2>
    <div class="card"><p class="small">${T("Regala una stampa 3D: chi riceve il codice lo trasforma in credito.")}</p>
      <div class="row">${[10, 25, 50, 100].map((a) => `<button class="btn ghost gamt" data-a="${a}">${a} €</button>`).join("")}</div>
      <label for="gto">${T("Per chi (facoltativo)")}</label><input id="gto" maxlength="60">
      <label for="gmsg">${T("Messaggio (facoltativo)")}</label><input id="gmsg" maxlength="300">
      <button class="btn wide" id="gbuy" disabled>${T("Compra il buono")}</button></div>
    ${gifts.length ? `<div class="list">${gifts.map((g) => `<div class="mrow"><span class="mrow-ico">🎁</span><span class="grow"><strong translate="no">${esc(g.code)}</strong> · ${euro(g.amount)}<br>
      <span class="small muted">${g.to_name ? T("Per {0}", g.to_name) + " · " : ""}${g.status === "redeemed" ? T("Già usato") : T("Da usare")}</span></span>
      ${g.status === "active" ? `<button class="btn ghost gshare" data-c="${esc(g.code)}" data-a="${esc(g.amount)}">↗</button>` : ""}</div>`).join("")}</div>` : ""}
    <h2>${T("Promozioni")}</h2><a class="mrow" href="#/invita"><span class="mrow-ico">🎁</span><span class="grow"><strong>${T("Invita amici")}</strong><br><span class="small muted">${T("Condividi il tuo codice invito")}</span></span><span>›</span></a>
    <h2>${T("Movimenti")}</h2>
    ${moves.length ? `<div class="list">${moves.map((m) => {
      const [st, cls] = payStatus(m.status);
      const href = m.request_id ? `#/chat/${esc(m.request_id)}` : "#/pagamenti";
      return `<a class="mrow" href="${href}"><span class="grow"><strong translate="no">${esc(kindLabel(m.kind))} · ${esc(m.title)}</strong><br>
        <span class="small muted">${esc(m.other_name)}${m.other_name ? " · " : ""}${esc(fmtWhen(m.created_at))}${m.on_hold ? " · " + T("in verifica") : ""}</span></span>
        <span style="text-align:right"><strong>${m.role === "maker" ? "+" + euro(m.maker_amount) : euro(m.amount)}</strong><br>${chip(st, cls)}</span></a>`;
    }).join("")}</div>` : `<p class="muted">${T("Nessun pagamento per ora.")}</p>`}</div>`;
  $("redeem").onclick = async () => {
    try { const a = await rpc("gift_redeem", { p_code: $("gcode").value }); toast(t("Aggiunti {0} al tuo credito", euro(a))); payments(); } catch (e) { toast(errText(e)); }
  };
  let amount = 0;
  v.querySelectorAll(".gamt").forEach((b) => b.onclick = () => {
    amount = +b.dataset.a; v.querySelectorAll(".gamt").forEach((x) => x.classList.toggle("ghost", x !== b)); $("gbuy").disabled = false;
    $("gbuy").textContent = t("Compra il buono da {0}", euro(amount));
  });
  $("gbuy").onclick = async () => {
    $("gbuy").disabled = true;
    try { const r = await payCall({ action: "gift", amount, to_name: $("gto").value, message: $("gmsg").value }); openExternal(r.url); }
    catch (e) { toast(errText(e)); $("gbuy").disabled = false; }
  };
  v.querySelectorAll(".gshare").forEach((b) => b.onclick = () => share(t("Buono regalo PrintPrompt"), location.origin + location.pathname + "#/pagamenti",
    t("Ti ho regalato {0} per una stampa 3D su PrintPrompt. Codice: {1} (Profilo → Pagamenti → Usa)", euro(b.dataset.a), b.dataset.c)));
}

export async function checkout(id) {
  if (appReturn("Pagamento", "#/chat/" + id)) return;
  if (requireAccount(t("Per i pagamenti serve un account gratuito."))) return;
  setTitle(t("Pagamento"));
  const v = view();
  v.innerHTML = backBar(t("Pagamento"), "#/chat/" + id) + loading();
  const back = await backFromStripe("/pagamento/" + id);
  if (back?.ok) toast(t("Pagamento riuscito. PrintPrompt lo tiene fino alla consegna."));
  const [d, s] = await Promise.all([rpcOr("request_detail", { p_id: id.toLowerCase() }, null), rpcOr("request_pay_state", { p_id: id.toLowerCase() }, null)]);
  if (!d || !s) { v.innerHTML = backBar(t("Pagamento"), "#/richieste") + empty("⚠️", t("Richiesta non disponibile")); return; }
  const price = Number(s.price || d.offer_price || d.est_total || 0);
  const credit = Number(s.my_credit || 0);
  const dueNow = (kind) => kind === "deposit" ? +s.deposit_amount : +s.due;
  let kind = s.paid > 0 ? "balance" : "full";

  const releaseText = s.held > 0 ? (s.release_after ? T("Il maker riceverà i soldi il {0}, se non segnali problemi.", fmtDateTime(s.release_after)) : T("PrintPrompt tiene {0} fino alla consegna.", euro(s.held))) : "";
  v.innerHTML = `${backBar(t("Pagamento"), "#/chat/" + id)}<div class="narrow">
    <div class="card" style="text-align:center"><span class="small muted">${s.due > 0 ? T("Da pagare") : T("Pagato")}</span><p class="big">${euro(s.due > 0 ? s.due : s.paid)}</p>
      <p class="small" translate="no">${esc(t("{0} · {1} × {2} · {3}", d.maker_name, d.quantity, d.file_name, t(d.material)))}</p></div>
    <h2>${T("Riepilogo")}</h2><table class="calc"><tr><td>${T("Stampa (offerta del maker)")}</td><td>${euro(price)}</td></tr>
      <tr><td>${T("Consegna")}</td><td>${d.delivery === "shipping" ? T("Spedizione") : T("Ritiro di persona")}</td></tr>
      <tr><td>${T("Commissione PrintPrompt")}</td><td>${T("inclusa ({0}%)", s.commission_pct)}</td></tr>
      ${s.paid > 0 ? `<tr><td>${T("Già pagato")}</td><td>− ${euro(s.paid)}</td></tr>` : ""}
      ${s.tips > 0 ? `<tr><td>${T("Mancia")}</td><td>${euro(s.tips)}</td></tr>` : ""}
      <tr><th>${T("Da pagare")}</th><th>${euro(s.due)}</th></tr></table>
    ${releaseText ? `<div class="notice">🛡️ ${releaseText}</div>` : ""}
    <div id="payBox"></div>
    <div id="tipBox"></div>
    <a class="btn ghost wide" href="#/chat/${esc(id)}">${T("Accordati in chat con {0}", d.maker_name)}</a></div>`;

  const box = $("payBox");
  if (s.can_pay && !s.maker_ready) {
    box.innerHTML = `<div class="notice">ℹ️ ${T("{0} non riceve ancora pagamenti con carta. Per ora paghi come vi accordate in chat.", d.maker_name)}</div>`;
  } else if (s.can_pay) {
    const draw = () => {
      const total = dueNow(kind);
      const useCredit = $("useCredit")?.checked ?? credit > 0;
      const card = Math.max(0, total - (useCredit ? Math.min(credit, total) : 0));
      box.innerHTML = `<h2>${T("Come vuoi pagare")}</h2>
        ${s.deposit_allowed ? `<div class="list"><label class="mrow"><input type="radio" name="pk" value="full" ${kind === "full" ? "checked" : ""}><span class="grow"><strong>${T("Tutto ora")}</strong><br><span class="small muted">${euro(s.due)}</span></span></label>
          <label class="mrow"><input type="radio" name="pk" value="deposit" ${kind === "deposit" ? "checked" : ""}><span class="grow"><strong>${T("Acconto del 30%")}</strong><br><span class="small muted">${T("{0} ora, il resto prima della consegna", euro(s.deposit_amount))}</span></span></label></div>` : ""}
        ${credit > 0 ? `<label class="row"><input type="checkbox" id="useCredit" ${useCredit ? "checked" : ""}> <span>${T("Usa il credito PrintPrompt ({0})", euro(credit))}</span></label>` : ""}
        <div class="notice">🛡️ ${T("PrintPrompt tiene i soldi e li gira al maker solo dopo la consegna. Se la richiesta viene annullata, ti vengono restituiti.")}</div>
        <button class="btn wide" id="payBtn">${card > 0 ? T("Paga {0} € con carta", num(card)) : T("Paga con il credito")}</button>
        <p class="small muted center">${T("Carta, Google Pay, Apple Pay o PayPal, su una pagina sicura di Stripe.")}</p>`;
      box.querySelectorAll("input[name=pk]").forEach((r) => r.onchange = () => { kind = r.value; draw(); });
      $("useCredit")?.addEventListener("change", draw);
      $("payBtn").onclick = async () => {
        $("payBtn").disabled = true;
        try {
          const r = await payCall({ action: "checkout", request_id: id.toLowerCase(), kind, use_credit: !!$("useCredit")?.checked });
          if (r.url) openExternal(r.url); else { notify(id); toast(t("Pagato con il credito.")); checkout(id); }
        } catch (e) { toast(errText(e)); $("payBtn").disabled = false; }
      };
    };
    draw();
  } else if (s.due <= 0 && s.paid > 0) {
    box.innerHTML = `<p class="center">✅ ${T("Stampa pagata")}</p>`;
  } else if (!["accepted", "printing", "ready", "completed"].includes(s.status)) {
    box.innerHTML = `<div class="notice">ℹ️ ${T("Potrai pagare dopo aver accettato l'offerta del maker.")}</div>`;
  }

  if (s.can_tip && s.maker_ready) {
    const tb = $("tipBox");
    tb.innerHTML = `<h2>${T("Lascia una mancia")}</h2><p class="small muted">${T("Va tutta a {0}.", d.maker_name)}</p>
      <div class="row">${[2, 5, 10].map((a) => `<button class="btn ghost tip" data-a="${a}">${a} €</button>`).join("")}<input id="tipOther" type="number" min="1" max="200" step="1" placeholder="${T("Altro")}" style="width:90px"></div>`;
    const go = async (a) => {
      if (!(a >= 1)) return;
      try { const r = await payCall({ action: "checkout", request_id: id.toLowerCase(), kind: "tip", tip: a, use_credit: credit > 0 }); if (r.url) openExternal(r.url); else { toast(t("Grazie! Mancia inviata.")); checkout(id); } }
      catch (e) { toast(errText(e)); }
    };
    tb.querySelectorAll(".tip").forEach((b) => b.onclick = () => go(+b.dataset.a));
    $("tipOther").onchange = () => go(Math.round(+$("tipOther").value));
  }
}

/** Riquadro "Ricevi pagamenti con carta" per la pagina Guadagni del maker. */
export async function payoutCard() {
  if (hashParams().get("stripe")) history.replaceState(null, "", "#/maker/guadagni");
  let a = await rpcOr("my_payout_account", {}, null);
  if (a?.connected && !a.transfers_enabled) {
    const fresh = await payCall({ action: "connect_status" }).catch(() => null);
    if (fresh) a = await rpcOr("my_payout_account", {}, a);
  }
  if (!a) return "";
  const money = `<p class="small">${T("Trattenuti in attesa di consegna: {0} · già girati a te: {1}", euro(a.held), euro(a.released))}</p>`;
  if (a.transfers_enabled) {
    return `<div class="card"><h3>💳 ${T("Pagamenti con carta attivi")}</h3>${money}
      <p class="small muted">${T("I clienti possono pagarti con carta. Ricevi il prezzo meno la commissione del 12% dopo la consegna; Stripe lo versa sul tuo conto in banca.")}</p>
      <button class="btn ghost" id="stripeDash">${T("Versamenti e conto bancario")}</button></div>`;
  }
  return `<div class="card"><h3>💳 ${T("Ricevi pagamenti con carta")}</h3>${a.connected ? money : ""}
    <p class="small">${a.connected ? T("Mancano alcuni dati su Stripe: completali per ricevere i pagamenti.") : T("Collega un conto Stripe gratuito: i clienti pagano nell'app e tu ricevi i soldi in banca dopo la consegna, senza contestazioni sul pagamento.")}</p>
    <button class="btn" id="stripeConnect">${a.connected ? T("Completa su Stripe") : T("Collega Stripe")}</button></div>`;
}
export function payoutCardWire() {
  $("stripeConnect")?.addEventListener("click", async (e) => {
    e.target.disabled = true;
    try {
      if (!(await import("./extra51.js").then((x) => x.reauth(t("Per collegare o cambiare il conto dove ricevi i soldi scrivi la tua password."))))) { e.target.disabled = false; return; }
      const r = await payCall({ action: "connect" }); openExternal(r.url);
    } catch (err) { toast(errText(err)); e.target.disabled = false; }
  });
  $("stripeDash")?.addEventListener("click", async () => {
    try { const r = await payCall({ action: "dashboard" }); openExternal(r.url, { newTab: true }); } catch (err) { toast(errText(err)); }
  });
}

// ================================================================ Ordine di gruppo
export async function groupPage(code) {
  setTitle(t("Ordine di gruppo"));
  const v = view();
  if (!code) {
    v.innerHTML = `${backBar(t("Ordine di gruppo"), "#/")}<div class="narrow card"><label for="gc">${T("Codice del gruppo")}</label><input id="gc" maxlength="6" style="text-transform:uppercase">
      <p class="small muted">${T("Inserisci il codice di 6 caratteri che ti hanno mandato. Più pezzi si ordinano insieme, più è facile arrivare allo sconto quantità del maker.")}</p><button class="btn" id="go">${T("Apri")}</button></div>`;
    $("go").onclick = () => { const c = $("gc").value.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (c.length === 6) location.hash = "#/g/" + c; };
    return;
  }
  code = code.toUpperCase();
  v.innerHTML = backBar(t("Ordine di gruppo"), "#/") + loading();
  const g = await rpcOr("group_info", { p_code: code }, null);
  if (!g) { v.innerHTML = backBar(t("Ordine di gruppo"), "#/") + empty("👥", t("Codice del gruppo non valido.")); return; }
  const missing = Math.max(0, (g.discount_min || 0) - (g.total || 0));
  v.innerHTML = `${backBar(t("Ordine di gruppo"), "#/")}<div class="narrow">
    ${g.photo_path ? `<img src="${esc(photoUrl(g.photo_path))}" alt="" style="width:100%;max-height:260px;object-fit:cover;border-radius:14px">` : ""}
    <h1 translate="no">${esc(g.title)}${g.variant ? " (" + esc(g.variant) + ")" : ""}</h1><p>${T("{0} € al pezzo · {1}", num(g.price), g.maker_name)}</p>
    <div class="card"><p><strong>${T("{0} pezzi da {1} persone", g.total || 0, g.members || 0)}</strong></p>
      <p>${g.discount_pct > 0 ? (missing === 0 ? "🎉 " + T("Sconto quantità raggiunto: −{0}% per tutti", g.discount_pct) : T("Ne mancano {0} per lo sconto del {1}%", missing, g.discount_pct)) : `<span class="small">${T("Questo maker non ha uno sconto quantità: ordinate comunque insieme in un colpo solo.")}</span>`}</p>
      <p class="small muted">${g.status === "open" ? T("Si chiude {0}", fmtDateTime(g.deadline)) : T("Gruppo chiuso: gli ordini sono partiti.")}</p></div>
    ${g.status === "open" ? `<div class="row"><label class="grow" for="gq">${T("I tuoi pezzi")}</label><input id="gq" type="number" min="1" max="50" value="${g.my_quantity || 1}" style="width:100px"></div>
      <button class="btn wide" id="join">${g.my_quantity != null ? T("Aggiorna i miei pezzi") : T("Partecipa")}</button>
      <button class="btn ghost wide" id="inv">↗ ${T("Invita amici")}</button>
      ${g.is_creator ? `<button class="btn ghost wide" id="close">${T("Chiudi ora e manda gli ordini")}</button>` : ""}` : ""}
    <p class="small muted" style="text-align:center" translate="no">${esc(g.code)}</p></div>`;
  $("join")?.addEventListener("click", async () => {
    if (needAccount(t("Per gli ordini di gruppo serve un account gratuito."))) return;
    try { await rpc("group_join", { p_code: g.code, p_quantity: Math.min(50, Math.max(1, +$("gq").value || 1)) }); toast(t("Ci sei!")); groupPage(code); } catch (e) { toast(errText(e)); }
  });
  $("inv")?.addEventListener("click", () => share(t("Ordine di gruppo"), location.origin + location.pathname + "#/g/" + g.code, t("Ordiniamo insieme \"{0}\" su PrintPrompt: codice {1}", g.title, g.code)));
  $("close")?.addEventListener("click", async () => {
    try { const n = await rpc("group_close", { p_code: g.code }); toast(t("Ordini inviati: {0}", n)); groupPage(code); } catch (e) { toast(errText(e)); }
  });
}
/** Avvia un ordine di gruppo da un oggetto della vetrina. */
export async function startGroup(itemId, quantity, variant) {
  if (needAccount(t("Per gli ordini di gruppo serve un account gratuito."))) return;
  try { const code = await rpc("group_create", { p_item: itemId, p_quantity: quantity, p_variant: variant, p_days: 3 }); location.hash = "#/g/" + code; } catch (e) { toast(errText(e)); }
}
