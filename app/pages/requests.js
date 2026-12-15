// PrintPrompt web — 113 · Richieste e chat: elenchi, pagina della richiesta con tutte le schede dell'app
// (RequestDetailScreen) e la chat (ChatScreen): offerte, foto e file, reazioni, ritiro, tracking, recensioni.
import {
  sb, state, t, T, tServer, esc, u, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, wire, act, avatar, photo, fmtDay, fmtLongDay, fmtTime, fmtWhen, fmtDateTime, euro, num, km, stars,
  needAccount, requireAccount, share, every, onLeave, hasRoute, parseDecimal, fmtMinutes, notify, statusText, statusPill, saveBlob, pickFile,
  uploadPhoto, edge,
} from "../core.js";
import { promptCard, isMuted, setMuted } from "../push.js";
import { SLICERS, preferredSlicer, openInSlicer, download3mf, readSlicedFile, quoteFromSliced, unzip } from "../slicer.js";
import { slicePreview, sliceOptions, LV_LABELS } from "../sliceui.js";
import { viewer, analyze, size as sizeLabel } from "../stl.js";
import { readStl } from "../slicer.js";
import { liveCard } from "../live.js";
import { PRICING } from "../estimate.js";
import { aiAssist, chatLines } from "../ai.js";
import { qcCard, ndaCard, timelapseCard } from "../idee.js";
import { bubbleExtras, fileAccessBox } from "./extra52.js";

const STEPS = ["sent", "offered", "accepted", "printing", "ready", "completed"];
const ACTIVE = ["inquiry", "sent", "offered", "accepted", "printing", "ready"];
const kb = (n) => (!n ? "" : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : num(n / 1048576, 1) + " MB");
function statusLabel(s, delivery, customer) {
  if (s === "ready") return delivery === "shipping" ? t("Spedita") : t("Pronta da ritirare");
  return statusText(s);
}

// ================================================================ Elenco richieste
export async function requestsList() {
  if (requireAccount(t("Accedi per vedere richieste, offerte e messaggi."))) return;
  setTitle(t("Richieste"));
  const v = view();
  v.innerHTML = loading(t("Carico le richieste…"));
  let list;
  try { list = await rpc("my_requests"); } catch (e) { v.innerHTML = empty("⚠️", t("Richieste non caricate"), errText(e), `<button class="btn" data-reload>${T("Riprova")}</button>`); return; }
  const tab = new URLSearchParams(location.hash.split("?")[1] || "").get("t") || "out";
  const sent = list.filter((r) => r.role === "customer"), received = list.filter((r) => r.role === "maker");
  const unread = (l) => l.filter((r) => r.unread).length;
  const label = (n, l) => (unread(l) ? t("{0} · {1} nuove", t(n), unread(l)) : t(n));
  const cur = tab === "in" ? received : sent;
  v.innerHTML = `<h1>${T("Richieste")}</h1><div id="pushTop"></div>
    <div class="segs"><a class="seg${tab !== "in" ? " on" : ""}" href="#/richieste?t=out">${esc(label("Inviate", sent))}</a>
      <a class="seg${tab === "in" ? " on" : ""}" href="#/richieste?t=in">${esc(label("Ricevute", received))}</a>
      ${hasRoute("#/aperte") ? `<a class="tab" href="#/aperte">${T("Richieste aperte")}</a>` : ""}</div>
    ${cur.length ? `<div class="list">${cur.map(requestRow).join("")}</div>`
      : tab === "in" ? empty("📥", t("Nessuna richiesta ricevuta"), t("Quando qualcuno ti chiede una stampa la trovi qui. Serve un profilo maker con almeno una stampante."), hasRoute("#/maker/profilo") ? `<a class="btn" href="#/maker/profilo">${T("Vai al tuo profilo maker")}</a>` : "")
      : empty("🧾", t("Nessuna richiesta inviata"), t("Apri un maker da Esplora, carica il tuo file STL e premi \"Richiedi una stampa\"."),
        `<a class="btn" href="#/">${T("Trova un maker")}</a>${hasRoute("#/crea") ? ` <a class="btn ghost" href="#/crea">${T("Non hai il file? Crealo con l'AI")}</a>` : ""}`)}`;
  promptCard($("pushTop"));
}
function requestRow(r) {
  const price = r.offer_price != null ? euro(r.offer_price) : r.est_total != null ? "≈ " + euro(r.est_total) : "";
  return `<a class="maker" href="#/chat/${esc(r.id)}"><div class="avatar" translate="no">${esc((r.other_name || "?").slice(0, 1).toUpperCase())}</div>
    <div class="grow"><strong translate="no">${esc(r.other_name)}</strong> ${r.unread ? chip(T("nuovo"), "dark") : ""}
    <div class="small"><span translate="no">${esc(r.file_name || "")}</span>${r.material ? " · " + esc(t(r.material)) : ""}${r.quantity > 1 ? " · ×" + r.quantity : ""}</div>
    <div class="small muted">${statusPill(r.status)} ${price}${r.last_message ? ` · <span translate="no">${esc(String(r.last_message).slice(0, 70))}</span>` : ""}</div></div>
    <span class="muted small">${esc(fmtWhen(r.updated_at))}</span></a>`;
}

// ================================================================ Chat (elenco)
export async function chatsList() {
  if (requireAccount(t("Accedi per vedere richieste, offerte e messaggi."))) return;
  setTitle(t("Chat"));
  const v = view();
  v.innerHTML = loading(t("Carico le chat…"));
  let list;
  try { list = await rpc("my_chats"); } catch (e) { v.innerHTML = empty("⚠️", t("Chat non caricate"), errText(e)); return; }
  let filter = "all", query = "";
  const draw = () => {
    const ql = query.toLowerCase();
    const out = list.filter((c) => (filter === "all" || (filter === "unread" && c.unread) || (filter === "deal" && ["inquiry", "sent", "offered"].includes(c.status)) || (filter === "arch" && ["completed", "declined", "cancelled"].includes(c.status)))
      && (!ql || `${c.other_name} ${c.file_name}`.toLowerCase().includes(ql)));
    $("cl").innerHTML = out.length ? out.map((c) => `<a class="maker" href="#/chat/${esc(c.id)}">${avatar(c.other_name, c.other_avatar)}
      <div class="grow"><strong translate="no">${esc(c.other_name)}</strong> ${c.unread ? chip(T("nuovo"), "dark") : ""}<div class="small muted">${statusPill(c.status)} <span translate="no">${esc(c.file_name || "")}</span></div>
      <div class="small">${c.last_mine ? T("Tu: ") : ""}<span translate="no">${esc(c.last_kind === "text" || !c.last_kind ? String(c.last_message || "").slice(0, 80) : tServer(c.last_message || ""))}</span></div></div>
      <span class="small muted">${esc(fmtWhen(c.last_at || c.updated_at))}</span></a>`).join("")
      : empty("💬", list.length ? t("Nessuna chat con questi filtri") : t("Nessuna chat"), t("Quando chiedi una stampa a un maker (o ne ricevi una) la chat compare qui: potete scrivervi, mandarvi foto e trattare sul prezzo."), list.length ? "" : `<a class="btn" href="#/">${T("Trova un maker")}</a>`);
  };
  v.innerHTML = `<h1>${T("Chat")}</h1><input type="search" id="cq" placeholder="${T("Cerca per nome o file")}">
    <div class="row" style="margin:8px 0">${[["all", "Tutte"], ["unread", "Da leggere"], ["deal", "In trattativa"], ["arch", "Archiviate"]].map(([k, l]) => `<label class="chip"><input type="radio" name="cf" value="${k}" ${k === "all" ? "checked" : ""}> ${T(l)}</label>`).join("")}</div>
    <div class="list" id="cl"></div>`;
  $("cq").oninput = (e) => { query = e.target.value; draw(); };
  v.querySelectorAll("input[name=cf]").forEach((r) => (r.onchange = () => { filter = r.value; draw(); }));
  draw();
}

// ================================================================ Pagina della richiesta (dettagli + chat)
export async function requestPage(id) {
  if (isGuest()) { location.hash = "#/accedi?next=" + encodeURIComponent("#/chat/" + id); return; }
  id = id.toLowerCase();
  const v = view();
  v.innerHTML = loading(t("Carico la richiesta…"));
  let d;
  try { d = await rpc("request_detail", { p_id: id }); } catch (e) { v.innerHTML = empty("⚠️", t("Richiesta non caricata"), errText(e)); return; }
  if (!d) { v.innerHTML = empty("🙈", t("Richiesta non disponibile"), t("Potrebbe essere stata eliminata insieme all'account di chi l'ha inviata.")); return; }
  const me = myId();
  const ctx = { id, d, me, reload: () => requestPage(id) };
  setTitle(t("Richiesta"));
  const isCustomer = d.role === "customer";
  const other = isCustomer ? d.maker_name : d.customer_name;
  import("./extra51.js").then((x) => x.pauseBox(id, !isCustomer, d.status || d.request?.status))
    .then(() => fileAccessBox(id)).catch(() => {});
  v.innerHTML = `<div class="backbar"><a class="btn ghost small" href="#/richieste">←</a><h1 class="grow" translate="no">${esc(other)}</h1>
      ${isCustomer ? `<a class="btn ghost small" href="#/m/${esc(d.maker_id)}">${T("Profilo")}</a>` : ""}<button class="btn ghost small" id="menu" aria-label="${T("Altre azioni")}">⋮</button></div>
    <div class="req-grid"><section id="cards"></section><section id="chatbox"></section></div>`;
  $("menu").onclick = () => menu(ctx);
  await Promise.all([drawCards(ctx), drawChat(ctx)]);
  rpc("request_seen", { p_id: id }).catch(() => {});
  import("./extra53.js").then((x) => x.requestExtras53(ctx)).then(() => import("./extra55.js")).then((x) => x.requestExtras55(ctx)).catch(() => {});
}

async function menu(ctx) {
  const { d } = ctx;
  const ex = ctx.extras || {};
  const dlg = dialog(`<h2>${T("Altre azioni")}</h2><div class="list">
    ${d.role === "customer" ? `<a class="mrow" href="#/m/${esc(d.maker_id)}">${T("Profilo del maker")}</a>` : hasRoute("#/maker/profilo") ? `<a class="mrow" href="#/cliente/${esc(d.id)}">${T("Profilo del cliente")}</a>` : ""}
    <button class="mrow" data-x="search">🔎 ${T("Cerca nella chat")}</button>
    <button class="mrow" data-x="summary">✨ ${T("Riassunto della chat")}</button>
    <button class="mrow" data-x="translate">🌐 ${T("Traduci la chat")}</button>
    <button class="mrow" data-x="mute">${isMuted(d.id) ? "🔔 " + T("Riattiva gli avvisi") : "🔕 " + T("Silenzia gli avvisi")}</button>
    <button class="mrow" data-x="report">⚑ ${d.role === "customer" ? T("Segnala il maker") : T("Segnala il cliente")}</button>
    <button class="mrow" data-x="block">${ex.i_blocked ? T("Sblocca {0}", d.role === "customer" ? d.maker_name : d.customer_name) : T("Blocca {0}", d.role === "customer" ? d.maker_name : d.customer_name)}</button></div>
    <div class="row end"><button class="btn ghost" data-x="close">${T("Chiudi")}</button></div>`);
  dlg.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => {
    const x = b.dataset.x;
    dlg.close();
    if (x === "report") (await import("./explore.js")).reportDialog("request", d.id);
    if (x === "summary") return chatSummary(ctx);
    if (x === "translate") return chatTranslate(ctx);
    if (x === "mute") { const on = !isMuted(d.id); setMuted(d.id, on); return toast(on ? t("Avvisi silenziati per questa chat") : t("Avvisi riattivati per questa chat")); }
    if (x === "search") { const qq = (await formBox({ title: t("Cerca nella chat"), fields: [{ id: "q", label: "", required: true }], ok: t("Cerca") }))?.q; if (qq) highlightChat(qq); }
    if (x === "block") {
      const name = d.role === "customer" ? d.maker_name : d.customer_name;
      if (ex.i_blocked) { try { await rpc("unblock_user", { p_user: ex.other_id }); toast(t("Sbloccato")); ctx.reload(); } catch (e) { toast(errText(e)); } return; }
      if (!await confirmBox({ title: t("Bloccare {0}?", name), text: t("Non potrete più scrivervi né mandarvi richieste o offerte. Puoi sbloccarlo quando vuoi dal Profilo."), ok: t("Blocca"), danger: true })) return;
      try { await rpc("block_request_party", { p_request: d.id }); toast(t("Bloccato")); ctx.reload(); } catch (e) { toast(errText(e)); }
    }
  }));
}
// --- l'AI nella chat (Lotto3Ui, GrowthAiUi nell'app)
async function chatSummary(ctx) {
  const dl = dialog(`<h2>✨ ${T("Riassunto della chat")}</h2><div id="sum">${loading(t("Leggo la chat…"))}</div><div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button></div>`);
  dl.querySelector("[data-close]").onclick = () => dl.close();
  try {
    const r = await aiAssist("summary", { role: ctx.d.role === "maker" ? "maker" : "customer", messages: chatLines(ctx.msgs || [], ctx.me) });
    dl.querySelector("#sum").innerHTML = `<p style="white-space:pre-wrap">${esc(r.summary)}</p><p class="small muted">${T("Scritto dall'AI: vale quello che vi siete scritti in chat.")}</p>`;
  } catch (e) { dl.querySelector("#sum").innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
}
async function chatTranslate(ctx) {
  const src = (ctx.msgs || []).filter((m) => (m.kind || "text") === "text" && (m.body || "").trim()).slice(-30);
  const dl = dialog(`<h2>🌐 ${T("Chat tradotta")}</h2><div id="tr">${loading(t("Traduco…"))}</div><div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button></div>`);
  dl.querySelector("[data-close]").onclick = () => dl.close();
  try {
    const r = await aiAssist("translate", { messages: src.map((m, i) => ({ i, text: String(m.body).slice(0, 400) })) });
    const map = Object.fromEntries((r.translations || []).map((x) => [x.i, x.text]));
    dl.querySelector("#tr").innerHTML = src.map((m, i) => `<p><strong>${m.sender_id === ctx.me ? T("Tu") : T("Lui/lei")}:</strong> ${esc(map[i] ?? m.body)}</p>`).join("")
      + `<p class="small muted">${T("Tradotto dall'AI nella lingua dell'app: per i dettagli importanti (prezzi, date) rileggi il messaggio originale.")}</p>`;
  } catch (e) { dl.querySelector("#tr").innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
}
async function suggestReplies(ctx, btn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.textContent = "✨ …";
  try {
    const r = await aiAssist("replies", { role: ctx.d.role === "maker" ? "maker" : "customer", messages: chatLines(ctx.msgs || [], ctx.me) });
    const dl = dialog(`<h2>${T("Risposte suggerite")}</h2><div class="list">${(r.replies || []).slice(0, 3).map((x, i) => `<button class="mrow" data-i="${i}" translate="no">${esc(x)}</button>`).join("")}</div>
      <p class="small muted">${T("Tocca una risposta per metterla nel campo di testo: puoi cambiarla prima di inviarla.")}</p><div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button></div>`);
    dl.querySelector("[data-close]").onclick = () => dl.close();
    dl.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { $("t").value = r.replies[+b.dataset.i]; dl.close(); $("t").focus(); }));
  } catch (e) { toast(errText(e)); }
  finally { btn.disabled = false; btn.textContent = "✨ " + t("Suggerisci"); }
}
/** Il maker fa guardare all'AI la foto del pezzo finito prima di consegnarlo. */
async function defectCheck(path, box) {
  box.innerHTML = loading(t("Guardo la foto…"));
  try {
    const { data, error } = await sb.storage.from("request-files").download(path);
    if (error) throw error;
    const bmp = await createImageBitmap(data).catch(() => { throw new Error("PP: " + t("Non riesco a leggere la foto.")); });
    const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const b64 = c.toDataURL("image/jpeg", 0.82).split(",")[1];
    const r = await aiAssist("photo_check", { image_b64: b64 });
    box.innerHTML = `<p>${{ ok: "✅ ", issues: "⚠ " }[r.verdict] || "❔ "}${esc(r.summary)}</p>${(r.issues || []).map((i) => `<div class="notice"><strong>${esc(i.problem)}</strong><br><span class="small">${esc(i.advice)}</span></div>`).join("")}
      <p class="small muted">${T("Lo fa l'AI da una foto: può sbagliare o non vedere un difetto. Il controllo del pezzo vero resta tuo.")}</p><button class="btn ghost small" data-act="defectCheck">${T("Ricontrolla")}</button>`;
  } catch (e) { box.innerHTML = `<p class="bad small">${esc(errText(e))}</p><button class="btn ghost small" data-act="defectCheck">${T("Controlla la foto")}</button>`; }
  box.querySelector("[data-act=defectCheck]")?.addEventListener("click", () => defectCheck(path, box));
}

function highlightChat(qq) {
  const box = $("msgs");
  if (!box) return;
  const hit = [...box.querySelectorAll(".bubble")].find((b) => b.textContent.toLowerCase().includes(qq.toLowerCase()));
  if (!hit) return toast(t("Nessun messaggio trovato"));
  hit.scrollIntoView({ block: "center" });
  hit.classList.add("hit");
  setTimeout(() => hit.classList.remove("hit"), 2500);
}

// ---------------------------------------------------------------- schede della richiesta
async function drawCards(ctx) {
  const { id, d } = ctx;
  const isCustomer = d.role === "customer", shipping = d.delivery === "shipping", s = d.status;
  const [extras, more, review, offers, note, edu, hint, cust, timer, slots, siblings, dispute, crit, subs, code] = await Promise.all([
    rpcOr("request_extras", { p_id: id }, {}), rpcOr("request_more", { p_request: id }, null),
    sb.from("reviews").select("*").eq("request_id", id).maybeSingle().then((r) => r.data).catch(() => null),
    rpcOr("chat_offers", { p_request: id }, []),
    sb.from("request_notes").select("body").eq("request_id", id).eq("user_id", ctx.me).maybeSingle().then((r) => r.data?.body || "").catch(() => ""),
    !isCustomer ? rpcOr("request_customer_edu", { p_request: id }, null) : null,
    !isCustomer && ["sent", "offered"].includes(s) ? rpcOr("price_hint", { p_request: id }, null) : null,
    !isCustomer ? rpcOr("customer_card", { p_request: id }, null) : null,
    !isCustomer && ["accepted", "printing"].includes(s) ? rpcOr("timer_get", { p_request: id }, null) : null,
    !shipping && ["accepted", "printing", "ready"].includes(s) ? rpcOr("pickup_slots_list", { p_request: id }, []) : [],
    isCustomer && d.file_path && ["sent", "offered", "accepted", "printing", "ready", "completed"].includes(s) ? rpcOr("request_siblings", { p_request: id }, []) : [],
    rpcOr("dispute_for_request", { p_request: id }, null),
    isCustomer && s === "completed" ? rpcOr("review_criteria_get", { p_request: id }, null) : null,
    !isCustomer && ["accepted", "printing"].includes(s) ? rpcOr("subcontract_inbox", {}, []) : [],
    s === "ready" && !shipping && isCustomer ? rpcOr("pickup_code_get", { p_request: id }, null) : null,
  ]);
  ctx.extras = extras || {};
  const ex = ctx.extras;
  const out = [];
  // Stato
  const closed = s === "declined" || s === "cancelled";
  out.push(`<div class="card"><div class="row">${statusPill(s)}<span class="small muted grow">${T("inviata {0}", fmtWhen(d.created_at))}</span></div>
    <h2>${esc(statusLabel(s, d.delivery, isCustomer))}</h2>${statusHelp(d)}
    ${closed && d.cancel_reason ? `<p class="small">${T("Motivo: {0}", tServer(d.cancel_reason))}</p>` : ""}
    ${!closed && s !== "inquiry" ? `<div class="steps">${STEPS.map((x, i) => `<span class="${i <= STEPS.indexOf(s) ? "on" : ""}"></span>`).join("")}</div>` : ""}</div>`);
  out.push(`<div id="nda"></div>`);   // 125: richiesta riservata
  // 106: stampa in diretta (la riempie live.js)
  if (["accepted", "printing", "ready"].includes(s)) out.push(`<div id="live"></div>`);
  if (["printing", "ready", "completed"].includes(s)) out.push(`<div id="tl"></div>`);   // 131: timelapse
  if (isCustomer && ["inquiry", "sent"].includes(s)) out.push(`<p class="small muted">${ex.other_seen_at ? "👀 " + T("{0} ha visto la richiesta {1}", d.maker_name, fmtWhen(ex.other_seen_at)) : T("{0} non ha ancora aperto la richiesta", d.maker_name)}</p>`);
  if (edu) out.push(`<p class="small">🎓 ${T("Cliente verificato: {0}", edu)}</p>`);
  // Urgente, data preferita, garanzia, ristampa, com'è andata
  if (more) {
    const lines = [];
    if (more.urgent) lines.push(`<strong class="bad">${T("URGENTE")}</strong>`);
    if (more.preferred_date) lines.push(T("Data preferita dal cliente: {0}", fmtDay(more.preferred_date)));
    if (more.warranty_days > 0 && s === "completed") lines.push(T("Garanzia del maker: {0} giorni dalla consegna.", more.warranty_days));
    let actions = "";
    if (isCustomer && more.followup_due && !more.followup) actions += `<p><strong>${T("Com'è andata dopo una settimana? Il pezzo funziona?")}</strong></p><div class="row">${[["great", "Benissimo"], ["ok", "Bene"], ["problem", "Ho un problema"]].map(([k, l]) => `<button class="btn ghost small" data-act="followup" data-id="${k}">${T(l)}</button>`).join("")}</div>`;
    if (more.reprint?.status === "pending" && isCustomer) actions += `<p><strong>${more.reprint.pct >= 100 ? T("Il maker ti propone una ristampa gratuita") : T("Il maker ti propone una ristampa con il {0}% di sconto", more.reprint.pct)}</strong>${more.reprint.note ? `<br><span translate="no">${esc(more.reprint.note)}</span>` : ""}</p>
      <div class="row"><button class="btn small" data-act="reprintYes">${T("Accetta la ristampa")}</button><button class="btn ghost small" data-act="reprintNo">${T("No, grazie")}</button></div>`;
    if (more.reprint?.status === "pending" && !isCustomer) actions += `<p class="small">${T("Ristampa proposta: aspetti la risposta del cliente.")}</p>`;
    if (more.reprint?.status === "accepted" && more.reprint.new_request_id) actions += `<a class="btn small" href="#/chat/${esc(more.reprint.new_request_id)}">${T("Apri la ristampa")}</a>`;
    if (!isCustomer && s === "completed" && (!more.reprint || more.reprint.status === "declined")) actions += `${more.defect_reported ? `<p class="bad small">${T("Il cliente ha segnalato un difetto.")}</p>` : ""}<button class="btn ghost small" data-act="reprintOffer">${T("Proponi una ristampa")}</button>`;
    if (lines.length || actions) out.push(`<div class="card">${lines.map((l) => `<p>${l}</p>`).join("")}${actions}</div>`);
  }
  // Il cliente (per il maker)
  if (cust) out.push(`<div class="card"><div class="row"><h3 class="grow">${T("Il cliente: {0}", d.customer_name)}</h3>${cust.blocked ? chip(T("Lista nera"), "bad") : ""}</div>
    <p class="small">${[cust.done_with_me === 0 ? t("Prima stampa con te") : cust.done_with_me === 1 ? t("1 stampa già fatta con te") : t("{0} stampe già fatte con te", cust.done_with_me),
      cust.no_shows > 0 ? "⚠ " + (cust.no_shows === 1 ? t("1 ritiro mancato") : t("{0} ritiri mancati", cust.no_shows)) : ""].filter(Boolean).map(esc).join(" · ")}</p>
    <textarea id="cnote" maxlength="500" placeholder="${T("Es. vuole sempre il nero opaco, paga puntuale")}">${esc(cust.note || "")}</textarea>
    <div class="row"><button class="btn ghost small" data-act="custNote">${T("Salva nota")}</button>
      ${!shipping && s === "ready" && !cust.no_show_here ? `<button class="btn ghost small" data-act="noShow">${T("Non è venuto a ritirare")}</button>` : ""}
      <button class="btn ghost small" data-act="blacklist">${cust.blocked ? T("Togli dalla lista nera") : T("Metti in lista nera")}</button>
      ${hasRoute("#/maker/profilo") ? `<a class="btn ghost small" href="#/cliente/${esc(id)}">${T("Profilo del cliente")}</a>` : ""}</div>
    ${cust.no_show_here ? `<p class="small muted">${T("Hai segnato un ritiro mancato per questa richiesta.")}</p>` : ""}</div>`);
  // Timer di stampa
  if (!isCustomer && ["accepted", "printing"].includes(s)) {
    const left = timer ? (new Date(timer) - Date.now()) / 60000 : null;
    out.push(`<div class="card"><h3>⏱ ${T("Timer di stampa")}</h3>${timer ? (left > 0 ? `<p>${T("Finisce alle {0}", fmtTime(timer))}</p>` : `<p class="bad">${T("Tempo finito: controlla la stampante!")}</p>`) + `<button class="btn ghost small" data-act="timer" data-id="0">${T("Ferma timer")}</button>`
      : `<p class="small muted">${T("Metti la durata che ti dà lo slicer: a fine stampa il telefono ti avvisa, anche ad app chiusa.")}</p><div class="row">${[30, 60, 120, 240, 480].map((m) => `<button class="btn ghost small" data-act="timer" data-id="${m}">${fmtMinutes(m)}</button>`).join("")}<button class="btn ghost small" data-act="timerOther">${T("Altro…")}</button></div>`}</div>`);
  }
  // Subappalto
  const sub = subs.find((x) => x.request_id === id && x.direction === "out" && ["pending", "accepted", "done"].includes(x.status));
  if (!isCustomer && ["accepted", "printing"].includes(s)) {
    out.push(`<div class="card"><h3>🤝 ${T("Subappalto")}</h3>${sub ? `<p>${sub.status === "pending" ? T("In attesa di risposta da {0} · compenso {1} €", sub.other_name, num(sub.price)) : sub.status === "accepted" ? T("{0} sta stampando il pezzo · compenso {1} €", sub.other_name, num(sub.price)) : T("{0} ha finito: il pezzo è pronto da ritirare · compenso {1} €", sub.other_name, num(sub.price))}</p>
      ${sub.status === "pending" ? `<button class="btn ghost small" data-act="subWithdraw" data-id="${esc(sub.id)}">${T("Ritira la proposta")}</button>` : ""}`
      : `<button class="btn ghost small" data-act="subOffer">${T("Subappalta questo lavoro")}</button>`}</div>`);
  }
  // Prezzo suggerito
  if (hint && hint.count >= 3 && hint.total_mid != null) out.push(`<div class="card"><h3>${T("Prezzo suggerito dai lavori simili")}</h3><p>${T("Di solito {0} €, tra {1} e {2} €", num(hint.total_mid), num(hint.total_low), num(hint.total_high))}</p>
    <p class="small muted">${T("Calcolato su {0} lavori consegnati negli ultimi 12 mesi con lo stesso materiale e dimensioni simili. È solo un'indicazione: conta il tuo costo reale.", hint.count)}</p></div>`);
  // Calendario
  const chosenSlot = slots.find((x) => x.chosen);
  if (["accepted", "printing", "ready"].includes(s) && (chosenSlot || d.offer_ready_date)) out.push(`<button class="btn ghost" data-act="ics">📅 ${chosenSlot ? T("Aggiungi il ritiro al calendario") : T("Aggiungi la data al calendario")}</button>`);
  // Contestazione
  if (dispute) out.push(`<div class="card"><h3>⚖️ ${T("Contestazione")}</h3><p>${esc(dispute.status === "open" ? t("Aperta: l'amministratore la sta guardando.") : dispute.status === "waiting" ? t("In attesa di una risposta da voi in chat.") : dispute.status === "rejected" ? t("Respinta") : t(dispute.resolution_label || "Contestazione chiusa"))}</p>${dispute.resolution_note ? `<p class="small" translate="no">${esc(dispute.resolution_note)}</p>` : ""}</div>`);
  else if (["accepted", "printing", "ready", "completed"].includes(s)) out.push(`<button class="btn ghost small" data-act="dispute">${T("C'è un problema? Apri una contestazione")}</button>`);
  // Azioni principali
  out.push(actionsHtml(d));
  // Codice di ritiro
  if (s === "ready" && !shipping) out.push(isCustomer ? (code ? `<div class="card" style="text-align:center"><h3>${T("Codice di ritiro")}</h3><p class="code" translate="no">${esc(code)}</p><p class="small muted">${T("Quando ritiri, dillo al maker: lui lo inserisce e la consegna si chiude da sola.")}</p></div>` : "")
    : `<div class="card"><h3>${T("Codice di ritiro del cliente")}</h3><p class="small muted">${T("Al ritiro chiedi al cliente le 4 cifre che vede nella sua app.")}</p><div class="row"><input id="pcode" inputmode="numeric" maxlength="4" style="width:120px"><button class="btn small" data-act="pcode">${T("Verifica")}</button></div></div>`);
  // Orari di ritiro
  if (!shipping && ["accepted", "printing", "ready"].includes(s)) {
    let addr = null;
    if (isCustomer) addr = await rpcOr("pickup_address_get", { p_request: id }, null);
    out.push(`<div class="card"><h3>📍 ${T("Ritiro")}</h3>${addr ? `<p translate="no">${esc(addr)}</p><a class="btn ghost small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}">${T("Apri in Maps")}</a>` : ""}
      ${chosenSlot ? `<p><strong>${T("Ritiro fissato: {0}", fmtLongDay(chosenSlot.slot_at) + " " + fmtTime(chosenSlot.slot_at))}</strong></p>` : slots.length ? (isCustomer ? `<p>${T("Scegli quando passi:")}</p><div class="row">${slots.map((x) => `<button class="btn ghost small" data-act="slot" data-id="${esc(x.id)}">${esc(fmtLongDay(x.slot_at) + " " + fmtTime(x.slot_at))}</button>`).join("")}</div>` : `<p class="small">${slots.map((x) => esc(fmtDateTime(x.slot_at))).join(" · ")}</p>`) : isCustomer ? `<p class="small muted">${T("Il maker ti proporrà qui gli orari di ritiro.")}</p>` : ""}
      ${!isCustomer ? `<p class="small muted">${T("Proponi fino a 3 orari: il cliente ne sceglie uno con un tocco.")}</p><button class="btn ghost small" data-act="slots">${slots.length ? T("Cambia orari") : T("Proponi orari")}</button>` : ""}</div>`);
  }
  // Più preventivi
  if (isCustomer && d.file_path && ["sent", "offered", "accepted", "printing", "ready", "completed"].includes(s) && (siblings.length > 1 || ["sent", "offered"].includes(s))) {
    out.push(`<div class="card"><h3>${siblings.length > 1 ? T("Confronta le offerte") : T("Vuoi più preventivi?")}</h3>
      ${siblings.length > 1 ? `<div class="list">${siblings.map((x) => `<a class="maker" href="#/chat/${esc(x.id)}"><span class="grow"><strong translate="no">${esc(x.maker_name)}</strong>${x.id === id ? " · " + T("questa") : ""}<br><span class="small muted">${esc(statusLabel(x.status, d.delivery, true))}${x.rating_avg ? " · ★ " + num(x.rating_avg, 1) : ""}</span></span>
        <strong>${x.offer_price != null ? euro(x.offer_price) + (x.offer_ready_date ? `<br><span class="small">${T("entro il {0}", fmtDay(x.offer_ready_date))}</span>` : "") : T("in attesa")}</strong></a>`).join("")}</div>`
      : `<p class="small muted">${T("Manda lo stesso file ad altri maker vicini e confronta prezzi e tempi qui.")}</p>`}
      ${["sent", "offered"].includes(s) ? `<button class="btn ghost small" data-act="otherMakers">${T("Chiedi anche ad altri maker")}</button>` : ""}</div>`);
  }
  // 31 · Punto di ritiro partner o locker
  if (!closed && ["sent", "offered", "accepted", "printing", "ready"].includes(s)) {
    out.push(`<div class="card" id="ppoint" data-req="${esc(id)}"></div>`);
    setTimeout(() => pickupPointCard(id, isCustomer, d, s), 0);
  }
  // Ricevuta
  if (["accepted", "printing", "ready", "completed"].includes(s)) out.push(`<button class="btn ghost small" data-act="receipt">🧾 ${T("Scarica la ricevuta (PDF)")}</button>`);
  if (s === "offered" && d.offer_price != null) out.push(`<button class="btn ghost small" data-act="quote">📄 ${T("Scarica il preventivo (PDF)")}</button>`);
  // 7 · il maker restituisce una parte al cliente (soldi ancora trattenuti)
  if (!isCustomer && ["accepted", "printing", "ready", "completed"].includes(s) && hasRoute("#/pagamenti")) out.push(`<button class="btn ghost small" data-act="makerRefund">↩️ ${T("Rimborsa una parte al cliente")}</button>`);
  // Note private
  out.push(`<div class="card"><h3>📝 ${T("Note private")}</h3><textarea id="pnote" maxlength="2000" placeholder="${T("Solo tu le vedi: misure, accordi, promemoria…")}">${esc(note)}</textarea><span class="small muted" id="pnote-s"></span></div>`);
  // Pagamento
  if (isCustomer && d.offer_price != null && ["offered", "accepted", "printing", "ready", "completed"].includes(s) && hasRoute("#/pagamenti")) out.push(`<a class="mrow" href="#/pagamento/${esc(id)}"><span class="mrow-ico">💳</span><span class="grow"><strong>${s === "completed" ? T("Pagamento e mancia") : T("Pagamento")}</strong><br><span class="small muted">${s === "offered" ? T("{0} € · paghi dopo aver accettato l'offerta", num(d.offer_price)) : T("{0} € · con carta o come vi accordate in chat", num(d.offer_price))}<br>🛡️ ${T("Con la carta i soldi restano protetti fino alla consegna")}</span></span><span class="muted">›</span></a>`);
  // Foto del pezzo finito
  if (["printing", "ready", "completed"].includes(s) && !(isCustomer && !ex.final_photo_path)) {
    const st = ex.photo_status;
    out.push(`<div class="card"><h3>📸 ${T("Foto del pezzo finito")}</h3>
      ${ex.final_photo_path ? `<img class="private-photo" data-path="${esc(ex.final_photo_path)}" alt="" style="max-width:100%;border-radius:12px">
        <p>${chip(st === "approved" ? T("Approvata") : st === "rejected" ? T("Da correggere") : T("Da confermare"), st === "approved" ? "green" : st === "rejected" ? "bad" : "warn")}</p>${ex.photo_note ? `<p class="small">${T("Nota del cliente: {0}", "")}<span translate="no">${esc(ex.photo_note)}</span></p>` : ""}` : ""}
      ${isCustomer && st === "pending" ? `<p class="small muted">${T("Controlla che il pezzo sia come lo volevi prima del ritiro o della spedizione.")}</p><div class="row"><button class="btn small" data-act="photoOk">${T("Va bene")}</button><button class="btn ghost small" data-act="photoFix">${T("Chiedi correzione")}</button></div>` : ""}
      ${!isCustomer && s !== "completed" ? `${ex.final_photo_path ? "" : `<p class="small muted">${T("Prima di consegnare manda una foto del pezzo: il cliente la conferma e si evitano sorprese.")}</p>`}<button class="btn ghost small" data-act="finalPhoto">${ex.final_photo_path ? T("Manda una nuova foto") : T("Manda la foto")}</button>` : ""}</div>`);
  }
  // 122 · Controllo qualità con il calibro
  if (["printing", "ready", "completed"].includes(s)) out.push(`<div id="qc"></div>`);
  // Controllo difetti con l'AI (solo il maker, sulla foto del pezzo finito)
  if (!isCustomer && ex.final_photo_path && s !== "cancelled") out.push(`<div class="card"><h3>🔎 ${T("Controllo difetti con l'AI")}</h3><div id="defect">
    <p class="small muted">${T("Prima di consegnare, l'AI guarda la foto del pezzo e segnala difetti visibili (fili, bave, strati irregolari, deformazioni) con un consiglio per ognuno.")}</p>
    <button class="btn ghost small" data-act="defectCheck">${T("Controlla la foto")}</button></div></div>`);
  // Tracking
  if (shipping && ["printing", "ready", "completed"].includes(s)) {
    const has = ex.carrier || ex.tracking_code;
    out.push(`<div class="card"><h3>🚚 ${T("Spedizione")}</h3>${has ? `<p>${T("Corriere")}: <strong translate="no">${esc(ex.carrier || "")}</strong><br>${T("Codice")}: <strong translate="no">${esc(ex.tracking_code || "")}</strong></p><a class="btn ghost small" target="_blank" rel="noopener" href="${esc(trackUrl(ex.carrier, ex.tracking_code))}">${T("Segui il pacco")}</a>`
      : `<p class="small muted">${isCustomer ? T("Il maker aggiungerà qui il codice di tracking quando spedisce.") : T("Quando spedisci, aggiungi corriere e codice: il cliente potrà seguire il pacco.")}</p>`}
      ${!isCustomer && s !== "completed" ? `<button class="btn ghost small" data-act="tracking">${has ? T("Cambia tracking") : T("Aggiungi tracking")}</button> <button class="btn ghost small" data-act="shipLabel">📦 ${T("Prepara l'etichetta")}</button>` : ""}</div>`);
  }
  // Ristampa, difetti, vetrina, recensioni
  if (isCustomer && s === "completed" && !ex.files_purged) out.push(`<button class="btn ghost" data-act="reorder">🔁 ${T("Ristampa uguale")}</button>`);
  if (!isCustomer && s === "completed" && hasRoute("#/maker/profilo")) out.push(`<a class="mrow" href="#/cliente/${esc(id)}"><span class="mrow-ico">⭐</span><span class="grow"><strong>${T("Valuta {0}", d.customer_name)}</strong><br><span class="small muted">${T("Aiuta gli altri maker a conoscere i clienti.")}</span></span></a>`);
  if (isCustomer && s === "completed") {
    const hrs = (Date.now() - new Date(d.updated_at)) / 3600000, w = more?.warranty_days || 0;
    if (hrs < Math.max(48, w * 24)) out.push(`<div class="card"><h3>${T("Il pezzo ha un difetto?")}</h3><p class="small muted">${w > 2 ? T("Sei coperto dalla garanzia del maker ({0} giorni): segnalalo e il maker può proporti una ristampa.", w) : T("Segnalalo entro 48 ore dalla consegna: il maker e il nostro team lo vedono.")}</p><button class="btn ghost small" data-act="defect">${T("Segnala un difetto")}</button></div>`);
  }
  if (!isCustomer && s === "completed" && ex.final_photo_path && hasRoute("#/maker/vetrina")) out.push(`<a class="btn ghost" href="#/maker/vetrina?da=${esc(id)}">🏪 ${T("Metti in vetrina")}</a>`);
  if (ex.files_purged) out.push(`<p class="small muted">${T("Per la tua privacy, i file di questa richiesta sono stati cancellati qualche tempo dopo la consegna.")}</p>`);
  // Recensione
  if (s === "completed" && (isCustomer || review)) {
    out.push(`<div class="card"><h3>${isCustomer && !review ? T("Com'è andata?") : T("Recensione")}</h3>
      ${review ? `<p><span class="stars">${stars(review.rating)}</span></p>${review.comment ? `<p translate="no">${esc(review.comment)}</p>` : ""}${review.reply ? `<p class="small muted">${T("Risposta di {0}", d.maker_name)}: <span translate="no">${esc(review.reply)}</span></p>` : ""}` : ""}
      ${isCustomer ? `${review ? "" : `<p class="small muted">${T("La tua recensione aiuta gli altri a scegliere. Si vede il tuo nome accorciato (es. Mario R.).")}</p>`}
        <div class="starpick" id="sp">${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" class="${review && review.rating >= n ? "on" : ""}">★</button>`).join("")}</div>
        <textarea id="rc" maxlength="1000" placeholder="${T("Racconta com'è andata (facoltativo)")}">${esc(review?.comment || "")}</textarea>
        <button class="btn small" data-act="review">${review ? T("Aggiorna la recensione") : T("Pubblica la recensione")}</button>` : !review.reply ? `<button class="btn ghost small" data-act="reply">${T("Rispondi alla recensione")}</button>` : ""}</div>`);
    if (isCustomer && review) {
      out.push(`<div class="card"><h3>${T("Foto nella recensione")}</h3><p class="small muted">${T("Una foto del pezzo aiuta gli altri a scegliere.")}</p><button class="btn ghost small" data-act="reviewPhoto">${T("Aggiungi")}</button></div>
        <div class="card"><h3>${T("Video nella recensione")}</h3><p class="small muted">${T("Un video breve (massimo 30 secondi) mostra il pezzo meglio di mille parole.")}</p><button class="btn ghost small" data-act="reviewVideo">${T("Aggiungi")}</button></div>
        <div class="card"><h3>${crit?.quality != null ? T("Le tue valutazioni") : T("Valuta nel dettaglio")}</h3>${[["q", "Qualità del pezzo", crit?.quality], ["p", "Puntualità", crit?.punctuality], ["c", "Comunicazione", crit?.communication]].map(([k, l, val]) => `<div class="row"><span class="grow">${T(l)}</span><select id="cr-${k}" style="width:auto">${[1, 2, 3, 4, 5].map((n) => `<option ${Math.round(val || 5) === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>`).join("")}
        <button class="btn ghost small" data-act="criteria">${T("Salva")}</button></div>`);
    }
  }
  // Migliorie 56: recensione su Google, biglietto per il pacco, colori per parte
  if (["completed", "sent", "offered"].includes(s)) {
    out.push(`<div id="pp56-after"></div>`);
    setTimeout(() => import("./extra56.js").then((x) => x.afterDelivery(id, isCustomer, s)).catch(() => {}), 0);
  }
  // Offerta, dettagli, file, indirizzo
  if (d.offer_price != null) out.push(`<div class="card"><h3>${T("Offerta del maker")}</h3><p class="big">${euro(d.offer_price)}</p>${d.offer_ready_date ? `<p>${T("Pronta entro {0}", fmtLongDay(d.offer_ready_date))}</p>` : ""}${d.offer_note ? `<p translate="no">“${esc(d.offer_note)}”</p>` : ""}${isCustomer && d.est_total != null ? `<p class="small muted">${T("La stima dell'app era ≈ {0} €", num(d.est_total))}</p>` : ""}</div>`);
  out.push(`<div class="card"><h3>${T("Dettagli")}</h3><table class="calc">
    <tr><td>${isCustomer ? T("Maker") : T("Cliente")}</td><td translate="no">${esc(isCustomer ? d.maker_name : d.customer_name)}</td></tr>
    ${d.printer_name ? `<tr><td>${T("Stampante")}</td><td translate="no">${esc(d.printer_name)}</td></tr>` : ""}
    ${d.material ? `<tr><td>${T("Materiale")}</td><td>${esc(t(d.material))}</td></tr>` : ""}${d.color ? `<tr><td>${T("Colore")}</td><td translate="no">${esc(d.color)}</td></tr>` : ""}
    <tr><td>${T("Quantità")}</td><td>${d.quantity}</td></tr><tr><td>${T("Consegna")}</td><td>${shipping ? T("Spedizione") : T("Ritiro di persona")}</td></tr>
    ${d.size_x != null ? `<tr><td>${T("Misure")}</td><td>${esc(sizeLabel(d.size_x, d.size_y, d.size_z))}</td></tr>` : ""}
    ${d.est_volume_cm3 != null ? `<tr><td>${T("Volume")}</td><td>${num(d.est_volume_cm3, 1)} cm³</td></tr>` : ""}
    ${d.offer_price == null && d.est_total != null ? `<tr><td>${T("Stima dell'app")}</td><td>≈ ${euro(d.est_total)}</td></tr>` : ""}</table>
    ${d.notes ? `<p><strong>${T("Note")}</strong><br><span translate="no" style="white-space:pre-wrap">${esc(d.notes)}</span></p>` : ""}</div>`);
  if (d.file_path && !ex.files_purged) out.push(fileCardHtml(d));
  if (shipping) out.push(`<div class="card"><h3>${T("Indirizzo di spedizione")}</h3>${d.address ? `<p translate="no">${esc(d.address.full_name)}<br>${esc(d.address.street)}<br>${esc(d.address.zip)} ${esc(d.address.city)} ${esc(d.address.province || "")}${d.address.phone ? "<br>" + esc(t("Tel. {0}", d.address.phone)) : ""}</p>`
    : `<p class="small muted">${isCustomer ? T("Il maker lo vede solo dopo che accetti l'offerta.") : T("Visibile quando il cliente accetta la tua offerta.")}</p>`}</div>`);
  $("cards").innerHTML = out.join("");
  wireCards(ctx, { review, more, slots, offers });
  wireFile(ctx);
  loadPrivatePhotos($("cards"));
  if ($("live")) liveCard($("live"), id, { waiting: ["accepted", "printing"].includes(s) });
  if ($("tl")) timelapseCard($("tl"), id);
  if ($("nda")) ndaCard($("nda"), { id, customer: isCustomer, reload: ctx.reload });
  if ($("qc")) qcCard($("qc"), { id, me: ctx.me, maker: !isCustomer, status: s, reload: ctx.reload });
}

function statusHelp(d) {
  const c = d.role === "customer";
  const m = {
    inquiry: c ? "Hai scritto al maker: quando vuoi, manda il file per avere un'offerta." : "Il cliente ti ha scritto: rispondi in chat.",
    sent: c ? "Il maker sta guardando il file: ti manderà prezzo e data." : "Guarda il file e fai la tua offerta, oppure rifiuta.",
    offered: c ? "Il maker ti ha fatto un'offerta: accettala o rifiutala qui sotto." : "Hai fatto l'offerta: aspetta la risposta del cliente.",
    accepted: c ? "Offerta accettata: il maker inizierà a stampare." : "Il cliente ha accettato: inizia la stampa quando puoi.",
    printing: c ? "Il pezzo è in stampa." : "Quando è pronto segnalo qui sotto.",
    ready: d.delivery === "shipping" ? (c ? "Il pezzo è in viaggio verso di te." : "Spedito: aspetta che il cliente confermi.") : (c ? "Il pezzo è pronto: passa a ritirarlo." : "Pronto: aspetta che il cliente passi a ritirarlo."),
    completed: "Consegna completata.",
  }[d.status];
  return m ? `<p class="small muted">${T(m)}</p>` : "";
}
function trackUrl(carrier, code) {
  const c = String(carrier || "").toLowerCase(), k = encodeURIComponent(code || "");
  if (c.includes("brt")) return `https://vas.brt.it/vas/sped_det_show.hsm?referer=sped_numspe_par.htm&Nspediz=${k}`;
  if (c.includes("poste") || c.includes("sda")) return `https://www.poste.it/cerca/index.html#/risultati-spedizioni/${k}`;
  if (c.includes("gls")) return `https://www.gls-italy.com/it/servizi-online/ricerca-spedizioni?match=${k}`;
  if (c.includes("dhl")) return `https://www.dhl.com/it-it/home/tracking.html?tracking-id=${k}`;
  if (c.includes("ups")) return `https://www.ups.com/track?tracknum=${k}`;
  if (c.includes("fedex") || c.includes("tnt")) return `https://www.fedex.com/fedextrack/?trknbr=${k}`;
  if (c.includes("inpost")) return `https://inpost.it/trova-il-tuo-pacco?number=${k}`;
  return `https://www.google.com/search?q=${encodeURIComponent((carrier || "") + " " + (code || ""))}`;
}
function actionsHtml(d) {
  const c = d.role === "customer", s = d.status, ship = d.delivery === "shipping";
  let p = null, sec = null;
  if (c) {
    if (s === "sent" || s === "accepted") sec = ["cancel", t("Annulla richiesta")];
    if (s === "offered") { p = ["accept", t("Accetta · {0} €", num(d.offer_price || 0))]; sec = ["rejectOffer", t("Rifiuta l'offerta")]; }
    if (s === "ready") p = ["complete", ship ? t("Ho ricevuto il pezzo") : t("Ho ritirato il pezzo")];
  } else {
    if (s === "sent") { p = ["offer", t("Fai un'offerta")]; sec = ["decline", t("Rifiuta")]; }
    if (s === "offered") { p = ["offer", t("Modifica offerta")]; sec = ["decline", t("Rifiuta")]; }
    if (s === "accepted") { p = ["start", t("Inizia la stampa")]; sec = ["cancel", t("Annulla")]; }
    if (s === "printing") { p = ["ready", ship ? t("Segna come spedita") : t("Segna come pronta")]; sec = ["cancel", t("Annulla")]; }
    if (s === "ready") p = ["complete", t("Segna come consegnata")];
  }
  if (!p && !sec) return "";
  return `<div class="actions">${p ? `<button class="btn wide" data-act="${p[0]}">${esc(p[1])}</button>` : ""}${sec ? `<button class="btn ghost wide bad" data-act="${sec[0]}">${esc(sec[1])}</button>` : ""}</div>`;
}

function fileCardHtml(d) {
  const pref = preferredSlicer();
  return `<div class="card"><div class="row"><span style="font-size:22px">🧊</span><span class="grow"><strong translate="no">${esc(d.file_name)}</strong><br><span class="small muted">${kb(d.file_size)}</span></span></div>
    <canvas id="stlview" class="stlview" hidden></canvas>
    <div class="row"><button class="btn ghost small" id="f-3d">${T("Vedi in 3D")}</button><button class="btn ghost small" id="f-layers">🧩 ${T("Strati e supporti")}</button><button class="btn ghost small" id="f-dl">${T("Scarica")}</button><button class="btn ghost small" id="f-3mf">${T("Scarica 3MF")}</button></div>
    <div id="f-lv" hidden></div>
    <div class="row"><select id="f-sl" aria-label="${T("Slicer")}" translate="no" style="width:auto">${SLICERS.map((s) => `<option value="${s.id}"${s.id === pref ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>
      <button class="btn small" id="f-open">${T("Apri nello slicer")}</button></div>
    ${d.role !== "customer" ? `<p class="small muted">${T("Scaricalo e aprilo nel tuo slicer per controllare il pezzo prima di fare l'offerta.")}</p>` : ""}</div>`;
}
function wireFile(ctx) {
  const { d } = ctx;
  if (!$("f-open")) return;
  let cache = null;
  const getStl = async () => {
    if (cache) return cache;
    const { data, error } = await sb.storage.from("request-files").download(d.file_path);
    if (error) throw error;
    rpc("file_opened", { p_path: d.file_path }).catch(() => {});   // migliorie 52: il cliente vede chi apre il file
    return (cache = await data.arrayBuffer());
  };
  ctx.getStl = getStl;
  const busy = (on) => ["f-dl", "f-3mf", "f-open", "f-3d", "f-layers"].forEach((x) => $(x) && ($(x).disabled = on));
  // 104: come verrà stampato, strato per strato, con la stampante e il materiale della richiesta
  $("f-layers").onclick = async () => {
    busy(true);
    try {
      const box = $("f-lv");
      box.hidden = false; $("f-layers").hidden = true;
      const mp = d.maker_printer_id ? await sb.from("maker_printers").select("model:printer_models(*)").eq("id", d.maker_printer_id).maybeSingle().then((r) => r.data).catch(() => null) : null;
      const v = await slicePreview(box, readStl(await getStl()), sliceOptions(mp?.model, d.material));
      onLeave(() => v.destroy());
    } catch (e) { toast(errText(e)); $("f-lv").hidden = true; $("f-layers").hidden = false; } finally { busy(false); }
  };
  $("f-3d").onclick = async () => {
    busy(true);
    try { const c = $("stlview"); c.hidden = false; const vw = viewer(c); vw.set(readStl(await getStl())); onLeave(() => vw.destroy()); $("f-3d").hidden = true; }
    catch (e) { toast(errText(e)); } finally { busy(false); }
  };
  $("f-dl").onclick = async () => { busy(true); try { saveBlob(new Blob([await getStl()], { type: "model/stl" }), d.file_name || "modello.stl"); toast(t("File salvato")); } catch (e) { toast(errText(e)); } finally { busy(false); } };
  $("f-3mf").onclick = async () => { busy(true); try { await download3mf(d.file_name, getStl); toast(t("File scaricato")); } catch (e) { toast(errText(e)); } finally { busy(false); } };
  $("f-open").onclick = async () => {
    busy(true);
    try { toast(await openInSlicer({ sb, userId: ctx.me, key: ctx.id, fileName: d.file_name, getStl, slicerId: $("f-sl").value, onStep: (s) => toast(s) })); }
    catch (e) { toast(errText(e)); } finally { busy(false); }
  };
}
/** Foto private (nello spazio dei file delle richieste): le scarico con l'accesso dell'utente. */
async function loadPrivatePhotos(root) {
  for (const img of root.querySelectorAll("img.private-photo[data-path]")) {
    try { const { data } = await sb.storage.from("request-files").createSignedUrl(img.dataset.path, 300); if (data?.signedUrl) img.src = data.signedUrl; } catch (_) {}
  }
}

function wireCards(ctx, { review, more, slots }) {
  const { id, d } = ctx;
  const c = d.role === "customer", ship = d.delivery === "shipping";
  const done = (msg) => { if (msg) toast(msg); notify(id); ctx.reload(); };
  const reason = (title, text, ok, hint = t("Motivo (facoltativo)")) => formBox({ title, text, fields: [{ id: "r", label: "", type: "textarea", max: 300, placeholder: hint }], ok, danger: true });
  wire($("cards"), {
    offer: () => offerDialog(ctx),
    decline: async () => { const r = await reason(t("Rifiutare la richiesta?"), t("Il cliente vedrà che non puoi stamparla. Se vuoi, spiega il motivo."), t("Rifiuta")); if (r) { try { await rpc("request_decline", { p_id: id, p_reason: r.r }); done(t("Richiesta rifiutata")); } catch (e) { toast(errText(e)); } } },
    cancel: async () => { const r = await reason(t("Annullare la richiesta?"), c ? t("Il maker vedrà che hai annullato.") : t("Il cliente vedrà che hai annullato: spiegagli il motivo."), t("Annulla richiesta")); if (r) { try { await rpc("request_cancel", { p_id: id, p_reason: r.r }); done(t("Richiesta annullata")); } catch (e) { toast(errText(e)); } } },
    rejectOffer: async () => { const r = await reason(t("Rifiutare l'offerta?"), t("La richiesta verrà chiusa. Se preferisci trattare, scrivi prima al maker in chat."), t("Rifiuta offerta")); if (r) { try { await rpc("request_cancel", { p_id: id, p_reason: [t("Offerta non accettata"), r.r].filter(Boolean).join(": ") }); done(t("Offerta rifiutata")); } catch (e) { toast(errText(e)); } } },
    accept: async () => {
      if (!await confirmBox({ title: t("Accetti l'offerta di {0} €?", num(d.offer_price || 0)), text: (ship ? t("Il maker vedrà il tuo indirizzo di spedizione e potrà iniziare a stampare. ") : t("Il maker potrà iniziare a stampare. ")) + t("Poi puoi pagare con carta nell'app (PrintPrompt tiene i soldi fino alla consegna) o accordarti con lui."), ok: t("Accetta") })) return;
      try { await rpc("request_accept", { p_id: id }); done(t("Offerta accettata")); } catch (e) { toast(errText(e)); }
    },
    start: async (_, b) => { if ((await act(b, () => rpc("request_advance", { p_id: id, p_status: "printing", p_note: "" }))) !== undefined) done(t("Stampa iniziata")); },
    ready: async () => {
      const r = await formBox({ title: ship ? t("Segnare come spedita?") : t("Segnare come pronta?"), text: ship ? t("Se vuoi aggiungi il corriere e il codice di tracking.") : t("Il cliente vedrà che può passare a ritirarla. Se vuoi aggiungi orari o indicazioni."),
        fields: [{ id: "r", label: "", type: "textarea", max: 300, placeholder: ship ? t("Es. BRT 0123456789") : t("Es. dopo le 18 in via Roma") }], ok: ship ? t("Spedita") : t("Pronta") });
      if (r) { try { await rpc("request_advance", { p_id: id, p_status: "ready", p_note: r.r }); done(t("Stato aggiornato")); } catch (e) { toast(errText(e)); } }
    },
    complete: async () => {
      if (!await confirmBox({ title: c ? t("Hai ricevuto il pezzo?") : t("Segnare come consegnata?"), text: t("La richiesta verrà chiusa come completata."), ok: t("Sì, consegnata") })) return;
      try { await rpc("request_advance", { p_id: id, p_status: "completed", p_note: "" }); done(t("Richiesta completata")); } catch (e) { toast(errText(e)); }
    },
    followup: async (ans, b) => {
      await act(b, () => rpc("followup_answer", { p_request: id, p_answer: ans, p_note: "" }), ans === "problem" ? t("Abbiamo avvisato il maker: scrivigli in chat cosa non va.") : t("Grazie!"));
      ctx.reload();
    },
    reprintYes: async (_, b) => { const nid = await act(b, () => rpc("reprint_answer", { p_request: id, p_accept: true })); if (nid) location.hash = "#/chat/" + nid; },
    reprintNo: async (_, b) => { await act(b, () => rpc("reprint_answer", { p_request: id, p_accept: false })); ctx.reload(); },
    reprintOffer: async () => {
      const r = await formBox({ title: t("Proponi una ristampa"), text: t("Se il cliente accetta, si apre una nuova richiesta con lo stesso file e il prezzo già scontato."), fields: [
        { id: "pct", label: t("Sconto"), type: "select", value: "100", options: [["100", t("Gratis")], ["50", "−50%"], ["30", "−30%"], ["20", "−20%"]] },
        { id: "note", label: t("Cosa cambi (facoltativo)"), max: 300, placeholder: t("Es. lo rifaccio in PETG, più resistente") }], ok: t("Invia") });
      if (r) { try { await rpc("reprint_offer", { p_request: id, p_pct: +r.pct, p_note: r.note }); done(t("Proposta inviata")); } catch (e) { toast(errText(e)); } }
    },
    custNote: async (_, b) => act(b, () => rpc("customer_note_save", { p_request: id, p_note: $("cnote").value.trim(), p_blocked: null }), t("Nota salvata")),
    noShow: async () => {
      if (!await confirmBox({ title: t("Ritiro mancato?"), text: t("Il cliente riceve un messaggio in chat per fissare un altro orario. Gli altri maker a cui scrive vedono solo quanti ritiri ha mancato, senza dettagli."), ok: t("Conferma") })) return;
      try { await rpc("request_no_show", { p_request: id }); done(t("Ritiro mancato segnato")); } catch (e) { toast(errText(e)); }
    },
    blacklist: async (_, b) => {
      const on = b.textContent.includes(t("Metti in lista nera"));
      if (!await confirmBox({ title: on ? t("Mettere in lista nera?") : t("Togliere dalla lista nera?"), text: on ? t("{0} non potrà più mandarti nuove richieste. Quelle già aperte restano. Puoi toglierlo quando vuoi da Impostazioni.", d.customer_name) : t("{0} potrà di nuovo mandarti richieste.", d.customer_name), ok: t("Conferma"), danger: on })) return;
      try { await rpc("customer_note_save", { p_request: id, p_note: $("cnote")?.value.trim() ?? null, p_blocked: on }); done(on ? t("Messo in lista nera") : t("Tolto dalla lista nera")); } catch (e) { toast(errText(e)); }
    },
    timer: async (m, b) => { await act(b, () => rpc("timer_set", { p_request: id, p_minutes: +m }), +m ? t("Timer avviato: ti avviso a fine stampa") : ""); ctx.reload(); },
    timerOther: async () => {
      const r = await formBox({ title: t("Timer di stampa"), fields: [{ id: "h", label: t("Ore"), type: "number", value: 2, min: 0 }, { id: "m", label: t("Minuti"), type: "number", value: 0, min: 0 }], ok: t("Avvia") });
      if (r) { try { await rpc("timer_set", { p_request: id, p_minutes: Math.round((r.h || 0) * 60 + (r.m || 0)) }); toast(t("Timer avviato: ti avviso a fine stampa")); ctx.reload(); } catch (e) { toast(errText(e)); } }
    },
    subWithdraw: async (sid, b) => { if ((await act(b, () => rpc("subcontract_finish", { p_id: sid, p_action: "cancel" }))) !== undefined) ctx.reload(); },
    subOffer: async () => {
      const list = await rpcOr("subcontract_candidates", { p_request: id }, []);
      if (!list.length) return toast(t("Non ci sono altri maker disponibili."));
      const r = await formBox({ title: t("Subappalta a un collega"), text: t("Il collega riceve il file e le misure, ma non il nome né l'indirizzo del cliente. Il cliente vede un avviso in chat e resti tu il suo referente."),
        fields: [{ id: "to", type: "select", value: list[0].id, options: list.map((m) => [m.id, [m.display_name, m.city, m.rating_count ? "★ " + num(m.rating_avg, 1) : ""].filter(Boolean).join(" · ")]) },
          { id: "p", label: t("Compenso per il collega (€, tutto il lavoro)"), required: true, max: 7 }, { id: "n", label: t("Messaggio (materiale, colore, scadenza…)"), type: "textarea", max: 500 }],
        ok: t("Proponi"), validate: (x) => (parseDecimal(x.p) > 0 ? null : t("Scrivi un prezzo valido, es. 12,50.")) });
      if (!r) return;
      try { await rpc("subcontract_offer", { p_request: id, p_to: r.to, p_price: parseDecimal(r.p), p_note: (r.n || "").trim() }); done(t("Proposta inviata")); } catch (e) { toast(errText(e)); }
    },
    ics: () => {
      const slot = slots.find((x) => x.chosen);
      const title = (ship ? t("Spedizione stampa: {0}", d.file_name) : t("Ritiro stampa: {0}", d.file_name));
      const stamp = (x) => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
      const ev = slot ? `DTSTART:${stamp(slot.slot_at)}\r\nDTEND:${stamp(new Date(new Date(slot.slot_at).getTime() + 30 * 60000))}`
        : `DTSTART;VALUE=DATE:${d.offer_ready_date.replace(/-/g, "")}\r\nDTEND;VALUE=DATE:${new Date(new Date(d.offer_ready_date + "T12:00").getTime() + 864e5).toISOString().slice(0, 10).replace(/-/g, "")}`;
      const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//PrintPrompt//IT\r\nBEGIN:VEVENT\r\nUID:${id}@printprompt\r\nDTSTAMP:${stamp(new Date())}\r\n${ev}\r\nSUMMARY:${title.replace(/[,;\n]/g, " ")}\r\nDESCRIPTION:${location.href}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
      saveBlob(new Blob([ics], { type: "text/calendar" }), "printprompt.ics");
    },
    dispute: async () => {
      const kinds = [["defect", t("Pezzo difettoso")], ["not_delivered", t("Non consegnato")], ["different", t("Diverso da quanto concordato")], ["late", t("In ritardo")], ["no_show", t("Non si è presentato al ritiro")], ["other", t("Altro")]];
      const r = await formBox({ title: t("Apri una contestazione"), text: t("Prima prova a chiarire in chat. Se non vi mettete d'accordo, l'amministratore legge la conversazione e decide: rimborso, ristampa o accordo."),
        fields: [{ id: "k", label: t("Cosa è successo?"), type: "select", value: "defect", options: kinds }, { id: "x", label: "", type: "textarea", max: 1500, required: true }], ok: t("Apri una contestazione"),
        validate: (x) => (x.x.length < 10 ? t("Spiega cosa è successo (almeno 10 caratteri).") : null) });
      if (r) { try { await rpc("dispute_open", { p_request: id, p_kind: r.k, p_text: r.x }); done(t("Contestazione aperta")); } catch (e) { toast(errText(e)); } }
    },
    pcode: async (_, b) => {
      const ok = await act(b, () => rpc("pickup_code_check", { p_request: id, p_code: $("pcode").value.trim() }));
      if (ok === true) { try { await rpc("request_advance", { p_id: id, p_status: "completed", p_note: "" }); } catch (_) {} done(t("Codice giusto: consegna completata")); }
      else if (ok === false) toast(t("Codice sbagliato, riprova."));
    },
    slot: async (sid, b) => { if ((await act(b, () => rpc("pickup_slot_choose", { p_slot: sid }), t("Ritiro fissato"))) !== undefined) done(); },
    slots: async () => {
      const r = await formBox({ title: t("Proponi orari"), text: t("Proponi fino a 3 orari: il cliente ne sceglie uno con un tocco."), fields: [1, 2, 3].map((n) => ({ id: "s" + n, label: "", type: "datetime-local" })), ok: t("Invia") });
      if (!r) return;
      const list = [r.s1, r.s2, r.s3].filter(Boolean).map((x) => new Date(x).toISOString());
      if (!list.length) return;
      try { await rpc("pickup_slots_propose", { p_request: id, p_slots: list }); done(t("Orari inviati al cliente")); } catch (e) { toast(errText(e)); }
    },
    otherMakers: async () => {
      const list = await rpcOr("request_other_makers", { p_request: id }, []);
      const dl = dialog(`<h2>${T("Altri maker vicini")}</h2>${list.length ? `<div class="list">${list.map((m) => `<label class="maker"><input type="checkbox" value="${esc(m.maker_id)}"><span class="grow"><strong translate="no">${esc(m.display_name)}</strong><br><span class="small muted">${esc([m.city, km(m.distance_km), m.rating_avg ? "★ " + num(m.rating_avg, 1) : ""].filter(Boolean).join(" · "))}</span></span></label>`).join("")}</div>` : `<p>${T("Nessun altro maker con questo materiale nelle vicinanze.")}</p>`}
        <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button>${list.length ? `<button class="btn" data-ok>${T("Invia")}</button>` : ""}</div>`);
      dl.querySelector("[data-no]").onclick = () => dl.close();
      dl.querySelector("[data-ok]")?.addEventListener("click", async () => {
        const ids = [...dl.querySelectorAll("input:checked")].map((i) => i.value).slice(0, 3);
        dl.close();
        for (const mid of ids) { try { await rpc("request_duplicate", { p_request: id, p_maker: mid }); } catch (e) { toast(errText(e)); } }
        if (ids.length) done(t("Fatto"));
      });
    },
    receipt: () => receipt(d),
    quote: () => receipt(d, "quote"),
    makerRefund: async () => {
      const r = await formBox({ title: t("Rimborsa una parte al cliente"), text: t("Per esempio per un ritardo o un piccolo difetto, senza aprire una contestazione. Si può fare solo finché i soldi non ti sono stati girati; il rimborso torna sulla carta del cliente."),
        fields: [{ id: "a", label: t("Importo (€)"), required: true, max: 8, placeholder: "5" }, { id: "w", label: t("Motivo"), max: 120, placeholder: t("Es. consegna in ritardo") }], ok: t("Rimborsa") });
      if (!r) return;
      const amount = parseDecimal(r.a);
      if (!(amount > 0)) return toast(t("Importo non valido."));
      try { await edge("payments", { action: "maker_refund", request_id: id, amount, reason: r.w || "" }); done(t("Rimborso fatto")); } catch (e) { toast(errText(e)); }
    },
    photoOk: async (_, b) => { if ((await act(b, () => rpc("request_photo_answer", { p_id: id, p_ok: true, p_note: "" }))) !== undefined) done(t("Foto approvata")); },
    photoFix: async () => { const r = await formBox({ title: t("Cosa va corretto?"), fields: [{ id: "x", label: t("Spiega al maker cosa non va"), type: "textarea", required: true, max: 500 }], ok: t("Invia") }); if (r) { try { await rpc("request_photo_answer", { p_id: id, p_ok: false, p_note: r.x }); done(t("Richiesta di correzione inviata")); } catch (e) { toast(errText(e)); } } },
    finalPhoto: async (_, b) => {
      const f = await pickFile("image/*");
      if (!f) return;
      if (await act(b, async () => { const path = await uploadChatFile(ctx.me, f, "pezzo-finito.jpg"); await rpc("request_final_photo", { p_id: id, p_path: path }); return true; }, t("Foto inviata al cliente"))) done();
    },
    tracking: async () => {
      const ex = ctx.extras || {};
      const r = await formBox({ title: t("Spedizione"), fields: [{ id: "c", label: t("Corriere"), value: ex.carrier || "", required: true, max: 40, placeholder: "BRT, Poste, GLS, DHL…" }, { id: "k", label: t("Codice"), value: ex.tracking_code || "", required: true, max: 60 }], ok: t("Salva") });
      if (r) { try { await rpc("request_set_tracking", { p_id: id, p_carrier: r.c, p_code: r.k }); done(t("Tracking salvato")); } catch (e) { toast(errText(e)); } }
    },
    // 30 · Etichetta corriere: copia indirizzo e pacco, poi apre il comparatore dei corrieri
    shipLabel: async () => {
      const a = d.address || {};
      const grams = Math.round((Number(d.est_volume_cm3) || 50) * 1.25 * (Number(d.quantity) || 1) + 150);
      const txt = [a.full_name, a.street, `${a.zip || ""} ${a.city || ""} ${a.province || ""}`.trim(), a.phone ? "Tel. " + a.phone : "", "", t("Peso stimato del pacco: {0} kg", (grams / 1000).toFixed(2)), t("Riferimento: richiesta {0}", String(id).slice(0, 8))].filter((x, i) => x || i > 3).join("\n");
      if (!await confirmBox({ title: t("Prepara l'etichetta"), text: txt + "\n\n" + t("Copiamo questi dati e apriamo Packlink, dove confronti i corrieri, paghi e stampi l'etichetta. Poi torna qui e incolla il codice di tracking."), ok: t("Copia e apri") })) return;
      await navigator.clipboard?.writeText(txt).catch(() => {});
      window.open("https://www.packlink.it/", "_blank", "noopener");
    },
    reorder: async () => {
      if (!await confirmBox({ title: t("Ristampare da {0}?", d.maker_name), text: t("Mandiamo a {0} una nuova richiesta con lo stesso file e le stesse scelte. Ti farà una nuova offerta.", d.maker_name), ok: t("Invia") })) return;
      try { const nid = await rpc("request_reorder", { p_id: id }); toast(t("Richiesta inviata")); notify(nid); location.hash = "#/chat/" + nid; } catch (e) { toast(errText(e)); }
    },
    defect: async () => {
      const r = await formBox({ title: t("Segnala un difetto"), fields: [{ id: "x", label: t("Cosa non va? (crepe, misure, colore…)"), type: "textarea", required: true, max: 1000 }, { id: "p", label: t("Aggiungi una foto (consigliato)"), type: "checkbox", value: true }], ok: t("Invia") });
      if (!r) return;
      try {
        if (r.p) { const f = await pickFile("image/*"); if (f) { const path = await uploadChatFile(ctx.me, f, "difetto.jpg"); await rpc("request_message_file", { p_id: id, p_path: path, p_name: "difetto.jpg", p_size: f.size, p_mime: "image/jpeg", p_caption: t("Foto del difetto") }); } }
        await rpc("defect_report", { p_request: id, p_text: r.x });
        done(t("Segnalazione inviata: ti rispondiamo il prima possibile."));
      } catch (e) { toast(errText(e)); }
    },
    review: async (_, b) => {
      const n = $("sp").querySelectorAll("button.on").length;
      if (!n) return toast(t("Scegli da 1 a 5 stelle."));
      if ((await act(b, () => rpc("review_submit", { p_request: id, p_rating: n, p_comment: $("rc").value.trim() }), review ? t("Recensione aggiornata") : t("Grazie per la recensione!"))) !== undefined) done();
    },
    reply: async () => {
      const r = await formBox({ title: t("Rispondi alla recensione"), text: t("La risposta è pubblica e compare sotto la recensione nel tuo profilo."), fields: [{ id: "x", label: t("La tua risposta"), type: "textarea", max: 600, required: true }], ok: t("Pubblica") });
      if (r) { try { await rpc("review_reply", { p_request: id, p_reply: r.x }); done(t("Risposta pubblicata")); } catch (e) { toast(errText(e)); } }
    },
    reviewPhoto: async (_, b) => { const f = await pickFile("image/*"); if (!f) return; await act(b, async () => { const path = await uploadPhoto(f, "", { maxSide: 1600 }); await rpc("review_set_photo", { p_request: id, p_path: path }); }, t("Foto aggiunta alla recensione")); },
    reviewVideo: async (_, b) => {
      const f = await pickFile("video/*");
      if (!f) return;
      if (f.size > 25 * 1048576) return toast(t("Il video supera 25 MB: accorcialo e riprova."));
      const dur = await new Promise((res) => { const vd = document.createElement("video"); vd.preload = "metadata"; vd.onloadedmetadata = () => res(vd.duration); vd.onerror = () => res(0); vd.src = URL.createObjectURL(f); });
      if (dur > 31) return toast(t("Il video dura più di 30 secondi: accorcialo e riprova."));
      await act(b, async () => {
        const path = `${ctx.me}/${crypto.randomUUID()}.${(f.name.split(".").pop() || "mp4").toLowerCase().slice(0, 5)}`;
        // sicurezza (6): via posizione GPS e modello del telefono dal video
        const { stripVideoMetadata } = await import("../mp4clean.js");
        const clean = stripVideoMetadata(await f.arrayBuffer()).data;
        const up = await sb.storage.from("review-videos").upload(path, new Blob([clean], { type: f.type || "video/mp4" }), { contentType: f.type || "video/mp4" });
        if (up.error) throw up.error;
        await rpc("review_set_video", { p_request: id, p_path: path });
      }, t("Video aggiunto alla recensione"));
    },
    defectCheck: () => defectCheck(ctx.extras.final_photo_path, $("defect")),
    criteria: async (_, b) => act(b, () => rpc("review_criteria_save", { p_request: id, p_quality: +$("cr-q").value, p_punctuality: +$("cr-p").value, p_communication: +$("cr-c").value }), t("Grazie!")),
  });
  const sp = $("sp");
  if (sp) sp.querySelectorAll("button").forEach((btn) => (btn.onclick = () => sp.querySelectorAll("button").forEach((x) => x.classList.toggle("on", +x.dataset.n <= +btn.dataset.n))));
  const pn = $("pnote");
  if (pn) {
    let tmo;
    pn.oninput = () => {
      clearTimeout(tmo);
      $("pnote-s").textContent = t("Salvo…");
      tmo = setTimeout(async () => {
        try { await q(sb.from("request_notes").upsert({ user_id: ctx.me, request_id: id, body: pn.value.slice(0, 2000) }, { onConflict: "user_id,request_id" })); $("pnote-s").textContent = t("Salvate"); }
        catch (e) { $("pnote-s").textContent = errText(e); }
      }, 900);
    };
  }
}

async function uploadChatFile(me, file, name) {
  const ext = String(name || file.name).split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  const path = `${me}/chat/${crypto.randomUUID()}${ext ? "." + ext : ""}`;
  let body = file;
  if (/^image\//.test(file.type)) {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (bmp) {
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      body = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    }
  }
  const { error } = await sb.storage.from("request-files").upload(path, body, { contentType: body.type || "application/octet-stream" });
  if (error) throw error;
  return path;
}

async function receipt(d, kind = "receipt") {
  const w = window.open("", "_blank");
  if (!w) return toast(t("Consenti le finestre a comparsa per scaricare la ricevuta."));
  const quote = kind === "quote";
  const pay = quote ? null : await rpcOr("request_pay_state", { p_id: d.id }, null);
  const title = quote ? t("Preventivo") : t("Ricevuta");
  const rows = [[quote ? t("Preventivo n.") : t("Richiesta"), d.id.slice(0, 8).toUpperCase()], [t("Data"), fmtDay(quote ? new Date().toISOString() : d.created_at)], [t("Maker"), d.maker_name], [t("Cliente"), d.customer_name], [t("File"), d.file_name],
    [t("Materiale"), t(d.material) + (d.color ? " · " + d.color : "")], [t("Quantità"), d.quantity], [t("Consegna"), d.delivery === "shipping" ? t("Spedizione") : t("Ritiro di persona")]];
  if (quote) { if (d.offer_ready_date) rows.push([t("Pronta entro"), fmtDay(d.offer_ready_date)]); rows.push([t("Valido fino al"), fmtDay(new Date(Date.now() + 14 * 864e5).toISOString())]); }
  else rows.push([t("Stato"), statusLabel(d.status, d.delivery, d.role === "customer")]);
  if (pay && +pay.paid > 0) rows.push([t("Pagato con carta su PrintPrompt"), euro(+pay.paid)]);
  rows.push([t("Totale"), d.offer_price != null ? euro(d.offer_price) : "–"]);
  const foot = quote ? t("Prezzo proposto dal maker, spedizione compresa se richiesta. Si conferma accettando l'offerta su PrintPrompt.")
    : pay && +pay.paid > 0 ? t("Pagamento con carta incassato da PrintPrompt per conto del maker. Per la fattura fiscale chiedi al maker i suoi dati.")
    : t("Il pagamento è stato accordato direttamente tra cliente e maker. Documento senza valore fiscale.");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} PrintPrompt</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px}td{padding:8px 0;border-bottom:1px solid #ddd}td:last-child{text-align:right}table{width:100%;border-collapse:collapse}</style></head>
    <body><h1>PrintPrompt</h1><h2>${esc(title)}</h2><table>${rows.map(([x, y]) => `<tr><td>${esc(x)}</td><td>${esc(y)}</td></tr>`).join("")}</table>
    ${quote && d.offer_note ? `<p>${esc(d.offer_note)}</p>` : ""}<p style="color:#666;font-size:13px">${esc(foot)}</p></body></html>`);
  w.document.close();
  w.focus(); w.print();
}

// Offerta del maker, con il file dello slicer (102)
async function offerDialog(ctx) {
  const { d, id } = ctx;
  const printers = await q(sb.from("maker_printers").select("id,hourly_rate,gram_rate,nickname").eq("maker_id", ctx.me)).catch(() => []);
  const pr = printers.find((p) => p.id === d.maker_printer_id) || printers[0];
  const startDays = d.offer_ready_date ? Math.max(1, Math.min(90, Math.round((new Date(d.offer_ready_date + "T12:00") - new Date()) / 864e5))) : 3;
  const dl = dialog(`<h2>${d.offer_price == null ? T("Fai un'offerta") : T("Modifica offerta")}</h2>
    <div class="card"><strong>${T("Hai già preparato il pezzo nello slicer?")}</strong><p class="small muted">${T("Carica il G-code o il 3MF preparato: leggo tempo e filamento e calcolo il prezzo con le tue tariffe.")}</p>
      <button class="btn ghost small" id="of-file">📂 ${T("Carica il file dello slicer")}</button><div id="of-res"></div></div>
    <label for="of-p">${T("Prezzo totale per il cliente (€)")}</label><input id="of-p" inputmode="decimal" value="${esc(d.offer_price ?? d.est_total ?? "") === "" ? "" : num(d.offer_price ?? d.est_total)}">
    <p class="small muted">${d.delivery === "shipping" ? T("Spedizione inclusa") : T("Da pagare al ritiro")}</p>
    <label for="of-d">${T("Pronta tra (giorni)")}</label><input id="of-d" type="number" min="1" max="90" value="${startDays}">
    <label for="of-n">${T("Nota per il cliente (facoltativa)")}</label><textarea id="of-n" maxlength="500">${esc(d.offer_note || "")}</textarea>
    <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Invia offerta")}</button></div>`);
  dl.querySelector("[data-no]").onclick = () => dl.close();
  rpcOr("offer_price_hint", { p_request: d.id }, null).then((h) => {
    if (!h?.price) return;
    const p = document.createElement("p");
    p.className = "small";
    p.innerHTML = `💡 ${T("Prezzo suggerito dalle tue offerte passate: {0} (su {1} lavori)", euro(h.price), h.based_on)} <button class="btn ghost small" type="button">${T("Usa")}</button>`;
    p.querySelector("button").onclick = () => { dl.querySelector("#of-p").value = num(h.price); };
    dl.querySelector("#of-p").after(p);
  });
  dl.querySelector("#of-file").onclick = async () => {
    const f = await pickFile(".gcode,.gco,.bgcode,.3mf");
    if (!f) return;
    try {
      const info = await readSlicedFile(f);
      if (!pr) { dl.querySelector("#of-res").innerHTML = `<p class="small">${T("Imposta le tariffe della stampante (€/ora e €/grammo) per avere il prezzo.")}</p>`; return; }
      let pieces = 1;
      const draw = () => {
        const qd = quoteFromSliced(info, { hourlyRate: +pr.hourly_rate, gramRate: +pr.gram_rate, quantity: d.quantity, piecesInFile: pieces, shipping: d.delivery === "shipping" });
        dl.querySelector("#of-res").innerHTML = `<p class="small muted">${esc([info.slicer, f.name].filter(Boolean).join(" · "))}</p>
          <p>${T("Nel file: {0} · {1} g", info.seconds ? fmtMinutes(info.seconds / 60) : "–", info.grams != null ? num(info.grams, 1) : "–")}</p>
          ${d.quantity > 1 ? `<label>${T("Pezzi nel file: {0} di {1}", pieces, d.quantity)}<input type="range" id="of-pc" min="1" max="${d.quantity}" value="${pieces}"></label>` : ""}
          <p><strong>${T("Prezzo con le tue tariffe: {0} € · pronta in {1} {2}", num(qd.total), qd.readyDays, qd.readyDays === 1 ? t("giorno") : t("giorni"))}</strong></p>
          <p class="small muted">${T("{0} di stampa · {1} g di filamento in tutto", fmtMinutes(qd.minutes), num(qd.grams, 0))}</p>
          <button class="btn ghost small" id="of-use">${T("Usa questi valori")}</button>
          ${/\.(gcode|gco|3mf)$/i.test(f.name) ? `<button class="btn ghost small" id="of-lv">🧩 ${T("Guarda gli strati del file")}</button><div id="of-lvbox" hidden></div>` : ""}`;
        dl.querySelector("#of-lv")?.addEventListener("click", async (e) => {
          const lvb = e.currentTarget;
          lvb.disabled = true;
          try {
            const { gcodeLayers } = await import("../slicing.js"), { layerViewer } = await import("../layers.js");
            let text;
            if (/\.3mf$/i.test(f.name)) { const files = await unzip(await f.arrayBuffer(), (n) => /plate_\d+\.gcode$/i.test(n)); const k = Object.keys(files)[0]; if (!k) throw new Error("PP: " + t("Nel 3MF non c'è il G-code: esporta il file preparato (dopo lo Slice).")); text = new TextDecoder().decode(files[k]); }
            else text = await f.text();
            const g = gcodeLayers(text);
            if (!g.layers.length) throw new Error("PP: " + t("Non trovo strati in questo file."));
            const box = dl.querySelector("#of-lvbox"); box.hidden = false; lvb.hidden = true;
            layerViewer(box, g, LV_LABELS());
          } catch (er) { toast(errText(er)); lvb.disabled = false; }
        });
        dl.querySelector("#of-pc")?.addEventListener("input", (e) => { pieces = +e.target.value; draw(); });
        dl.querySelector("#of-use").onclick = () => {
          dl.querySelector("#of-p").value = num(qd.total); dl.querySelector("#of-d").value = Math.min(90, qd.readyDays);
          if (!dl.querySelector("#of-n").value.trim()) dl.querySelector("#of-n").value = t("Tempo di stampa {0}, {1} g di filamento (dal file dello slicer).", fmtMinutes(qd.minutes), num(qd.grams, 0));
        };
      };
      draw();
      // copia nel tuo spazio privato: servirà per mandarlo alla stampante dall'app
      const ext = f.name.split(".").pop().toLowerCase().slice(0, 8);
      if (f.size <= 50 * 1048576) sb.storage.from("slicer-files").upload(`${ctx.me}/gcode/${id}.${ext}`, f, { upsert: true }).catch(() => {});
    } catch (e) { toast(errText(e)); }
  };
  dl.querySelector("[data-ok]").onclick = async () => {
    const price = parseDecimal(dl.querySelector("#of-p").value), days = Math.max(1, Math.min(90, +dl.querySelector("#of-d").value || 3));
    if (price == null || price <= 0 || price > 10000) return toast(t("Scrivi un prezzo valido, es. 12,50."));
    const ready = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
    try { await rpc("request_offer", { p_id: id, p_price: price, p_ready: ready, p_note: dl.querySelector("#of-n").value.trim() }); dl.close(); toast(d.status === "offered" ? t("Offerta aggiornata") : t("Offerta inviata")); notify(id); ctx.reload(); }
    catch (e) { toast(errText(e)); }
  };
}

// ---------------------------------------------------------------- chat
const QUICK_CUSTOMER = ["A che punto è?", "Quando posso ritirarla?", "Puoi mandarmi una foto?", "Grazie!"];
const QUICK_MAKER = ["Ho iniziato a stampare", "È pronta!", "Puoi confermare le misure?", "Grazie!"];
async function drawChat(ctx) {
  const { id, d, me } = ctx;
  const c = d.role === "customer";
  const replies = c ? [] : await q(sb.from("saved_replies").select("body").eq("user_id", me).order("created_at")).catch(() => []);
  $("chatbox").innerHTML = `<div class="chat">
    <div class="msgs" id="msgs"></div>
    <div class="row quick"><button class="chip" id="ai-sugg">✨ ${T("Suggerisci")}</button>${(c ? QUICK_CUSTOMER : QUICK_MAKER).map((x) => `<button class="chip" data-quick="${esc(t(x))}">${T(x)}</button>`).join("")}${replies.map((r) => `<button class="chip" data-quick="${esc(r.body)}" translate="no">${esc(r.body.slice(0, 40))}</button>`).join("")}</div>
    <div id="replying" class="small muted" hidden></div>
    <form class="composer" id="cf"><button type="button" class="btn ghost small" id="attach" aria-label="${T("Allega")}">📎</button>
      ${c && ["sent", "offered", "inquiry"].includes(d.status) ? `<button type="button" class="btn ghost small" id="counter" aria-label="${T("Proponi un prezzo")}">€</button>` : ""}
      <input id="t" type="text" placeholder="${T("Messaggio")}" maxlength="1000" autocomplete="off"><button class="btn">${T("Invia")}</button></form></div>`;
  const box = $("msgs");
  let lastKey = "", replyTo = null, msgs = [];
  async function load(force) {
    const [{ data: m }, offers, reacts] = await Promise.all([
      sb.from("request_messages").select("*").eq("request_id", id).order("created_at"),
      rpcOr("chat_offers", { p_request: id }, []), rpcOr("chat_reactions", { p_request: id }, []),
    ]);
    msgs = m || [];
    ctx.msgs = msgs;
    const key = msgs.length + "|" + offers.map((o) => o.status).join() + "|" + reacts.length + "|" + msgs.map((x) => x.edited_at || "").join("");
    if (!force && key === lastKey) return;
    lastKey = key;
    const byId = Object.fromEntries(offers.map((o) => [o.id, o]));
    const msgById = Object.fromEntries(msgs.map((x) => [x.id, x]));
    const reactBy = {};
    for (const r of reacts) (reactBy[r.message_id] ||= []).push(r);
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = msgs.map((x) => {
      if (x.kind === "event") return `<div class="event">${esc(tServer(x.body))}</div>`;
      if (x.kind === "offer") {
        const o = byId[x.offer_id];
        if (!o) return `<div class="event">${esc(tServer(x.body))}</div>`;
        const mine = o.sender_id === me;
        const status = { pending: t("In attesa di risposta"), accepted: t("✓ Accettata"), declined: t("Rifiutata"), withdrawn: t("Ritirata"), superseded: t("Superata"), expired: t("Scaduta") }[o.status] || o.status;
        return `<div class="offer"><div class="small muted">${mine ? T("La tua offerta") : T("Offerta ricevuta")}</div><div class="price">${euro(o.price)}</div>
          ${o.ready_date ? `<div class="small">${T("Pronta entro il {0}", fmtDay(o.ready_date))}</div>` : ""}${o.note ? `<div translate="no">“${esc(o.note)}”</div>` : ""}
          ${o.status === "pending" && !mine ? `<div class="row" style="margin-top:8px"><button class="btn small" data-acc="${esc(o.id)}">${T("Accetta")}</button><button class="btn ghost small" data-dec="${esc(o.id)}">${T("Rifiuta")}</button></div>`
            : o.status === "pending" && mine ? `<div class="row"><span class="small muted grow">${esc(status)}</span><button class="btn ghost small" data-wd="${esc(o.id)}">${T("Ritira")}</button></div>` : `<div class="small muted">${esc(status)}</div>`}</div>`;
      }
      const mine = x.sender_id === me;
      const isImg = x.attachment_path && /^image\//.test(x.attachment_mime || "");
      const isAudio = x.attachment_path && /^audio\//.test(x.attachment_mime || "");
      const file = x.attachment_path ? (isImg ? `<img class="private-photo chat-img" data-path="${esc(x.attachment_path)}" alt="">` : isAudio ? `<audio class="private-audio" data-path="${esc(x.attachment_path)}" controls preload="none"></audio>`
        : `<button class="filelink" data-dl="${esc(x.attachment_path)}" data-name="${esc(x.attachment_name || "file")}">📎 <span translate="no">${esc(x.attachment_name || "file")}</span> <span class="small">${kb(x.attachment_size)}</span></button>`) : "";
      const text = x.attachment_path && /^[📎🎤🖼]/u.test(x.body || "") ? "" : x.body || "";
      const quoted = x.reply_to && msgById[x.reply_to] ? `<div class="quoted" translate="no">${esc(String(msgById[x.reply_to].body || "📎").slice(0, 80))}</div>` : "";
      const extLink = !mine && /https?:\/\/|www\./i.test(x.body || "") && !/printpromptapp\.com|printprompt\.github\.io/i.test(x.body || "");
      const scam = !mine && /\b[A-Z]{2}\d{2}(\s?[A-Z0-9]{4}){3,7}|paypal\.me|western\s*union|postepay|fuori\s+(dall'?\s*)?app|pagami\s+(su|con|tramite)/i.test(x.body || "");
      const rs = reactBy[x.id] || [];
      return `<div class="bubble ${mine ? "me" : "other"}" data-mid="${esc(x.id)}">${quoted}${file}<span translate="no">${esc(text)}</span>${extLink ? `<div class="small muted" style="margin-top:4px">${T("🔗 Link esterno: stai per lasciare PrintPrompt. Aprilo solo se ti fidi e non inserire mai password o dati della carta.")}</div>` : ""}${scam ? `<div class="small" style="color:#d32f2f;margin-top:4px">${T("⚠️ Non mandare soldi con bonifici, ricariche o link esterni.")}</div>` : ""}${bubbleExtras(x, mine)}
        <span class="time">${fmtTime(x.created_at)}${x.edited_at && !x.unsent ? " · " + T("modificato") : ""}${rs.length ? " · " + rs.map((r) => r.emoji).join("") : ""}</span>
        ${mine && x.kind === "text" && !x.unsent && Date.now() - Date.parse(x.created_at) < 15 * 60000 ? `<span class="bact"><button data-edit="${esc(x.id)}" aria-label="${T("Modifica")}">✎</button><button data-unsend="${esc(x.id)}" aria-label="${T("Ritira")}">🗑</button></span>` : ""}
        <span class="bact"><button data-react="${esc(x.id)}" aria-label="👍">👍</button><button data-react2="${esc(x.id)}" aria-label="❤">❤</button><button data-rep="${esc(x.id)}" aria-label="${T("Rispondi")}">↩</button></span></div>`;
    }).join("") || `<p class="center muted small">${T("Scrivi qui per accordarvi su dettagli, colori, ritiro e pagamento. Puoi mandare anche foto e file.")}</p>`;
    box.querySelectorAll("[data-acc],[data-dec]").forEach((b) => (b.onclick = async () => {
      try { await rpc("chat_offer_answer", { p_offer: b.dataset.acc || b.dataset.dec, p_accept: !!b.dataset.acc }); toast(b.dataset.acc ? t("Offerta accettata") : t("Offerta rifiutata")); notify(id); ctx.reload(); } catch (e) { toast(errText(e)); }
    }));
    box.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = async () => { const m2 = msgById[b.dataset.edit]; const r = await formBox({ title: t("Modifica il messaggio"), fields: [{ id: "b", type: "textarea", value: m2?.body || "", max: 1000, required: true }] }); if (r) rpc("message_edit55", { p_id: b.dataset.edit, p_body: r.b }).then(() => load(true)).catch((e) => toast(errText(e))); }));
    box.querySelectorAll("[data-unsend]").forEach((b) => (b.onclick = async () => { if (await confirmBox({ title: t("Ritirare il messaggio?"), text: t("Al suo posto resta la scritta \"Messaggio ritirato\"."), danger: true })) rpc("message_unsend55", { p_id: b.dataset.unsend }).then(() => load(true)).catch((e) => toast(errText(e))); }));
    box.querySelectorAll("[data-wd]").forEach((b) => (b.onclick = async () => { try { await rpc("chat_offer_withdraw", { p_offer: b.dataset.wd }); toast(t("Offerta ritirata")); load(true); } catch (e) { toast(errText(e)); } }));
    box.querySelectorAll("[data-react],[data-react2]").forEach((b) => (b.onclick = async () => { try { await rpc("message_react", { p_message: b.dataset.react || b.dataset.react2, p_emoji: b.dataset.react ? "👍" : "❤️" }); load(true); } catch (e) { toast(errText(e)); } }));
    box.querySelectorAll("[data-rep]").forEach((b) => (b.onclick = () => { replyTo = b.dataset.rep; const m2 = msgById[replyTo]; $("replying").hidden = false; $("replying").innerHTML = `↩ <span translate="no">${esc(String(m2?.body || "").slice(0, 60))}</span> <button class="btn ghost small" id="norep">✕</button>`; $("norep").onclick = () => { replyTo = null; $("replying").hidden = true; }; $("t").focus(); }));
    box.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = async () => { try { const { data, error } = await sb.storage.from("request-files").download(b.dataset.dl); if (error) throw error; saveBlob(data, b.dataset.name); rpc("file_opened", { p_path: b.dataset.dl }).catch(() => {}); } catch (e) { toast(errText(e)); } }));
    loadPrivatePhotos(box);
    for (const a of box.querySelectorAll("audio.private-audio[data-path]")) { const { data } = await sb.storage.from("request-files").createSignedUrl(a.dataset.path, 900).catch(() => ({})); if (data?.signedUrl) a.src = data.signedUrl; }
    if (atBottom || force) box.scrollTop = box.scrollHeight;
    rpc("request_seen", { p_id: id }).catch(() => {});
  }
  const send = async (body) => {
    if (!body) return;
    try {
      if (replyTo) await rpc("request_message_reply", { p_id: id, p_body: body, p_reply_to: replyTo });
      else await rpc("request_message", { p_id: id, p_body: body });
      replyTo = null; $("replying").hidden = true;
      notify(id); await load(true);
    } catch (e) { toast(errText(e)); throw e; }
  };
  $("cf").onsubmit = async (ev) => {
    ev.preventDefault();
    const tx = $("t"), body = tx.value.trim();
    if (!body) return;
    tx.value = "";
    try { await send(body); } catch (_) { tx.value = body; }
  };
  $("ai-sugg").onclick = (e) => suggestReplies(ctx, e.currentTarget);
  $("chatbox").querySelectorAll("[data-quick]").forEach((b) => (b.onclick = () => { $("t").value = b.dataset.quick; $("t").focus(); }));
  $("attach").onclick = async () => {
    const f = await pickFile("image/*,.stl,.3mf,.pdf,.obj,.step,.stp,.zip,.txt");
    if (!f) return;
    if (f.size > 50 * 1048576) return toast(t("File troppo grande (massimo 50 MB)."));
    const cap = /^image\//.test(f.type) ? "" : (await formBox({ title: f.name, fields: [{ id: "c", label: t("Messaggio"), max: 300 }], ok: t("Invia") }))?.c ?? null;
    if (cap === null) return;
    try {
      const path = await uploadChatFile(me, f, f.name);
      await rpc("request_message_file", { p_id: id, p_path: path, p_name: f.name, p_size: f.size, p_mime: /^image\//.test(f.type) ? "image/jpeg" : f.type || "application/octet-stream", p_caption: cap || "" });
      notify(id); load(true);
    } catch (e) { toast(errText(e)); }
  };
  $("counter")?.addEventListener("click", async () => {
    const r = await formBox({ title: t("Proponi un prezzo"), fields: [{ id: "p", label: t("Prezzo totale (€)"), required: true }, { id: "dd", label: t("Pronta tra (giorni)"), type: "number", value: 3, min: 1 }, { id: "n", label: t("Nota (facoltativa)"), max: 300 }], ok: t("Invia") });
    if (!r) return;
    const price = parseDecimal(r.p);
    if (!price || price <= 0) return toast(t("Scrivi un prezzo valido, es. 12,50."));
    try { await rpc("chat_offer_make", { p_request: id, p_price: price, p_days: r.dd || null, p_note: r.n || "" }); toast(t("Offerta inviata")); notify(id); load(true); } catch (e) { toast(errText(e)); }
  });
  await load(true);
  const channel = sb.channel("web-chat-" + id)
    .on("postgres_changes", { event: "*", schema: "public", table: "request_messages", filter: `request_id=eq.${id}` }, () => load(true).catch(() => {}))
    .subscribe();
  onLeave(() => sb.removeChannel(channel));
  every(15000, () => load(false).catch(() => {}));
}


// ================================================================ 31 · Punti di ritiro partner e locker
async function pickupPointCard(id, isCustomer, d, s, tries = 0) {
  const el = document.getElementById("ppoint");
  if (!el || el.dataset.req !== id) { if (tries < 20) setTimeout(() => pickupPointCard(id, isCustomer, d, s, tries + 1), 100); return; }
  const cur = await rpcOr("request_pickup_point", { p_id: id }, null);
  const canEdit = isCustomer && ["sent", "offered", "accepted", "printing"].includes(s);
  if (d.delivery === "shipping") {
    const code = cur?.locker_code || "";
    if (!code && !canEdit) { el.remove(); return; }
    el.innerHTML = `<h3>📦 ${T("Locker")}</h3>${code ? `<p>${T("Spedizione al locker {0}", "")}<strong translate="no">${esc(code)}</strong></p>` : `<p class="small muted">${T("Non sei a casa? Fatti spedire in un locker (InPost o simili): scrivi il codice del locker.")}</p>`}
      ${canEdit ? `<div class="row"><input id="lk" maxlength="20" placeholder="${T("Es. MIL123M")}" value="${esc(code)}" style="text-transform:uppercase"><button class="btn small" id="lkSave">${T("Salva")}</button></div>` : ""}`;
    $("lkSave")?.addEventListener("click", async (e) => { if ((await act(e.currentTarget, () => rpc("request_set_locker", { p_id: id, p_code: $("lk").value }), t("Salvato"))) !== undefined) pickupPointCard(id, isCustomer, d, s); });
    return;
  }
  const chosen = cur?.id ? cur : null;
  if (!chosen && !canEdit) { el.remove(); return; }
  const list = canEdit ? await rpcOr("pickup_points_for_request", { p_id: id }, []) : [];
  if (!chosen && !list.length) { el.remove(); return; }
  const icon = (k) => ({ locker: "🔐", fablab: "🛠", shop: "🏪" }[k] || "📍");
  el.innerHTML = `<h3>📍 ${T("Punto di ritiro")}</h3>
    ${chosen ? `<p><strong translate="no">${icon(chosen.kind)} ${esc(chosen.name)}</strong><br><span class="small" translate="no">${esc(chosen.address)}${chosen.hours ? " · " + esc(chosen.hours) : ""}</span></p>
      <p class="small muted">${isCustomer ? T("Il maker lascia qui il pezzo: lo ritiri con il codice di ritiro.") : T("Lascia qui il pezzo per il cliente, poi segna la richiesta come pronta.")}</p>`
      : `<p class="small muted">${T("Non riesci a passare dal maker? Scegli un negozio o un locker partner vicino a lui.")}</p>`}
    ${canEdit ? `<div class="list">${list.map((x) => `<button class="mrow" data-pp="${esc(x.id)}"><span class="mrow-ico">${icon(x.kind)}</span><span class="grow"><strong translate="no">${esc(x.name)}</strong><br>
      <span class="small muted" translate="no">${esc(x.address)}${x.hours ? " · " + esc(x.hours) : ""} · ${esc(km(x.distance_km))}</span></span>${x.chosen ? chip(T("Scelto"), "dark") : ""}</button>`).join("")}</div>
      ${chosen ? `<button class="btn ghost small" data-pp="">${T("Ritiro dal maker")}</button>` : ""}` : ""}`;
  el.querySelectorAll("[data-pp]").forEach((b) => (b.onclick = async () => {
    if ((await act(b, () => rpc("request_set_pickup_point", { p_id: id, p_point: b.dataset.pp || null }), t("Salvato"))) !== undefined) { notify(id); pickupPointCard(id, isCustomer, d, s); }
  }));
}
