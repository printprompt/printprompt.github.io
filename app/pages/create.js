// PrintPrompt web — 114 · Crea con l'AI (CreateScreen e AiSession dell'app): descrivi l'oggetto, l'AI scrive il
// codice OpenSCAD, il tuo computer lo costruisce in 3D. Misure regolabili gratis, modifiche, foto, testo, "I miei modelli".
import {
  sb, state, t, T, esc, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, setTitle, backBar, empty, loading,
  confirmBox, formBox, dialog, needAccount, requireAccount, onLeave, fmtWhen, num, saveBlob, pickFile, uploadPhoto, photo, hasRoute,
} from "../core.js";
import { aiModel } from "../ai.js";
import { render, warmUp, parseParams, withValue, snap, cleanText, templateCode } from "../scad.js";
import { readStl } from "../slicer.js";
import { analyze, viewer, size as sizeLabel } from "../stl.js";

// ---------------------------------------------------------------- la sessione (resta anche cambiando pagina)
const S = {
  designId: crypto.randomUUID(), title: "", scad: "", status: null, message: "", chat: [], params: [],
  stl: null, pos: null, info: null, buildError: null, buildLog: "", phase: "idle", error: null, quota: null, firstBuild: true,
};
const busy = () => S.phase !== "idle";
const onCreatePage = () => /^#\/crea(\?|$)/.test(location.hash || "");
function changed() { if (onCreatePage()) draw(); }
function reset() {
  Object.assign(S, { designId: crypto.randomUUID(), title: "", scad: "", status: null, message: "", chat: [], params: [], stl: null, pos: null, info: null, buildError: null, buildLog: "", error: null, phase: "idle" });
}
export const fileName = () => ((S.title || "modello").replace(/[^A-Za-z0-9àèéìòù _-]/g, "").trim() || "modello").slice(0, 40) + ".stl";
const updateQuota = (remaining) => { if (remaining != null && S.quota && !S.quota.unlimited) S.quota = { ...S.quota, remaining }; };
async function refreshQuota() { if (!isGuest()) { S.quota = await rpcOr("ai_my_quota", {}, S.quota); changed(); } }

/** Costruisce il modello nel browser. true = riuscito. */
async function build(save) {
  const code = S.scad;
  let r;
  try { r = await render(code); }
  catch (e) { S.buildError = errText(e); S.buildLog = S.buildError; return false; }
  if (code !== S.scad) return true;   // nel frattempo hai cambiato una misura: conta l'ultima
  S.firstBuild = false;
  if (!r.ok) {
    S.buildLog = r.log || "";
    S.buildError = r.firstError ? t("OpenSCAD: {0}", r.firstError) : t("Il modello è venuto vuoto: nessuna forma da stampare.");
    return false;
  }
  try {
    S.pos = readStl(r.stl.buffer.slice(r.stl.byteOffset, r.stl.byteOffset + r.stl.byteLength));
    S.info = analyze(S.pos);
  } catch (e) { S.buildLog = r.log; S.buildError = errText(e); return false; }
  S.stl = r.stl; S.buildError = null; S.buildLog = "";
  if (save) await saveDesign();
  return true;
}
async function saveDesign() {
  if (!S.scad || isGuest()) return;
  await q(sb.from("ai_designs").upsert({ id: S.designId, title: (S.title || t("Modello")).slice(0, 80), scad: S.scad, chat: S.chat.slice(-30) })).catch(() => {});
}
async function ask(kind, prompt, photoPath) {
  const text = prompt.trim();
  if (busy() || text.length < 3) return;
  S.phase = "thinking"; S.error = null;
  if (kind === "create") { S.designId = crypto.randomUUID(); S.chat = []; S.scad = ""; S.params = []; S.stl = null; S.pos = null; S.info = null; S.buildError = null; S.title = ""; }
  changed();
  warmUp().catch(() => {});   // il motore 3D si prepara mentre l'AI pensa
  try {
    const reply = await aiModel({ kind, prompt: text, code: S.scad, history: S.chat, designId: S.designId, photoPath });
    S.chat = [...S.chat, { role: "user", text }, { role: "assistant", text: reply.message || t("Fatto.") }].slice(-30);
    if (reply.title) S.title = reply.title.slice(0, 60);
    S.message = reply.message || ""; S.status = reply.status;
    updateQuota(reply.remaining);
    if (reply.status === "model" && reply.scad) {
      S.scad = reply.scad; S.params = parseParams(S.scad);
      S.phase = "building"; changed();
      if (!(await build(true))) { S.phase = "thinking"; changed(); await runRepair(); }
    }
  } catch (e) { S.error = errText(e); }
  finally { S.phase = "idle"; changed(); }
}
async function runRepair() {
  const reply = await aiModel({ kind: "repair", code: S.scad, error: S.buildLog.slice(-1500), history: [], designId: S.designId });
  updateQuota(reply.remaining);
  if (reply.status === "model" && reply.scad) {
    S.scad = reply.scad; S.params = parseParams(S.scad);
    S.phase = "building"; changed();
    if (!(await build(true))) S.error = t("L'AI ha scritto un modello che non riesco a costruire. Prova a chiederlo con parole diverse.");
  } else S.error = reply.message || t("L'AI non è riuscita a correggere il modello.");
}
async function repair() {
  if (busy() || !S.scad) return;
  S.phase = "thinking"; S.error = null; changed();
  try { await runRepair(); } catch (e) { S.error = errText(e); } finally { S.phase = "idle"; changed(); }
}
let paramTimer = null;
function setParam(p, value) {
  if (S.phase === "thinking") return;
  S.scad = withValue(S.scad, p, value);
  S.params = parseParams(S.scad);
  clearTimeout(paramTimer);
  paramTimer = setTimeout(async () => {
    S.phase = "building"; changed();
    try { await build(true); } finally { S.phase = "idle"; changed(); }
  }, 350);
}
/** Riapre un modello salvato e lo ricostruisce nel browser (senza chiamare l'AI). */
export async function openDesign(d) {
  reset();
  Object.assign(S, { designId: d.id, title: d.title, scad: d.scad, chat: d.chat || [], status: "model", params: parseParams(d.scad) });
  S.message = [...S.chat].reverse().find((x) => x.role === "assistant")?.text || "";
  location.hash = "#/crea";
  S.phase = "building"; changed();
  try { await build(false); } finally { S.phase = "idle"; changed(); }
}
/** Il modello va alla richiesta: lo prende la pagina del maker / nuova richiesta. */
function useForQuote() {
  if (!S.stl) return;
  const file = new File([S.stl], fileName(), { type: "model/stl" });
  state.stl = { name: fileName(), file, pos: S.pos, modified: false, unit: "mm", scale: 100, tiny: false };
  toast(t("Modello pronto: scegli un maker per vedere prezzo e tempi"));
  location.hash = "#/";
}

// ---------------------------------------------------------------- pagina
let vw = null;
export async function create() {
  setTitle(t("Crea con l'AI"));
  const pre = new URLSearchParams(location.hash.split("?")[1] || "").get("p");
  if (pre && !S.scad && !S.chat.length) S.draft = pre.slice(0, 600);
  onLeave(() => { vw?.destroy(); vw = null; });
  draw();
  if (!S.quota) refreshQuota();
  if (!isGuest()) setTimeout(() => warmUp().catch(() => {}), 1500);   // il motore 3D si scarica una volta sola
}

const quotaLine = () => {
  const qq = S.quota;
  if (!qq) return "";
  return `<p class="small muted">${qq.unlimited ? T("Creazioni senza limiti (account amministratore)") : !qq.enabled ? T("L'assistente AI è in pausa per questo mese")
    : qq.remaining === 0 ? T("Hai usato le {0} creazioni di oggi: domani ne avrai altre", qq.daily_limit) : qq.remaining === 1 ? T("Ti resta 1 creazione oggi (su {0})", qq.daily_limit)
    : qq.remaining > qq.daily_limit ? T("Ti restano {0} creazioni (con i bonus invito)", qq.remaining) : T("Ti restano {0} creazioni oggi (su {1})", qq.remaining, qq.daily_limit)}</p>`;
};
const mic = (target) => (window.SpeechRecognition || window.webkitSpeechRecognition) ? `<button type="button" class="btn ghost small" data-mic="${target}" aria-label="${T("Detta")}">🎤</button>` : "";

function draw() {
  const v = view();
  vw?.destroy(); vw = null;
  const hasModel = !!S.scad, thinking = S.phase === "thinking", building = S.phase === "building";
  const left = [];
  if (S.chat.length) {
    left.push(`<div class="card ai-chat">${S.chat.map((x) => `<div class="bubble ${x.role === "user" ? "me" : "other"}"><span translate="no">${esc(x.text)}</span></div>`).join("")}</div>`);
  }
  if (busy()) left.push(`<div class="card row"><span class="spinner"></span><div class="grow"><strong>${thinking ? T("L'AI sta disegnando il modello…") : T("Costruisco il modello 3D…")}</strong>
    <p class="small muted">${thinking ? T("Di solito ci vogliono 20–60 secondi. Puoi cambiare scheda: continua lo stesso.") : S.firstBuild ? T("La prima volta scarico il motore 3D (circa 11 MB): poi è subito pronto.") : T("Qualche secondo: lo calcola il tuo computer.")}</p></div></div>`);
  if (S.error) left.push(`<p class="bad">${esc(S.error)}</p>`);
  if (!busy() && S.status === "question") {
    left.push(`<div class="card"><label for="ans">${T("La tua risposta")}</label><div class="row"><textarea id="ans" class="grow" rows="2" maxlength="600"></textarea>${mic("ans")}</div>
      <button class="btn" data-x="answer">${T("Rispondi")}</button></div>`);
  }
  if (!hasModel || S.status === "refuse" || S.status === "question") {
    const first = !S.chat.length;
    left.push(`<div class="card"><h2>${first ? T("Descrivi l'oggetto") : T("Descrivi un altro oggetto")}</h2>
      ${first ? `<p class="muted">${T("L'AI lo disegna in 3D. Poi puoi cambiarne le misure e chiedere un preventivo ai maker vicini a te.")}</p>` : ""}
      <div class="row"><textarea id="prompt" class="grow" rows="3" maxlength="600" placeholder="${T("Es. un portapenne rotondo con 6 fori per le matite, alto 10 cm")}" ${busy() ? "disabled" : ""}>${esc(S.draft || "")}</textarea>${mic("prompt")}</div>
      <button class="btn" data-x="create" ${busy() ? "disabled" : ""}>${first ? T("Crea il modello") : T("Crea")}</button>
      ${isGuest() ? `<p class="small muted">${T("Prova a descrivere un oggetto: per crearlo ti chiederemo di registrarti, è gratis.")}</p>` : quotaLine()}</div>`);
    if (first) {
      left.push(`<div class="card"><h3>${T("Consigli per un buon risultato")}</h3><ul class="small">${["Scrivi le misure che contano (in mm o cm) e a cosa serve l'oggetto.", "Oggetti semplici e funzionali vengono meglio: contenitori, supporti, ganci, targhette.",
        "Dopo puoi regolare le misure con i cursori, senza usare creazioni.", "Non si possono creare armi o parti di armi, né copie di marchi."].map((x) => `<li>${T(x)}</li>`).join("")}</ul></div>`);
      left.push(photoCardHtml(), personalizeHtml());
    }
  } else if (hasModel) {
    left.push(`<div class="card"><h3>${T("Vuoi cambiare qualcosa?")}</h3><div class="row"><textarea id="edit" class="grow" rows="2" maxlength="600" placeholder="${T("Es. più alto di 2 cm, aggiungi un foro per la vite")}" ${busy() ? "disabled" : ""}></textarea>${mic("edit")}</div>
      <button class="btn" data-x="edit" ${busy() ? "disabled" : ""}>✨ ${T("Modifica con l'AI")}</button>${quotaLine()}</div>`);
  }
  // colonna destra: il modello
  const right = [];
  if (hasModel || busy()) {
    right.push(`<div class="card">${S.title ? `<h2 translate="no">${esc(S.title)}</h2>` : ""}
      ${S.pos ? `<canvas class="stlview" id="ai-view" aria-label="${T("Anteprima 3D")}"></canvas><p class="small muted" style="text-align:center;margin:2px 0 8px">${T("Trascina per ruotare")}</p>
        <table class="calc"><tr><td>${T("Misure")}</td><td>${esc(sizeLabel(S.info.x, S.info.y, S.info.z))}</td></tr><tr><td>${T("Volume")}</td><td>${num(S.info.cm3, 1)} cm³</td></tr></table>
        ${S.info.open ? `<p class="small bad">${T("Il modello sembra avere dei buchi: prima di stamparlo controllalo o chiedi all'AI di sistemarlo.")}</p>` : ""}`
        : `<div class="ai-empty">${busy() ? `<span class="spinner"></span>` : "🧊"}<p class="muted">${T("Il modello compare qui")}</p></div>`}
      ${S.buildError ? `<p class="bad small">${esc(S.buildError)}</p>${S.buildLog ? `<details class="small"><summary>${T("Dettagli")}</summary><pre class="src">${esc(S.buildLog.split("\n").filter((l) => /ERROR|WARNING/.test(l)).join("\n") || S.buildLog.slice(-800))}</pre></details>` : ""}` : ""}
      ${(S.buildError || S.info?.open) && !busy() ? `<button class="btn ghost small" data-x="repair">✨ ${T("Chiedi all'AI di correggerlo")}</button>` : ""}</div>`);
    if (S.params.length) right.push(`<div class="card"><h3>${T("Misure")}</h3><p class="small muted">${T("Regolale qui: è gratis, non usa l'AI.")}</p>${S.params.map(paramHtml).join("")}</div>`);
    if (S.stl) right.push(`<div class="actions"><button class="btn wide" data-x="quote">${T("Chiedi un preventivo ai maker")}</button><button class="btn ghost wide" data-x="download">⬇ ${T("Scarica il file STL")}</button></div>`);
    if (hasModel) right.push(`<div class="row"><button class="btn ghost small" data-x="code">${S.showCode ? T("Nascondi il codice OpenSCAD") : T("Mostra il codice OpenSCAD")}</button>
      ${S.chat.length ? `<button class="btn ghost small" data-x="flag">⚑ ${T("Segnala il risultato")}</button>` : ""}</div>
      ${S.showCode ? `<pre class="src" translate="no">${esc(S.scad)}</pre>` : ""}
      <p class="small muted">${T("L'AI può sbagliare: controlla misure e stampabilità prima di stampare. Il modello lo costruisce il tuo computer con OpenSCAD; all'AI mandiamo solo quello che scrivi.")}</p>`);
  }
  v.innerHTML = `<div class="row"><h1 class="grow">✨ ${T("Crea con l'AI")}</h1><a class="btn ghost small" href="#/modelli">📁 ${T("I miei modelli")}</a>
      ${hasModel || S.chat.length ? `<button class="btn ghost small" data-x="new">${T("Nuovo modello")}</button>` : ""}</div>
    <div class="${right.length ? "ai-grid" : "narrow"}"><div>${left.join("")}</div>${right.length ? `<div>${right.join("")}</div>` : ""}</div>`;
  if (S.pos) { vw = viewer($("ai-view")); vw.set(S.pos); }
  wireCreate(v);
}

function paramHtml(p, i) {
  const dis = S.phase === "thinking" ? "disabled" : "";
  if (p.type === "number") {
    const step = p.step ?? (p.decimals === 0 ? 1 : 1 / 10 ** p.decimals);
    return `<label class="param">${esc(p.label)} <strong id="pv${i}">${num(p.value, p.decimals)}</strong>
      <input type="range" data-p="${i}" min="${p.min}" max="${p.max}" step="${step}" value="${p.value}" ${dis}></label>`;
  }
  if (p.type === "bool") return `<label class="check"><input type="checkbox" data-p="${i}" ${p.value ? "checked" : ""} ${dis}> ${esc(p.label)}</label>`;
  return `<label>${esc(p.label)}</label><div class="row"><input data-p="${i}" class="grow" maxlength="40" value="${esc(p.value)}" ${dis}><button class="btn ghost small" data-apply="${i}">${T("Applica")}</button></div>`;
}

function photoCardHtml() {
  return `<details class="card" id="ph-card" ${S.photoOpen ? "open" : ""}><summary><strong>📷 ${T("Da foto a modello 3D")}</strong></summary>
    <p class="small muted">${T("Fotografa un pezzo rotto o da copiare: l'AI prova a ridisegnarlo. Scrivi le misure che conosci (con un righello o un calibro) per un risultato preciso.")}</p>
    <button class="btn ghost" data-x="photoPick">${S.photoPath ? `<img src="${esc(photo(S.photoPath))}" alt="" style="max-width:220px;max-height:160px;border-radius:10px;display:block">` : T("Tocca per scegliere la foto")}</button>
    <textarea id="ph-text" rows="2" maxlength="600" placeholder="${T("Es. manopola della lavatrice, diametro 38 mm, alta 22 mm, foro a D da 6 mm")}"></textarea>
    <button class="btn" data-x="photoCreate" ${S.photoPath && !busy() ? "" : "disabled"}>${T("Crea il modello dalla foto")}</button><p class="small muted">${T("Conta come una creazione.")}</p></details>`;
}
function personalizeHtml() {
  const p = S.pers ||= { kind: "keychain", engraved: false, size: "m" };
  return `<details class="card" id="pz-card" ${S.persOpen ? "open" : ""}><summary><strong>🔤 ${T("Con il tuo testo")}</strong></summary>
    <p class="small muted">${T("Modelli già pronti, senza bisogno dell'AI: portachiavi o targhetta con il tuo testo, oppure un gancio da muro.")}</p>
    <div class="row"><label class="chip"><input type="radio" name="pzk" value="keychain" ${p.kind === "keychain" ? "checked" : ""}> 🔑 ${T("Portachiavi")}</label><label class="chip"><input type="radio" name="pzk" value="plate" ${p.kind === "plate" ? "checked" : ""}> 🪧 ${T("Targhetta")}</label><label class="chip"><input type="radio" name="pzk" value="hook" ${p.kind === "hook" ? "checked" : ""}> 🪝 ${T("Gancio da muro")}</label></div>
    <div class="row" style="margin-top:6px">${[["s", T("Piccolo")], ["m", T("Medio")], ["l", T("Grande")]].map(([k, l]) => `<label class="chip"><input type="radio" name="pzs" value="${k}" ${(p.size || "m") === k ? "checked" : ""}> ${l}</label>`).join("")}</div>
    <div class="row" id="pz-txt" style="margin-top:6px" ${p.kind === "hook" ? "hidden" : ""}><label class="chip"><input type="radio" name="pze" value="0" ${p.engraved ? "" : "checked"}> ${T("In rilievo")}</label><label class="chip"><input type="radio" name="pze" value="1" ${p.engraved ? "checked" : ""}> ${T("Inciso")}</label></div>
    <div id="pz-tx" ${p.kind === "hook" ? "hidden" : ""}><label for="pz-text">${T("Testo (nome, data…)")}</label><input id="pz-text" maxlength="20" placeholder="${T("Es. Marco o 12/05/2026")}"></div>
    <p class="small muted" id="pz-hook" ${p.kind === "hook" ? "" : "hidden"}>${T("Gancio a J con due fori per le viti: medio = 5 cm di altezza, regge cappotti e borse se stampato in PETG.")}</p>
    <button class="btn" data-x="pzMake">${T("Crea e carica il modello")}</button></details>`;
}

function wireCreate(v) {
  const val = (id) => $(id)?.value.trim() || "";
  const need = () => needAccount(t("Per creare modelli con l'assistente AI serve un account gratuito: ogni giorno hai alcune creazioni incluse."));
  $("prompt")?.addEventListener("input", (e) => (S.draft = e.target.value));
  v.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => {
    const x = b.dataset.x;
    if (x === "create") { if (need()) return; const p = val("prompt"); if (p.length < 3) return toast(t("Descrivi l'oggetto")); S.draft = ""; ask("create", p); }
    if (x === "answer") { const p = val("ans"); if (p.length >= 1) ask("answer", p.padEnd(3, ".")); }
    if (x === "edit") { if (need()) return; const p = val("edit"); if (p.length >= 3) ask("edit", p); }
    if (x === "repair") { if (!need()) repair(); }
    if (x === "new") {
      if (!await confirmBox({ title: t("Nuovo modello?"), text: t("Quello attuale resta in \"I miei modelli\" e potrai riaprirlo quando vuoi."), ok: t("Nuovo") })) return;
      reset(); draw();
    }
    if (x === "quote") useForQuote();
    if (x === "download") { saveBlob(new Blob([S.stl], { type: "model/stl" }), fileName()); toast(t("File STL salvato")); }
    if (x === "code") { S.showCode = !S.showCode; draw(); }
    if (x === "flag") flagDialog();
    if (x === "photoPick") {
      if (need()) return;
      const f = await pickFile("image/*");
      if (!f) return;
      b.disabled = true; b.textContent = t("Carico la foto…");
      try { S.photoPath = await uploadPhoto(f, "", { maxSide: 1600 }); S.photoOpen = true; } catch (e) { toast(errText(e)); }
      draw();
    }
    if (x === "photoCreate") { if (need() || !S.photoPath) return; const p = val("ph-text") || t("Ricrea l'oggetto della foto."); const path = S.photoPath; S.photoPath = null; ask("create", p, path); }
    if (x === "pzMake") {
      const kind = v.querySelector("input[name=pzk]:checked").value, engraved = v.querySelector("input[name=pze]:checked").value === "1";
      const size = v.querySelector("input[name=pzs]:checked")?.value || "m";
      const txt = kind === "hook" ? "" : cleanText($("pz-text").value);
      if (kind !== "hook" && !txt) return toast(t("Testo (nome, data…)"));
      b.disabled = true; b.textContent = t("Costruisco…");
      try {
        const r = await render(templateCode(kind, engraved, txt, size));
        if (!r.ok) throw new Error("PP: " + t("Non sono riuscito a costruire il modello: prova con un testo più corto."));
        const name = kind === "hook" ? `gancio_${size}.stl` : (kind === "keychain" ? "portachiavi_" : "targhetta_") + (txt.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "testo") + ".stl";
        const pos = readStl(r.stl.buffer.slice(r.stl.byteOffset, r.stl.byteOffset + r.stl.byteLength));
        state.stl = { name, file: new File([r.stl], name, { type: "model/stl" }), pos, modified: false, unit: "mm", scale: 100, tiny: false };
        toast(t("Modello pronto: scegli un maker e chiedi il preventivo"));
        location.hash = "#/";
      } catch (e) { toast(errText(e)); b.disabled = false; b.textContent = t("Crea e carica il modello"); }
    }
  }));
  $("ph-card")?.addEventListener("toggle", (e) => (S.photoOpen = e.target.open));
  $("pz-card")?.addEventListener("toggle", (e) => (S.persOpen = e.target.open));
  v.querySelectorAll("input[name=pzk]").forEach((r) => (r.onchange = () => {
    S.pers.kind = r.value; const hook = r.value === "hook";
    ["pz-txt", "pz-tx"].forEach((id) => $(id) && ($(id).hidden = hook)); if ($("pz-hook")) $("pz-hook").hidden = !hook;
  }));
  v.querySelectorAll("input[name=pzs]").forEach((r) => (r.onchange = () => (S.pers.size = r.value)));
  v.querySelectorAll("input[name=pze]").forEach((r) => (r.onchange = () => (S.pers.engraved = r.value === "1")));
  // misure regolabili
  v.querySelectorAll("[data-p]").forEach((el) => {
    const p = S.params[+el.dataset.p];
    if (p.type === "number") {
      el.oninput = () => ($("pv" + el.dataset.p).textContent = num(snap(p, +el.value), p.decimals));
      el.onchange = () => setParam(p, snap(p, +el.value));
    } else if (p.type === "bool") el.onchange = () => setParam(p, el.checked);
    else el.onkeydown = (e) => { if (e.key === "Enter" && el.value !== p.value) setParam(p, el.value); };
  });
  v.querySelectorAll("[data-apply]").forEach((b) => (b.onclick = () => { const p = S.params[+b.dataset.apply], el = v.querySelector(`[data-p="${b.dataset.apply}"]`); if (el.value !== p.value) setParam(p, el.value); }));
  // dettatura (dove il browser la offre)
  v.querySelectorAll("[data-mic]").forEach((b) => (b.onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, field = $(b.dataset.mic);
    const rec = new SR();
    rec.lang = { it: "it-IT", en: "en-GB", es: "es-ES", fr: "fr-FR", de: "de-DE" }[document.documentElement.lang] || "it-IT";
    rec.onresult = (e) => { field.value = (field.value ? field.value + " " : "") + e.results[0][0].transcript; field.dispatchEvent(new Event("input")); };
    rec.onerror = () => toast(t("Non ho sentito: riprova o scrivi."));
    rec.onend = () => b.classList.remove("on");
    b.classList.add("on"); rec.start();
  }));
}

async function flagDialog() {
  const reasons = [["offensive", t("Offensivo o inappropriato")], ["dangerous", t("Oggetti vietati o pericolosi (es. armi)")], ["ip", t("Copia marchi o lavori di altri")], ["wrong", t("Il modello è sbagliato o non funziona")], ["other", t("Altro")]];
  const r = await formBox({ title: t("Segnala il risultato"), text: t("Cosa non va in questo risultato? All'amministratore arrivano la conversazione e il codice del modello, per migliorare l'assistente."),
    fields: [{ id: "r", type: "select", value: "wrong", options: reasons }, { id: "d", label: t("Dettagli (facoltativi)"), type: "textarea", max: 600 }], ok: t("Invia segnalazione"),
    validate: (x) => (x.r === "other" && !x.d.trim() ? t("Spiega il problema") : null) });
  if (!r) return;
  // la conversazione la legge l'amministratore: resta in italiano
  const conversation = S.chat.map((x) => (x.role === "user" ? "Utente: " : "AI: ") + x.text).join("\n\n");
  try { await rpc("ai_flag_submit", { p_reason: r.r, p_details: r.d.trim(), p_title: S.title, p_conversation: conversation, p_scad: S.scad }); toast(t("Grazie: la segnalazione è arrivata all'amministratore")); }
  catch (e) { toast(errText(e)); }
}

// ================================================================ I miei modelli
export async function myModels() {
  if (requireAccount(t("Per creare modelli con l'assistente AI serve un account gratuito: ogni giorno hai alcune creazioni incluse."))) return;
  setTitle(t("I miei modelli"));
  const v = view();
  v.innerHTML = backBar(t("I miei modelli"), "#/crea") + loading(t("Carico i tuoi modelli…"));
  let list;
  try { list = await q(sb.from("ai_designs").select("*").eq("user_id", myId()).order("updated_at", { ascending: false })); }
  catch (e) { v.innerHTML = backBar(t("I miei modelli"), "#/crea") + empty("⚠️", t("Modelli non caricati"), errText(e), `<button class="btn" data-reload>${T("Riprova")}</button>`); return; }
  if (!list.length) { v.innerHTML = backBar(t("I miei modelli"), "#/crea") + empty("🧊", t("Ancora nessun modello"), t("I modelli che crei con l'AI si salvano qui da soli: puoi riaprirli e cambiarli quando vuoi."), `<a class="btn" href="#/crea">${T("Crea il primo modello")}</a>`); return; }
  v.innerHTML = `${backBar(t("I miei modelli"), "#/crea")}<div class="list">${list.map((d) => `<div class="mrow"><span class="mrow-ico">🧊</span>
    <button class="grow linkish" data-open="${esc(d.id)}"><strong translate="no">${esc(d.title)}</strong><br><span class="small muted">${d.id === S.designId ? T("Aperto ora · ") : ""}${T("Modificato {0}", fmtWhen(d.updated_at))}</span></button>
    <button class="btn ghost small" data-del="${esc(d.id)}" aria-label="${T("Cancella")}">🗑</button></div>`).join("")}</div>`;
  v.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => openDesign(list.find((d) => d.id === b.dataset.open))));
  v.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    const d = list.find((x) => x.id === b.dataset.del);
    if (!await confirmBox({ title: t("Cancellare «{0}»?", d.title), text: t("Il modello sparisce da \"I miei modelli\". Le richieste già inviate ai maker non cambiano."), ok: t("Cancella"), danger: true })) return;
    try { await q(sb.from("ai_designs").delete().eq("id", d.id)); toast(t("Modello cancellato")); if (d.id === S.designId) reset(); myModels(); } catch (e) { toast(errText(e)); }
  }));
}
