// PrintPrompt web — migliorie 56 (SQL 56): crescita e qualità, doc "quarte 100 migliorie" (gruppi 4 e 5).
// 76 colori per parte nella richiesta · 78 pulsante "Stampalo con PrintPrompt" e 79 estensione (pagina #/stampa)
// 81 recensione su Google · 82 da dove arrivano gli iscritti · 83 biglietto con QR nel pacco
// 89 clienti che tornano · 90 zone senza maker · 92 voto all'AI · 93 "Correggi questa traduzione"
// 94 file orfani (admin) · 96 anteprime sfocate delle foto · admin #/admin/crescita
import {
  sb, state, t, T, esc, rpc, rpcOr, toast, errText, formBox, dialog, view, $, backBar, loading, empty,
  setTitle, requireAccount, fmtDay, num, euro, isGuest, UUID,
} from "../core.js";

const BASE = "https://printpromptapp.com";
const page = (title, back, body) => { setTitle(title); view().innerHTML = `${backBar(title, back)}<div class="narrow">${body}</div>`; };
const lang = () => document.documentElement.lang || "it";

/** QR come immagine SVG fatta nel browser (niente servizi esterni). */
async function qrSvg(text, px = 4) {
  const { qrcode } = await import("../vendor/qrcode.mjs");
  qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s));
  const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make();
  return q.createSvgTag({ cellSize: px, margin: 2, scalable: true });
}

// ================================================================ avvio (da app.js)
export function boot56() {
  captureSource();
  sb.auth.onAuthStateChange((e) => { if (e === "SIGNED_IN") setTimeout(askSource, 4000); });
  watchThumbs();
  window.addEventListener("message", receiveExtensionFile);
}

// ================================================================ 82 · da dove arrivano gli iscritti
const SOURCES = [["instagram", "Instagram"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["google", "Ricerca su Google"], ["youtube", "YouTube"],
  ["passaparola", "Un amico o un collega"], ["volantino", "Volantino o adesivo"], ["maker", "Un maker"], ["printables", "Printables o Thingiverse"],
  ["scuola", "Scuola o università"], ["stampa", "Giornale, radio o TV"], ["altro", "Altro"]];

/** Prima visita: ricorda ?utm_source=, ?ref= o ?src= (solo il primo, per 60 giorni). */
function captureSource() {
  try {
    const qs = new URLSearchParams(location.search + "&" + (location.hash.split("?")[1] || ""));
    const src = (qs.get("utm_source") || qs.get("src") || (qs.get("ref") ? "maker" : "") || "").toLowerCase().slice(0, 30);
    const old = JSON.parse(localStorage.getItem("pp_src56") || "null");
    if (src && (!old || Date.now() - old.at > 60 * 864e5)) {
      localStorage.setItem("pp_src56", JSON.stringify({ src, detail: (qs.get("utm_campaign") || qs.get("ref") || "").slice(0, 60), at: Date.now() }));
    }
  } catch (_) {}
}
async function askSource() {
  if (isGuest() || localStorage.getItem("pp_src56_done")) return;
  if (!(await rpcOr("signup_source_needed56", {}, false))) { localStorage.setItem("pp_src56_done", "1"); return; }
  const known = JSON.parse(localStorage.getItem("pp_src56") || "null");
  if (known?.src) {
    const map = { ig: "instagram", fb: "facebook", tt: "tiktok", yt: "youtube", qr: "volantino", flyer: "volantino" };
    await rpcOr("signup_source_set56", { p_source: map[known.src] || known.src, p_detail: known.detail || "" }, false);
    localStorage.setItem("pp_src56_done", "1");
    return;
  }
  const r = await formBox({
    title: t("Come ci hai conosciuto?"), text: t("Una domanda sola: ci aiuta a capire dove farci conoscere."), ok: t("Invia"),
    fields: [{ id: "s", type: "select", label: t("Da dove?"), options: SOURCES.map(([v, l]) => [v, t(l)]), value: "passaparola" },
      { id: "d", label: t("Dettaglio (facoltativo)"), max: 60, placeholder: t("es. il nome del maker o della pagina") }],
  });
  localStorage.setItem("pp_src56_done", "1");
  if (r) rpcOr("signup_source_set56", { p_source: r.s, p_detail: r.d }, false);
}

// ================================================================ 92 · voto alle risposte dell'AI
const voted = new Set();
/** Dopo una risposta dell'AI: piccola barra "Ti è stata utile?" (una volta per funzione e per visita). */
export function askAiVote(feature) {
  if (isGuest() || voted.has(feature) || document.querySelector(".aivote56")) return;
  voted.add(feature);
  const bar = document.createElement("div");
  bar.className = "toast aivote56";
  bar.style.cssText = "display:flex;gap:8px;align-items:center;pointer-events:auto";
  bar.innerHTML = `<span>${T("La risposta dell'AI ti è stata utile?")}</span><button class="btn small ghost" data-v="1" aria-label="${T("Sì")}">👍</button><button class="btn small ghost" data-v="-1" aria-label="${T("No")}">👎</button><button class="btn small ghost" data-x aria-label="${T("Chiudi")}">✕</button>`;
  document.body.appendChild(bar);
  const close = () => bar.remove();
  setTimeout(close, 15000);
  bar.querySelector("[data-x]").onclick = close;
  bar.querySelectorAll("[data-v]").forEach((b) => (b.onclick = async () => {
    close();
    let note = "";
    if (b.dataset.v === "-1") note = (await formBox({ title: t("Cosa non andava?"), fields: [{ id: "n", type: "textarea", max: 300, label: t("Facoltativo") }], ok: t("Invia") }))?.n || "";
    rpcOr("ai_vote56", { p_feature: String(feature || "ai").slice(0, 40), p_vote: Number(b.dataset.v), p_note: note }, null);
    toast(t("Grazie!"));
  }));
}

// ================================================================ 93 · "Correggi questa traduzione"
export function translationPage() {
  if (requireAccount()) return;
  const from = new URLSearchParams(location.hash.split("?")[1] || "").get("da") || "";
  page(t("Correggi una traduzione"), "#/altro", `<p class="muted">${T("Hai visto una frase tradotta male? Copiala qui e scrivi come la diresti tu: la correggiamo nel prossimo aggiornamento.")}</p>
    <div class="card"><label>${T("Frase tradotta male")} <textarea id="sh" maxlength="500" required></textarea></label>
      <label>${T("Come la scriveresti")} <textarea id="sg" maxlength="500"></textarea></label>
      <label>${T("In quale pagina l'hai vista? (facoltativo)")} <input id="pg" maxlength="120" value="${esc(from)}"></label>
      <button class="btn" id="go">${T("Invia")}</button></div>
    <p class="small muted">${T("Lingua dell'app: {0}", lang().toUpperCase())}</p>`);
  $("go").onclick = async () => {
    try {
      await rpc("translation_report56", { p_language: lang(), p_shown: $("sh").value, p_suggestion: $("sg").value, p_original: "", p_page: $("pg").value });
      toast(t("Grazie! L'abbiamo ricevuta.")); $("sh").value = ""; $("sg").value = "";
    } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ 78 + 79 · "Stampalo con PrintPrompt" (#/stampa)
const FILE_RE = /\.(stl|3mf|obj|step|stp)(\?|#|$)/i;
/** Arriva da un pulsante di un designer (?file=URL&name=) o dall'estensione del browser (?pagina=URL). */
export async function printFromLink() {
  const q = new URLSearchParams(location.hash.split("?")[1] || "");
  const file = q.get("file") || "", name = (q.get("name") || "").slice(0, 80), pagina = q.get("pagina") || "", from = (q.get("from") || "").slice(0, 30);
  try { if (from) localStorage.setItem("pp_src56", JSON.stringify({ src: from === "estensione" ? "estensione" : "pulsante", detail: from, at: Date.now() })); } catch (_) {}
  const okUrl = (u) => /^https:\/\/[^\s]+$/i.test(u);
  page(t("Stampalo con PrintPrompt"), "#/", `<div class="card"><h3>🖨️ ${esc(name || t("Modello da stampare"))}</h3>
      <p class="muted">${T("Un maker vicino a te lo stampa e te lo consegna o lo ritiri. Prima vedi prezzo e tempi.")}</p>
      <div id="st">${okUrl(file) && FILE_RE.test(file) ? loading(t("Scarico il modello…")) : ""}</div>
      ${okUrl(pagina) ? `<p><a href="${esc(pagina)}" target="_blank" rel="noopener">${T("Apri la pagina del modello")} ↗</a></p>` : ""}
      <p class="small">${T("1. Scarica il file STL o 3MF dalla pagina del modello. 2. Toccalo qui sotto o trascinalo in questa pagina.")}</p>
      <button class="btn" id="pick">📂 ${T("Scegli il file scaricato")}</button></div>
    <p class="small muted">${T("Ricorda di rispettare la licenza del modello: molti designer permettono la stampa solo per uso personale.")}</p>`);
  const use = async (f) => {
    try {
      const { loadStlFile } = await import("../stl.js");
      const s = await loadStlFile(f);
      state.stl = { name: s.name, file: s.file || f, original: s.original || null, from: s.from || "", parts: s.parts || 1, pos: s.pos, modified: false, unit: "mm", scale: 100, tiny: Math.max(s.info.x, s.info.y, s.info.z) < 5 };
      toast(t("Modello pronto: scegli un maker per vedere prezzo e tempi"));
      location.hash = "#/";
    } catch (e) { toast(errText(e)); }
  };
  $("pick").onclick = async () => { const { pickFile } = await import("../core.js"); const { MODEL_ACCEPT } = await import("../formats.js"); const f = await pickFile(MODEL_ACCEPT); if (f) use(f); };
  view().ondragover = (e) => e.preventDefault();
  view().ondrop = (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) use(f); };
  pendingUse = use;
  if (okUrl(file) && FILE_RE.test(file)) {
    try {
      const r = await fetch(file, { mode: "cors", credentials: "omit" });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (blob.size > 100 * 1024 * 1024) throw new Error("big");
      const fname = decodeURIComponent(new URL(file).pathname.split("/").pop() || "modello.stl").slice(0, 80);
      await use(new File([blob], fname));
    } catch (_) {
      $("st") && ($("st").innerHTML = `<p class="small">${T("Il sito del designer non ci permette di scaricarlo direttamente.")} <a href="${esc(file)}" target="_blank" rel="noopener">${T("Scaricalo da qui")} ↗</a></p>`);
    }
  }
}
let pendingUse = null;
/** L'estensione del browser passa il file già scaricato alla pagina #/stampa. */
function receiveExtensionFile(ev) {
  if (ev.source !== window || ev.data?.type !== "pp-ext-file" || !pendingUse) return;
  const { name, bytes } = ev.data;
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > 100 * 1024 * 1024 || !FILE_RE.test(String(name || ""))) return;
  pendingUse(new File([bytes], String(name).slice(0, 80)));
}

/** Pagina per i designer: il codice del pulsante (#/pulsante). */
export function buttonPage() {
  page(t("Pulsante \"Stampalo con PrintPrompt\""), "#/altro", `<p class="muted">${T("Per designer e blog: mettilo accanto al tuo modello. Chi lo clicca trova il file già pronto e sceglie un maker vicino.")}</p>
    <div class="card"><label>${T("Indirizzo diretto del file (.stl o .3mf)")} <input id="f" placeholder="https://…/modello.stl"></label>
      <label>${T("Nome del modello")} <input id="n" maxlength="80"></label>
      <p class="small muted">${T("Perché il file si carichi da solo, il tuo sito deve permettere il download da altri siti (intestazione Access-Control-Allow-Origin). Altrimenti chi clicca lo scarica e lo trascina: funziona lo stesso.")}</p>
      <div id="pv" class="center" style="margin:12px 0"></div><textarea id="code" rows="5" readonly></textarea>
      <button class="btn ghost" id="cp">📋 ${T("Copia il codice")}</button></div>`);
  const up = () => {
    const url = `${BASE}/app/#/stampa?file=${encodeURIComponent($("f").value.trim())}&name=${encodeURIComponent($("n").value.trim())}&from=pulsante`;
    const code = `<a href="${url.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" target="_blank" rel="noopener" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#E0245E;color:#fff;font:600 15px system-ui,sans-serif;text-decoration:none">🖨️ ${esc(t("Stampalo con PrintPrompt"))}</a>`;
    $("code").value = code; $("pv").innerHTML = code;
  };
  $("f").oninput = up; $("n").oninput = up; up();
  $("cp").onclick = () => navigator.clipboard?.writeText($("code").value).then(() => toast(t("Copiato")));
}

/** Pagina dell'estensione del browser (#/estensione). */
export function extensionPage() {
  page(t("Estensione del browser"), "#/altro", `<div class="card"><h3>🧩 ${T("Fallo stampare vicino a te")}</h3>
    <p>${T("Su Printables, Thingiverse, MakerWorld e Cults3D compare il pulsante \"Fallo stampare vicino a te\": un tocco e il modello arriva su PrintPrompt.")}</p>
    <p class="small muted">${T("Arriva presto nel Chrome Web Store e tra i componenti aggiuntivi di Firefox.")}</p></div>`);
}

// ================================================================ dopo la consegna (dalla pagina della richiesta)
/** 81 + 83 + 76: riquadri sotto la recensione. Chiamata da requests.js. */
export async function afterDelivery(id, isCustomer, status, tries = 0) {
  const box = $("pp56-after");
  if (!UUID.test(id)) return;
  if (!box || box.dataset.done) { if (!box && tries < 20) setTimeout(() => afterDelivery(id, isCustomer, status, tries + 1), 100); return; }
  box.dataset.done = "1";
  if (status === "completed") {
    const x = await rpcOr("after_delivery56", { p_id: id }, null);
    if (!x) return;
    if (isCustomer && x.google) {
      box.insertAdjacentHTML("beforeend", `<div class="card"><h3>⭐ ${T("Ti è piaciuto?")}</h3><p class="small">${T("Una recensione su Google aiuta {0} a farsi trovare da altri clienti.", esc(x.maker))}</p>
        <a class="btn ghost small" href="${esc(x.google)}" target="_blank" rel="noopener">${T("Lascia una recensione su Google")} ↗</a></div>`);
    }
    if (!isCustomer) box.insertAdjacentHTML("beforeend", `<div class="card"><h3>📦 ${T("Biglietto per il pacco")}</h3><p class="small">${T("Stampalo e mettilo nel pacco: con il QR il cliente recensisce e riordina con un tocco.")}</p>
      <a class="btn ghost small" href="#/biglietto/${esc(id)}">🖨️ ${T("Prepara il biglietto")}</a></div>`);
  }
  // 76 · un colore per ogni parte (prima di accettare l'offerta)
  if (isCustomer && (status === "sent" || status === "offered")) {
    box.insertAdjacentHTML("beforeend", `<div class="card"><h3>🎨 ${T("Un colore per ogni parte")}</h3><p class="small muted">${T("Se il modello ha più parti, scegli il colore di ciascuna. Ogni cambio di colore costa qualcosa in più.")}</p>
      <button class="btn ghost small" id="pc56">${T("Scegli i colori")}</button></div>`);
    $("pc56").onclick = () => partColorsDialog(id);
  }
}

async function partColorsDialog(id) {
  try {
    const { data: r } = await sb.from("print_requests").select("file_path, file_name, quantity, part_colors").eq("id", id).single();
    if (!/\.(stl|3mf|obj)$/i.test(r.file_name)) return toast(t("I colori per parte si scelgono solo per i file STL, 3MF e OBJ."));
    const { data: blob, error } = await sb.storage.from("request-files").download(r.file_path);
    if (error) throw error;
    const { loadStlFile } = await import("../stl.js");
    const { splitParts, colorsExtra } = await import("../gen56.js");
    const parts = splitParts((await loadStlFile(new File([blob], r.file_name))).pos);
    if (parts.length < 2) return toast(t("Il modello è un pezzo unico: un solo colore."));
    const fee = Number(await rpcOr("pp_public_flag56", { p_key: "color_change_fee" }, null)) || 0;
    const prev = Array.isArray(r.part_colors) ? r.part_colors : [];
    const d = dialog(`<h2>${T("Un colore per ogni parte")}</h2>${parts.map((p, i) => `<div class="row"><input type="color" data-i="${i}" value="${esc(prev[i]?.color || "#ffffff")}" style="width:48px;height:36px;padding:0">
        <input data-n="${i}" maxlength="40" value="${esc(prev[i]?.name || t("Parte {0}", i + 1))}" class="grow"><span class="small muted">${(p.length / 9).toLocaleString()} ▲</span></div>`).join("")}
      <p class="small" id="pcx"></p><div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
    const read = () => parts.map((_, i) => ({ part: i + 1, name: d.querySelector(`[data-n="${i}"]`).value.trim(), color: d.querySelector(`[data-i="${i}"]`).value }));
    const ex = () => { const e = colorsExtra(read().map((x) => x.color), fee, r.quantity); d.querySelector("#pcx").textContent = e > 0 ? t("Cambi colore: {0} in più", euro(e)) : t("Un solo colore: nessun costo in più"); };
    d.querySelectorAll("input").forEach((el) => (el.oninput = ex)); ex();
    d.querySelector("[data-no]").onclick = () => d.close();
    d.querySelector("[data-ok]").onclick = async () => {
      try { await rpc("request_part_colors56", { p_id: id, p_colors: read(), p_open: false }); d.close(); toast(t("Colori salvati: il maker li vede in chat")); } catch (e) { toast(errText(e)); }
    };
  } catch (e) { toast(errText(e)); }
}

// ================================================================ 83 · biglietto con QR nel pacco (#/biglietto/<id>)
export async function packageCard(id) {
  if (requireAccount()) return;
  const x = await rpcOr("after_delivery56", { p_id: id }, null);
  if (!x) { view().innerHTML = empty(t("Richiesta non trovata.")); return; }
  const link = `${BASE}/app/#/chat/${id}`;
  const [q1, q2] = await Promise.all([qrSvg(link), x.google ? qrSvg(x.google) : null]);
  page(t("Biglietto per il pacco"), `#/chat/${id}`, `<p class="muted no-print">${T("Stampalo su carta normale e ritaglialo: è grande come un biglietto da visita.")}</p>
    <div class="card" id="bg56" style="max-width:340px;margin:auto;text-align:center;border:1px dashed #999">
      <p><strong>${T("Grazie da {0}!", esc(x.maker))}</strong></p>
      <div class="row" style="justify-content:center;gap:16px"><div style="width:110px">${q1}<p class="small">${T("Recensisci o riordina")}</p></div>
        ${q2 ? `<div style="width:110px">${q2}<p class="small">${T("Recensione su Google")}</p></div>` : ""}</div>
      <p class="small muted">printpromptapp.com</p></div>
    <div class="row wrap no-print"><button class="btn" id="pr">🖨️ ${T("Stampa")}</button>
      ${x.google ? "" : `<a class="btn ghost" href="#/maker/google">${T("Aggiungi il link della scheda Google")}</a>`}</div>`);
  $("pr").onclick = () => window.print();
}

// ================================================================ 81 · link della scheda Google (maker, #/maker/google)
export async function googleReviewPage() {
  if (requireAccount()) return;
  const cur = await rpcOr("my_google_review56", {}, null);
  page(t("Recensioni su Google"), "#/altro", `<p class="muted">${T("Dopo una consegna andata bene (4 o 5 stelle su PrintPrompt) il cliente vede un link alla tua scheda Google. Il link è anche nel biglietto per il pacco.")}</p>
    <div class="card"><label>${T("Link \"Chiedi recensioni\" della tua scheda Google")} <input id="u" value="${esc(cur || "")}" placeholder="https://g.page/r/…/review"></label>
      <p class="small muted">${T("Lo trovi nel profilo dell'attività su Google: Chiedi recensioni → Copia link.")}</p>
      <button class="btn" id="go">${T("Salva")}</button></div>`);
  $("go").onclick = async () => { try { await rpc("maker_google_review_set56", { p_url: $("u").value }); toast(t("Salvato")); } catch (e) { toast(errText(e)); } };
}

// ================================================================ 96 · anteprime sfocate delle foto
/** Dopo il caricamento di una foto: miniatura di 16 px salvata accanto (chiamata da core.uploadPhoto). */
export async function saveThumb(bmp, path) {
  try {
    const k = 16 / Math.max(bmp.width, bmp.height), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    let data = c.toDataURL("image/webp", 0.6);
    if (!data.startsWith("data:image/webp")) data = c.toDataURL("image/jpeg", 0.6);
    if (data.length <= 2000) await sb.from("media_thumbs").insert({ path, data });
  } catch (_) {}
}
const thumbCache = new Map();
function watchThumbs() {
  if (!("MutationObserver" in window)) return;
  let queue = new Map(), timer = null;
  const pathOf = (src) => { const m = /\/storage\/v1\/object\/public\/[^/]+\/(.+?)(\?|$)/.exec(src || ""); return m ? decodeURIComponent(m[1]).replace(/-400\.webp$/, ".jpg") : null; };
  const apply = (im, data) => { if (!im.complete) { im.style.backgroundImage = `url("${data}")`; im.style.backgroundSize = "cover"; im.addEventListener("load", () => { im.style.backgroundImage = ""; }, { once: true }); } };
  const flush = async () => {
    timer = null;
    const batch = queue; queue = new Map();
    const paths = [...batch.keys()].filter((p) => !thumbCache.has(p)).slice(0, 80);
    if (paths.length) {
      const { data } = await sb.from("media_thumbs").select("path, data").in("path", paths);
      paths.forEach((p) => thumbCache.set(p, null));
      (data || []).forEach((r) => thumbCache.set(r.path, r.data));
    }
    for (const [p, ims] of batch) { const d = thumbCache.get(p); if (d) ims.forEach((im) => apply(im, d)); }
  };
  const look = (im) => {
    if (im.complete) return;
    const p = pathOf(im.currentSrc || im.src);
    if (!p) return;
    if (thumbCache.has(p)) { const d = thumbCache.get(p); if (d) apply(im, d); return; }
    if (!queue.has(p)) queue.set(p, []);
    queue.get(p).push(im);
    timer ??= setTimeout(flush, 60);
  };
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === "IMG") look(n); else n.querySelectorAll?.("img").forEach(look);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

// ================================================================ admin: crescita e qualità (#/admin/crescita)
export async function adminGrowth() {
  if (!state.me?.is_admin) { view().innerHTML = empty(t("Solo per amministratori.")); return; }
  page("Admin: crescita e qualità", "#/altro", loading(t("Carico…")));
  const [act, src, ret, zones, ai, tr] = await Promise.all([
    rpcOr("admin_active_users56", {}, {}), rpcOr("admin_signup_sources56", { p_days: 90 }, []), rpcOr("admin_retention56", { p_months: 12 }, []),
    rpcOr("admin_unserved_zones56", { p_days: 60 }, []), rpcOr("admin_ai_feedback56", { p_days: 30 }, []), rpcOr("admin_translation_reports56", { p_status: "open" }, []),
  ]);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  view().querySelector(".narrow").innerHTML = `
    <div class="card"><h3>👥 Utenti attivi (89)</h3><p>Oggi <strong>${act.day ?? "–"}</strong> · 7 giorni <strong>${act.week ?? "–"}</strong> · 30 giorni <strong>${act.month ?? "–"}</strong> · iscritti <strong>${act.total ?? "–"}</strong></p></div>
    <div class="card"><h3>🔁 Clienti che tornano (89)</h3><table class="calc"><tr><th>Mese del primo ordine</th><th>Clienti</th><th>30 gg</th><th>60 gg</th><th>90 gg</th></tr>
      ${ret.map((r) => `<tr><td>${esc(String(r.cohort).slice(0, 7))}</td><td>${r.customers}</td><td>${pct(r.back30, r.customers)}</td><td>${pct(r.back60, r.customers)}</td><td>${pct(r.back90, r.customers)}</td></tr>`).join("") || `<tr><td colspan="5">–</td></tr>`}</table></div>
    <div class="card"><h3>📣 Da dove arrivano gli iscritti, 90 giorni (82)</h3><table class="calc"><tr><th>Fonte</th><th>Iscritti</th><th>Con una richiesta</th><th>Maker</th></tr>
      ${src.map((r) => `<tr><td>${esc(r.source)}</td><td>${r.signups}</td><td>${r.with_request} (${pct(r.with_request, r.signups)})</td><td>${r.makers}</td></tr>`).join("") || `<tr><td colspan="4">–</td></tr>`}</table></div>
    <div class="card"><h3>🗺️ Zone con richieste e senza offerte, 60 giorni (90)</h3><div id="zmap" style="height:300px;border-radius:12px;margin-bottom:8px"></div>
      <table class="calc"><tr><th>Zona</th><th>Richieste</th><th>Ultima</th></tr>${zones.slice(0, 30).map((z) => `<tr><td><a href="https://www.openstreetmap.org/?mlat=${z.lat}&mlon=${z.lng}#map=11/${z.lat}/${z.lng}" target="_blank" rel="noopener">${esc(z.city || `${z.lat}, ${z.lng}`)}</a></td><td>${z.requests}</td><td>${fmtDay(z.last_at)}</td></tr>`).join("") || `<tr><td colspan="3">–</td></tr>`}</table></div>
    <div class="card"><h3>🤖 Voti alle risposte dell'AI, 30 giorni (92)</h3><table class="calc"><tr><th>Funzione</th><th>👍</th><th>👎</th><th>Note</th></tr>
      ${ai.map((r) => `<tr><td>${esc(r.feature)}</td><td>${r.up}</td><td>${r.down}</td><td class="small">${(r.last_notes || []).map(esc).join(" · ")}</td></tr>`).join("") || `<tr><td colspan="4">–</td></tr>`}</table></div>
    <div class="card"><h3>🌍 Traduzioni da correggere (93)</h3>${tr.map((r) => `<div class="row" data-tr="${r.id}"><div class="grow"><strong>${esc(r.language)}</strong> “${esc(r.shown)}” → “${esc(r.suggestion)}” <span class="small muted">${esc(r.page)}</span></div>
      <button class="btn small ghost" data-s="fixed">✓</button><button class="btn small ghost" data-s="rejected">✕</button></div>`).join("") || `<p class="muted">–</p>`}</div>
    <div class="card"><h3>🧹 File orfani (94)</h3><p class="small">Si cancellano con GitHub → Actions → "Pulizia file orfani" (prima solo elenco). Qui l'anteprima:</p>
      <select id="bk">${["request-files", "catalog-photos", "review-videos", "printer-photos", "slicer-files", "digital-files", "ar-previews"].map((b) => `<option>${b}</option>`).join("")}</select>
      <button class="btn ghost small" id="orf">Elenca</button><div id="orl" class="small"></div></div>`;
  view().querySelectorAll("[data-tr] [data-s]").forEach((b) => (b.onclick = async () => {
    const row = b.closest("[data-tr]");
    try { await rpc("admin_translation_set56", { p_id: Number(row.dataset.tr), p_status: b.dataset.s }); row.remove(); } catch (e) { toast(errText(e)); }
  }));
  $("orf").onclick = async () => {
    $("orl").innerHTML = loading(t("Carico…"));
    try {
      const rows = await rpc("pp_orphan_files56", { p_bucket: $("bk").value, p_limit: 300 });
      const mb = rows.reduce((s, r) => s + Number(r.size || 0), 0) / 1048576;
      $("orl").innerHTML = `<p>${rows.length} file, ${num(mb, 1)} MB</p>${rows.slice(0, 50).map((r) => `<div>${esc(r.name)} · ${fmtDay(r.created_at)}</div>`).join("")}`;
    } catch (e) { $("orl").textContent = errText(e); }
  };
  if (zones.length) zoneMap(zones).catch(() => { $("zmap").hidden = true; });
  else $("zmap").hidden = true;
}

async function zoneMap(zones) {
  if (!window.maplibregl) throw new Error("no map");
  const map = new window.maplibregl.Map({ container: "zmap", style: "https://tiles.openfreemap.org/styles/liberty", center: [12.5, 42.5], zoom: 4.6 });
  (await import("../core.js")).onLeave(() => map.remove());
  const max = Math.max(...zones.map((z) => Number(z.requests)));
  for (const z of zones) {
    const el = document.createElement("div");
    const s = 10 + 26 * (Number(z.requests) / max);
    el.style.cssText = `width:${s}px;height:${s}px;border-radius:50%;background:rgba(224,36,94,.6);border:2px solid #E0245E`;
    el.title = `${z.city || ""} · ${z.requests}`;
    new window.maplibregl.Marker({ element: el }).setLngLat([Number(z.lng), Number(z.lat)]).addTo(map);
  }
}
