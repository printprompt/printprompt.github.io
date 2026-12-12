// PrintPrompt web — 118 · Amministrazione completa (AdminScreen, AdminReports, AdminAiFlags, AdminCrashes, AdminModelEditScreen nell'app).
// Le stesse sezioni dell'app, con le stesse funzioni del database: ognuna controlla da sola che chi chiama sia admin
// (e, se attivo, che abbia inserito il codice a due fattori). Seconda parte in admin2.js.
import {
  sb, state, t, T, tServer, esc, u, view, $, rpc, rpcOr, q, toast, errText, myId, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, act, avatar, photo, fmtWhen, fmtDay, num, euro, parseDecimal, requireAccount, refreshMe, pushCall, pickFile, onLeave,
} from "../core.js";
import { MATERIALS } from "../estimate.js";
import { community, growth, disputes, messages, flags, log } from "./admin2.js";

const SECTIONS = [
  ["panoramica", "Panoramica"], ["segnalazioni", "Segnalazioni"], ["ai", "Risultati AI"], ["approvare", "Da approvare"], ["crash", "Crash"],
  ["community", "Community"], ["crescita", "Crescita"], ["pagamenti", "Pagamenti"], ["metriche", "Metriche"], ["sicurezza", "Account sospetti"], ["assistenza", "Assistenza"], ["ritiro", "Punti di ritiro"], ["contestazioni", "Contestazioni"], ["messaggi", "Messaggi"], ["funzioni", "Funzioni e test"],
  ["registro", "Registro"], ["maker", "Maker"], ["catalogo", "Catalogo"], ["utenti", "Utenti"],
];
const counts = { approvare: 0, segnalazioni: 0, crash: 0, ai: 0 };
const CATALOG_BUCKET = "catalog-photos";
export const hint = (text) => `<p class="small muted">${esc(text)}</p>`;
export const segs = (opts, cur, attr = "data-s") => `<div class="row quick">${opts.map(([k, l]) => `<button class="chip${String(k) === String(cur) ? " dark" : ""}" ${attr}="${esc(k)}">${esc(l)}</button>`).join("")}</div>`;
const usd = (v) => (Number(v) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " $";
const shortWeek = (w) => { const p = String(w || "").split("-"); return p.length === 3 ? `${p[2]}/${p[1]}` : String(w || ""); };
const fullName = (p) => `${p.brand || ""} ${p.model || ""}`.trim();
const volume = (p) => `${num(p.build_x, 0)} × ${num(p.build_y, 0)} × ${num(p.build_z, 0)} mm`;
export function errorBox(body, e, retry) {
  body.innerHTML = empty("⚠️", t("Non caricato"), errText(e), retry ? `<button class="btn" data-retry>${T("Riprova")}</button>` : "");
  body.querySelector("[data-retry]")?.addEventListener("click", retry);
}

// ---------------------------------------------------------------- etichette (ReportUi.kt e OpsUi.kt nell'app)
export const reasonLabel = (r, type) => ({
  spam: t("Spam o pubblicità"), offensive: t("Offensivo o inappropriato"), dangerous: t("Oggetti vietati o pericolosi (es. armi)"),
  ip: t("Copia marchi o lavori di altri"), wrong: t("Il modello è sbagliato o non funziona"), other: t("Altro"),
  fake: type === "maker" ? t("Profilo falso o truffa") : ["printer_photo", "gallery_photo"].includes(type) ? t("Foto non sua o ingannevole")
    : type === "review" ? t("Falsa o ingannevole") : type === "request" ? t("Truffa o pagamenti strani") : t("Falso o ingannevole"),
})[r] || r;
const targetLabel = (x) => ({ maker: t("Profilo maker"), printer_photo: t("Foto di una stampante"), gallery_photo: t("Foto della galleria"), review: t("Recensione"), request: t("Richiesta di stampa") })[x] || t("Contenuto");
const typeIcon = (x) => ({ review: "📝", request: "🧾", maker: "👤" })[x] || "🖼️";
const adminStatus = (s) => ({ sent: t("Inviata, in attesa di offerta"), offered: t("Offerta del maker da confermare"), accepted: t("Offerta accettata"), printing: t("In stampa"),
  ready: t("Pronta o spedita"), completed: t("Consegnata"), declined: t("Rifiutata dal maker"), cancelled: t("Annullata") })[s] || s;
const decisionPill = (status, action) => chip(esc(action || (status === "dismissed" ? t("Archiviata") : t("Decisa"))), status === "dismissed" ? "" : "green");

// ---------------------------------------------------------------- accesso
/** Solo per l'amministratore; se serve, chiede il codice a due fattori (come AdminMfaSection). */
async function gate() {
  if (!state.me) await refreshMe().catch(() => {});
  const me = state.me;
  if (!me?.is_admin) { view().innerHTML = backBar(t("Amministrazione")) + empty("🔒", t("Accesso negato"), t("Questo account non è amministratore.")); return false; }
  if (me.admin_mfa === "none") {
    view().innerHTML = backBar(t("Amministrazione")) + empty("🛡", t("Attiva il codice a due fattori"),
      t("Per sicurezza il pannello admin si apre solo con il codice a due fattori. Attivalo in Sicurezza (bastano 2 minuti con Google Authenticator o simili), poi torna qui."),
      `<a class="btn" href="#/sicurezza">${T("Vai a Sicurezza")}</a>`);
    return false;
  }
  if (me.admin_mfa !== "needed") return true;
  const f = await sb.auth.mfa.listFactors().then((r) => (r.data?.totp || []).find((x) => x.status === "verified")).catch(() => null);
  if (!f) return true;
  view().innerHTML = `${backBar(t("Amministrazione"))}<form class="card narrow" id="mfa"><h2>${T("Codice a due fattori")}</h2>
    <p class="muted">${T("Scrivi il codice di 6 cifre dell'app di autenticazione.")}</p><input id="mc" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required>
    <p class="small bad" id="me" hidden></p><button class="btn">${T("Verifica")}</button></form>`;
  $("mfa").onsubmit = async (e) => {
    e.preventDefault();
    const r = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: $("mc").value.trim() });
    if (r.error) { $("me").hidden = false; $("me").textContent = t("Codice non valido: riprova."); return; }
    await refreshMe().catch(() => {});
    admin();
  };
  return false;
}
async function loadCounts() {
  const [a, b, c, d] = await Promise.all([rpcOr("admin_report_count", {}, 0), rpcOr("admin_crash_count", {}, 0), rpcOr("admin_ai_flag_count", {}, 0),
    sb.from("printer_models").select("id", { count: "exact", head: true }).eq("status", "pending").then((r) => r.count || 0).catch(() => 0)]);
  Object.assign(counts, { segnalazioni: a || 0, crash: b || 0, ai: c || 0, approvare: d || 0 });
}
function drawTabs(cur) {
  const el = $("adm-tabs");
  if (!el) return;
  el.innerHTML = SECTIONS.map(([k, l]) => `<a class="seg${k === cur ? " on" : ""}" href="#/admin/${k}"${k === cur ? ' aria-current="page"' : ""}>${T(l)}${counts[k] ? ` (${counts[k]})` : ""}</a>`).join("");
  el.querySelector(".on")?.scrollIntoView?.({ block: "nearest", inline: "center" });
}
const RUN = () => ({ panoramica: overview, segnalazioni: reports, ai: aiFlags, approvare: pending, crash: crashes, community, crescita: growth, contestazioni: disputes,
  messaggi: messages, funzioni: flags, registro: log, maker: makers, catalogo: catalog, utenti: users, pagamenti: paymentsAdmin, ritiro: pickupAdmin, metriche: metricsAdmin, sicurezza: fraudAdmin, assistenza: supportAdmin });

/** #/admin e #/admin/<sezione> */
export async function admin(section = "panoramica") {
  if (requireAccount(t("Accedi con l'account amministratore."))) return;
  if (!(await gate())) return;
  if (!RUN()[section]) section = "panoramica";
  setTitle(t("Amministrazione"));
  const v = view();
  v.innerHTML = `${backBar(t("Amministrazione"), "#/profilo", `<button class="btn ghost small" id="adm-r">↻ ${T("Aggiorna")}</button>`)}
    <nav class="segs adm-tabs" id="adm-tabs" aria-label="${T("Amministrazione")}"></nav><section id="adm-body" class="adm-body">${loading()}</section>`;
  drawTabs(section);
  loadCounts().then(() => drawTabs(section));
  $("adm-r").onclick = () => admin(section);
  const body = $("adm-body");
  try { await RUN()[section](body, () => loadCounts().then(() => drawTabs(section))); } catch (e) { errorBox(body, e, () => admin(section)); }
}

// ================================================================ Panoramica
function tile(icon, label, value, note, href) {
  const inner = `<span class="small muted">${icon} ${esc(label)}</span><b>${esc(value)}</b>${note ? `<span class="small muted">${esc(note)}</span>` : ""}`;
  return href ? `<a class="kpi" href="${href}">${inner}</a>` : `<div class="kpi">${inner}</div>`;
}
/** Barre di una serie (un solo colore): passa sopra o tocca una barra per il valore esatto. */
export function bars(title, points, fmt = (v) => String(v), { caption, foot = "" } = {}) {
  const max = Math.max(1, ...points.map((p) => +p.v || 0));
  const every = Math.ceil(points.length / 8);
  return `<div class="card chart" data-chart><h3>${esc(title)}</h3><p class="small" data-cap aria-live="polite"></p>
    <div class="bars" role="img" aria-label="${esc(title + ": " + points.map((p) => `${p.label} ${fmt(p.v)}`).join("; "))}">
      ${points.map((p, i) => `<button class="bcol" data-i="${i}" data-c="${esc(caption ? caption(p) : `${p.label}: ${fmt(p.v)}`)}" title="${esc(`${p.label}: ${fmt(p.v)}`)}" aria-label="${esc(`${p.label}: ${fmt(p.v)}`)}">
        <span class="bar" style="height:${p.v > 0 ? Math.max(2, (100 * p.v) / max) : 0}%"></span></button>`).join("")}</div>
    <div class="bars-x">${points.map((p, i) => `<span>${i % every === 0 || i === points.length - 1 ? esc(p.label) : ""}</span>`).join("")}</div>${foot}</div>`;
}
export function wireBars(root) {
  root.querySelectorAll("[data-chart]").forEach((c) => {
    const cols = [...c.querySelectorAll(".bcol")];
    const pick = (b) => { cols.forEach((x) => x.classList.toggle("on", x === b)); c.querySelector("[data-cap]").textContent = b?.dataset.c || ""; };
    cols.forEach((b) => { b.onclick = () => pick(b); b.onmouseenter = () => pick(b); });
    pick(cols.at(-1));
  });
}
async function overview(body) {
  const [s, ai] = await Promise.all([rpc("admin_stats"), rpcOr("admin_ai_stats", {}, null)]);
  const weeks = s.signups_by_week || [];
  const maxW = Math.max(0, ...weeks.map((w) => w.count));
  body.innerHTML = `<div class="kpis">
      ${tile("👥", t("Utenti"), s.users_total, t("+{0} negli ultimi 7 giorni", s.users_7d))}${tile("➕", t("Nuovi in 30 giorni"), s.users_30d)}
      ${tile("🏪", t("Maker visibili"), s.makers_visible, t("su {0} registrati", s.makers_total))}${tile("⏸", t("Maker in pausa"), s.makers_paused)}
      ${tile("🖨️", t("Stampanti dei maker"), s.printers_total)}${tile("📦", t("Modelli in catalogo"), s.models_approved, t("{0} rifiutati", s.models_rejected))}
      ${tile("⏳", t("Da approvare"), s.models_pending, s.models_pending > 0 ? t("Tocca per vederli") : t("Tutto in ordine"), "#/admin/approvare")}
      ${tile("🛡️", t("Sicurezza e report"), "", t("Registro, iscrizioni a rischio, errori, staff"), "#/admin/sicurezza-plus")}
      ${tile("⚖️", t("Conformità"), "", t("Professionisti, segnalazioni, riesami, privacy, file SQL, limiti"), "#/admin/conformita")}
      ${tile("⚑", t("Segnalazioni"), counts.segnalazioni, counts.segnalazioni > 0 ? t("Tocca per controllarle") : t("Niente da controllare"), "#/admin/segnalazioni")}
      ${tile("⛔", t("Account sospesi"), s.users_suspended)}</div>
    <div class="adm-grid">
      ${weeks.length ? bars(t("Iscrizioni per settimana"), weeks.map((w) => ({ label: shortWeek(w.week), v: w.count })), String,
        { caption: (p) => (p.v === 1 ? t("1 iscrizione") : t("{0} iscrizioni", p.v)) + t(" · settimana del {0}", p.label), foot: hint(t("Massimo nel periodo: {0} a settimana", maxW)) })
        : `<div class="card"><h3>${T("Iscrizioni per settimana")}</h3><p>${T("Nessun dato.")}</p></div>`}
      <div class="card" id="funnel">${loading()}</div>
      ${ai ? `<div class="card"><div class="row"><h3 class="grow">✨ ${T("Assistente AI")}</h3>${ai.enabled ? "" : chip(T("In pausa"), "bad")}</div>
        <p>${T("Spesa stimata questo mese: {0} su {1}", usd(ai.month_cost_usd), usd(ai.monthly_budget_usd))}</p>
        <progress max="1" value="${ai.monthly_budget_usd > 0 ? Math.min(1, ai.month_cost_usd / ai.monthly_budget_usd) : 1}"></progress>
        <p class="small">${T("{0} richieste da {1} utenti questo mese · {2} oggi · {3} modelli salvati", ai.month_calls, ai.month_users, ai.today_calls, ai.designs_total)}</p>
        ${hint(t("Modello: {0}. Per cambiare modello, limiti o tetto di spesa: Supabase → Table Editor → ai_settings.", ai.model))}</div>` : ""}
      <div class="card"><h3>🧹 ${T("Pulizia dei file")}</h3><p class="small muted">${T("Cancella file STL, allegati e foto delle richieste chiuse da più di 90 giorni, così non teniamo dati più del necessario. Fallo una volta al mese.")}</p>
        <p id="purge-r" class="small"></p><button class="btn ghost" id="purge">${T("Pulisci adesso")}</button></div></div>`;
  wireBars(body);
  funnel($("funnel"), 30);
  $("purge").onclick = async (e) => {
    if (!await confirmBox({ title: t("Cancellare i file vecchi?"), text: t("I file delle richieste chiuse da più di 90 giorni verranno cancellati per sempre."), ok: t("Cancella"), danger: true })) return;
    const b = e.target; b.disabled = true; b.textContent = t("Pulisco…");
    try {
      const paths = (await rpc("admin_purgeable_files", { p_days: 90 }) || []).map((r) => r.path).filter(Boolean);
      for (let i = 0; i < paths.length; i += 100) { const { error } = await sb.storage.from("request-files").remove(paths.slice(i, i + 100)); if (error) throw error; }
      if (paths.length) await rpc("admin_mark_purged", { p_paths: paths });
      $("purge-r").textContent = paths.length ? t("{0} file cancellati.", paths.length) : t("Niente da cancellare.");
    } catch (er) { toast(errText(er)); }
    b.disabled = false; b.textContent = t("Pulisci adesso");
  };
}
/** Imbuto: quante persone arrivano a ogni passaggio (AdminFunnelCard). */
async function funnel(el, days) {
  const f = await rpcOr("admin_funnel", { p_days: days }, null);
  if (!el.isConnected) return;
  if (!f) { el.remove(); return; }
  const steps = [["Hanno aperto l'app", f.opened], ["Hanno guardato la mappa", f.searched], ["Hanno aperto un maker", f.viewed_maker], ["Hanno caricato o creato un file", f.loaded_file],
    ["Hanno inviato una richiesta", f.sent_request], ["Hanno ricevuto un'offerta", f.got_offer], ["Hanno accettato", f.accepted], ["Stampa consegnata", f.completed]];
  const max = Math.max(1, ...steps.map((s) => s[1] || 0));
  el.innerHTML = `<h3>${T("Imbuto degli utenti")}</h3>${segs([7, 30, 90].map((d) => [d, t("{0} giorni", d)]), days, "data-d")}
    ${steps.map(([l, n], i) => { const prev = i ? steps[i - 1][1] : n; return `<div class="fstep"><div class="row"><span class="grow small">${T(l)}</span><b>${n}${i && prev > 0 ? ` · ${Math.floor((n * 100) / prev)}%` : ""}</b></div>
      <div class="fbar"><span style="width:${(100 * (n || 0)) / max}%"></span></div></div>`; }).join("")}
    <p class="small">${T("Richieste aperte pubblicate: {0} · Maker attivi: {1}", f.open_requests, f.active_makers)}</p>${hint(t("Il calo più grande tra due passaggi è il punto da migliorare per primo."))}`;
  el.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => funnel(el, +b.dataset.d)));
}

// ================================================================ Segnalazioni
async function reports(body, refreshCounts) {
  const open = new URLSearchParams(location.hash.split("?")[1] || "").get("v") !== "decise";
  body.innerHTML = `<div class="row quick"><a class="chip${open ? " dark" : ""}" href="#/admin/segnalazioni">${counts.segnalazioni ? T("Da controllare ({0})", counts.segnalazioni) : T("Da controllare")}</a>
    <a class="chip${open ? "" : " dark"}" href="#/admin/segnalazioni?v=decise">${T("Già decise")}</a></div><div id="rl">${loading(t("Carico le segnalazioni…"))}</div>`;
  const list = await rpc("admin_reports", { p_open: open });
  if (open && list.length !== counts.segnalazioni) { counts.segnalazioni = list.length; refreshCounts?.(); }
  $("rl").innerHTML = !list.length ? empty("⚑", open ? t("Niente da controllare") : t("Nessuna decisione ancora"), open ? t("Quando qualcuno segnala un profilo, una foto, una recensione o una richiesta, la trovi qui.") : t("Qui trovi le segnalazioni che hai già deciso."))
    : `<div class="list">${list.map((r) => {
      const quote = r.last_details || (r.target_type === "review" ? String(r.snapshot || "").split("\n")[0] : "");
      const when = r.status === "open" ? (r.last_at ? t("Ultima: {0}", fmtWhen(r.last_at)) : "") : r.resolved_at ? t("Decisa: {0}", fmtWhen(r.resolved_at)) : "";
      return `<a class="card adm-row" href="#/admin/segnalazione/${esc(r.target_type)}/${esc(r.target_id)}/${esc(r.owner_id || "-")}">
        ${r.photo_path ? `<img class="thumb" src="${esc(photo(r.photo_path))}" alt="" loading="lazy">` : r.target_type === "maker" ? avatar(r.owner_name) : `<span class="thumb ico">${typeIcon(r.target_type)}</span>`}
        <span class="grow"><span class="row"><strong class="grow">${esc(targetLabel(r.target_type))}</strong>${r.status === "open" ? chip(r.report_count === 1 ? T("1 segnalazione") : T("{0} segnalazioni", r.report_count), "bad") : decisionPill(r.status, r.action)}</span>
        <span class="small">${T("Segnalato: {0}", r.owner_name)}</span><br><span class="small muted">${esc((r.reasons || []).map((x) => reasonLabel(x, r.target_type)).join(" · "))}</span>
        ${quote ? `<br><span class="small" translate="no">“${esc(quote)}”</span>` : ""}${when ? `<br><span class="small muted">${esc(when)}</span>` : ""}</span></a>`; }).join("")}</div>`;
}
const ACTIONS = {
  remove_photo: ["Rimuovi la foto", "Foto rimossa"], remove_avatar: ["Togli la foto profilo", "Foto profilo rimossa"], hide_review: ["Nascondi la recensione", "Recensione nascosta"],
  remove_reply: ["Togli la risposta del maker", "Risposta del maker tolta"], suspend: ["Sospendi l'account", "Account sospeso"], dismiss: ["Nessun problema: archivia", "Segnalazioni archiviate"],
};
/** #/admin/segnalazione/<tipo>/<id>/<autore>: il contenuto com'è adesso, chi l'ha pubblicato, le segnalazioni e le decisioni (AdminReportScreen). */
export async function reportDetail(type, id, owner) {
  if (requireAccount()) return;
  if (!(await gate())) return;
  owner = owner === "-" ? null : owner;
  const back = "#/admin/segnalazioni";
  setTitle(targetLabel(type));
  const v = view();
  v.innerHTML = backBar(targetLabel(type), back) + loading(t("Carico la segnalazione…"));
  let d;
  try { d = await rpc("admin_report_detail", { p_type: type, p_target: id, p_owner: owner }); }
  catch (e) { v.innerHTML = backBar(targetLabel(type), back); const b = document.createElement("div"); v.append(b); errorBox(b, e, () => reportDetail(type, id, owner || "-")); return; }
  const reps = d.reports || [], hasOpen = reps.some((r) => r.status === "open");
  const acts = [];
  if (d.exists) {
    if (type === "maker" && d.photo_path) acts.push("remove_avatar");
    if (type === "printer_photo" && !d.hidden) acts.push("remove_photo");
    if (type === "gallery_photo") acts.push("remove_photo");
    if (type === "review") { if (!d.hidden) acts.push("hide_review"); if (d.extra) acts.push("remove_reply"); }
  }
  if (d.owner_id && !d.owner_suspended && d.owner_is_me !== true) acts.push("suspend");
  const content = !d.exists ? `<p class="small muted">${T("Il contenuto è stato cancellato. Sotto, in ogni segnalazione, trovi la copia salvata quando è stata inviata.")}</p>`
    : type === "maker" ? `<h3 translate="no">${esc(d.title)}</h3>${d.extra ? `<p class="small">📍 ${u(d.extra)}</p>` : ""}<p translate="no" class="pre">${esc(d.body) || T("(nessuna presentazione)")}</p>`
    : type === "printer_photo" ? `<h3 translate="no">${esc(d.title)}</h3>${d.body && d.body !== d.title ? `<p translate="no">${esc(d.body)}</p>` : ""}<p class="small muted" translate="no">${esc(d.extra)}</p>`
    : type === "gallery_photo" ? `<p translate="no">${esc(d.body) || T("(senza didascalia)")}</p>`
    : type === "review" ? `<h3 translate="no">${esc(d.title)}</h3><p translate="no" class="pre">${esc(d.body) || T("(solo stelle, nessun commento)")}</p>${d.extra ? `<div class="quote"><strong class="small">${T("Risposta del maker")}</strong><p class="small" translate="no">${esc(d.extra)}</p></div>` : ""}`
    : `<h3 translate="no">${esc(d.title)}</h3><p translate="no" class="pre">${esc(d.body)}</p><p class="small">🧾 ${esc(adminStatus(d.extra))}</p>`;
  v.innerHTML = `${backBar(targetLabel(type), back)}<div class="narrow">
    <div class="card"><div class="row"><strong class="grow">${typeIcon(type)} ${esc(targetLabel(type))}</strong>${!d.exists ? chip(T("Non c'è più")) : d.hidden ? chip(type === "review" ? T("Nascosta") : T("Foto già rimossa"), "bad") : ""}</div>
      ${d.photo_path ? `<button class="adm-photo" id="ph"><img src="${esc(photo(d.photo_path))}" alt="${T("Foto segnalata")}"></button>` : ""}${content}
      ${d.maker_id && d.exists ? `<a class="btn ghost small" href="#/m/${esc(d.maker_id)}">${T("Apri il profilo di {0}", d.maker_name || t("questo maker"))}</a>` : ""}</div>
    <div class="card"><h3>${T("Chi è stato segnalato")}</h3>${!d.owner_id ? `<p>${T("L'account non esiste più.")}</p>`
      : `<div class="row">${avatar(d.owner_name)}<div class="grow"><strong translate="no">${esc(d.owner_name)}${d.owner_is_me ? " " + T("(tu)") : ""}</strong>${d.owner_email ? `<br><span class="small muted">${esc(d.owner_email)}</span>` : ""}</div>${d.owner_suspended ? chip(T("Sospeso"), "bad") : ""}</div>
        ${d.owner_suspended ? `${d.owner_suspension_reason ? `<p class="small">${T("Motivo: {0}", d.owner_suspension_reason)}</p>` : ""}<button class="btn ghost small" id="restore">${T("Riattiva l'account")}</button>` : ""}`}</div>
    ${hasOpen ? `<div class="card"><h3>${T("Cosa decidi?")}</h3>${hint(t("Chi ha pubblicato il contenuto riceve un avviso nell'app con il motivo; chi l'ha segnalato riceve un avviso che la segnalazione è stata esaminata."))}
      <div class="list">${acts.map((a) => `<button class="btn ghost danger-text" data-a="${a}">${T(ACTIONS[a][0])}</button>`).join("")}<button class="btn" data-a="dismiss">${T(ACTIONS.dismiss[0])}</button></div></div>`
      : `<div class="notice">✓ ${T("Segnalazioni chiuse. Ultima decisione: ")}${esc(reps[0]?.action || t("archiviata"))}.</div>`}
    <h2>${reps.length === 1 ? T("1 segnalazione") : T("{0} segnalazioni", reps.length)}</h2>
    ${reps.map((r) => `<div class="card"><div class="row"><strong class="grow">${esc(reasonLabel(r.reason, type))}</strong>${r.status !== "open" ? decisionPill(r.status, r.action) : ""}</div>
      ${r.details ? `<p translate="no">“${esc(r.details)}”</p>` : ""}<p class="small muted">${T("Da {0}", r.reporter_name)}${r.reporter_email ? ` (${esc(r.reporter_email)})` : ""} · ${esc(fmtWhen(r.created_at))}</p>
      ${r.snapshot && ["maker", "review"].includes(type) ? `<div class="quote"><strong class="small">${T("Com'era quando è stato segnalato")}</strong><p class="small pre" translate="no">${esc(r.snapshot)}</p></div>` : ""}
      ${r.status !== "open" && r.admin_note ? `<p class="small">${T("Motivo scritto: {0}", r.admin_note)}</p>` : ""}</div>`).join("")}
    ${type === "request" ? `<h2>${T("Messaggi della richiesta")}</h2>${hint(t("Leggili solo per controllare la segnalazione. L'indirizzo di spedizione non è visibile."))}
      ${(d.messages || []).length ? `<div class="chat adm-chat">${d.messages.map((m) => m.kind === "event" || m.sender_role === "event" ? `<p class="small muted center">${esc(tServer(m.body))} · ${esc(fmtWhen(m.created_at))}</p>`
        : `<div class="bubble ${m.sender_role === "maker" ? "other" : "me"}"><span class="small muted">${m.sender_role === "maker" ? T("Maker") : m.sender_role === "customer" ? T("Cliente") : T("Altro")}</span><p translate="no">${esc(m.body)}</p><span class="small muted">${esc(fmtWhen(m.created_at))}</span></div>`).join("")}</div>`
        : `<p>${T("Nessun messaggio.")}</p>`}` : ""}</div>`;
  const reload = () => reportDetail(type, id, owner || "-");
  $("ph")?.addEventListener("click", () => { const dl = dialog(`<img src="${esc(photo(d.photo_path))}" alt="" style="width:100%;max-height:80vh;object-fit:contain"><p translate="no">${esc(d.title || "")}</p><div class="row end"><button class="btn" data-x>${T("Chiudi")}</button></div>`, { wide: true }); dl.querySelector("[data-x]").onclick = () => dl.close(); });
  $("restore")?.addEventListener("click", async (e) => {
    if (!await confirmBox({ title: t("Riattivare {0}?", d.owner_name), text: t("L'account torna normale: se è un maker, ricompare sulla mappa."), ok: t("Riattiva") })) return;
    if ((await act(e.target, () => rpc("admin_set_suspended", { p_user: d.owner_id, p_suspended: false, p_reason: "" }), t("Account riattivato"))) !== undefined) reload();
  });
  v.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
    const a = b.dataset.a;
    const top = Object.entries(reps.filter((r) => r.status === "open").reduce((m, r) => ((m[r.reason] = (m[r.reason] || 0) + 1), m), {})).sort((x, y) => y[1] - x[1])[0]?.[0];
    const effect = { remove_photo: type === "printer_photo" ? t("La foto viene cancellata e la stampante va in pausa finché il maker non ne carica una nuova.") : t("La foto viene cancellata dalla galleria del maker."),
      remove_avatar: t("La foto profilo viene cancellata; il maker potrà caricarne un'altra."), hide_review: t("La recensione non sarà più visibile né conteggiata nelle stelle. Puoi rimostrarla dalla pagina del maker."),
      remove_reply: t("La risposta del maker viene cancellata; la recensione resta."), suspend: t("{0} non sarà più visibile sulla mappa e non potrà inviare richieste. Potrai riattivarlo da qui.", d.owner_name),
      dismiss: t("Le segnalazioni vengono chiuse senza toccare il contenuto. Chi ha segnalato riceve un avviso: nessuna violazione trovata.") }[a];
    let note = "";
    if (a === "dismiss") { if (!await confirmBox({ title: t("Archiviare le segnalazioni?"), text: effect, ok: t("Archivia") })) return; }
    else {
      const r = await formBox({ title: t(ACTIONS[a][0]) + "?", text: effect, ok: t("Conferma"), danger: true,
        fields: [{ id: "n", label: t("Motivo (lo leggerà l'utente)"), type: "textarea", max: 300, value: top ? reasonLabel(top, type) : "" }] });
      if (!r) return;
      note = r.n;
    }
    const res = await act(b, () => rpc("admin_report_action", { p_type: type, p_target: id, p_owner: owner, p_action: a, p_note: note.trim() }));
    if (res === undefined) return;
    if (res?.photo_path) await sb.storage.from("printer-photos").remove([res.photo_path]).catch(() => {});
    pushCall({ notices: true });   // chi ha ricevuto un avviso lo vede anche sul telefono
    toast(t(ACTIONS[a][1]));
    reload();
  }));
}

// ================================================================ Risultati AI
async function aiFlags(body, refreshCounts) {
  const seen = new URLSearchParams(location.hash.split("?")[1] || "").get("v") === "viste";
  body.innerHTML = `<div class="row quick"><a class="chip${seen ? "" : " dark"}" href="#/admin/ai">${T("Da vedere")}</a><a class="chip${seen ? " dark" : ""}" href="#/admin/ai?v=viste">${T("Viste")}</a></div><div id="al">${loading(t("Carico le segnalazioni…"))}</div>`;
  const list = await rpc("admin_ai_flags", { p_resolved: seen });
  if (!seen && list.length !== counts.ai) { counts.ai = list.length; refreshCounts?.(); }
  $("al").innerHTML = !list.length ? empty("✓", seen ? t("Nessuna segnalazione vista") : t("Nessun risultato AI segnalato"), seen ? t("Qui trovi le segnalazioni che hai segnato come viste.") : t("Quando qualcuno segnala un modello creato dall'assistente AI, lo trovi qui con la conversazione e il codice."))
    : list.map((f) => `<div class="card"><div class="row"><strong class="grow" translate="no">${esc(f.title || t("Modello senza titolo"))}</strong>${chip(esc(reasonLabel(f.reason, "ai")), "bad")}</div>
      ${f.details ? `<p>${T("Motivo scritto: {0}", f.details)}</p>` : ""}<p class="small muted">${T("Da {0}", f.reporter_name)}${f.reporter_email ? " · " + esc(f.reporter_email) : ""} · ${esc(fmtWhen(f.created_at))}</p>
      <div class="row"><button class="btn ghost small" data-more>${T("Conversazione e codice")}</button><button class="btn ghost small" data-id="${esc(f.id)}">${seen ? T("Riapri") : T("Vista")}</button></div>
      <div data-det hidden>${f.conversation ? `<p class="small pre" translate="no">${esc(String(f.conversation).slice(0, 4000))}</p>` : ""}${f.scad ? `<pre class="src" translate="no">${esc(String(f.scad).slice(0, 8000))}</pre>` : ""}</div></div>`).join("");
  $("al").querySelectorAll("[data-more]").forEach((b) => (b.onclick = () => { const d = b.closest(".card").querySelector("[data-det]"); d.hidden = !d.hidden; b.textContent = d.hidden ? t("Conversazione e codice") : t("Nascondi i dettagli"); }));
  $("al").querySelectorAll("[data-id]").forEach((b) => (b.onclick = async () => {
    if ((await act(b, () => rpc("admin_ai_flag_resolve", { p_id: b.dataset.id, p_resolved: !seen }), seen ? t("Riaperta") : t("Segnata come vista"))) !== undefined) aiFlags(body, refreshCounts);
  }));
}

// ================================================================ Da approvare
async function pending(body, refreshCounts) {
  const list = await q(sb.from("printer_models").select("*").eq("status", "pending").order("brand"));
  if (list.length !== counts.approvare) { counts.approvare = list.length; refreshCounts?.(); }
  if (!list.length) { body.innerHTML = empty("📥", t("Niente da approvare"), t("Le stampanti proposte dai maker compariranno qui.")); return; }
  const ids = [...new Set(list.map((p) => p.created_by).filter(Boolean))];
  const who = Object.fromEntries((ids.length ? await rpcOr("admin_user_info", { p_ids: ids }, []) : []).map((x) => [x.id, x]));
  body.innerHTML = `${hint(t("Controlla i dati (soprattutto volume e materiali) prima di approvare. Con \"Modifica\" puoi correggere anche le stime di velocità."))}
    <div class="list">${list.map((p) => { const w = who[p.created_by];
      return `<div class="card"><div class="row">${p.image_url ? `<img class="thumb" src="${esc(photo(p.image_url, CATALOG_BUCKET))}" alt="">` : `<span class="thumb ico">🖨️</span>`}
        <div class="grow"><strong translate="no">${esc(fullName(p))}</strong><br><span class="small muted">${esc([p.technology === "Resina" ? t("Resina") : t("Filamento"), t(p.kinematics || ""), t(p.enclosure || "")].filter(Boolean).join(" · "))}</span></div></div>
        <p class="small">📏 ${esc(volume(p))}<br>🧪 ${esc((p.materials || []).map((m) => t(m)).join(" · ") || t("Nessun materiale indicato"))}</p>
        ${p.description ? `<p translate="no">“${esc(p.description)}”</p>` : ""}
        <p class="small muted">👤 ${!w ? T("Proposta da un utente") : w.display_name ? T("Proposta da {0} ({1})", w.display_name, w.email || "") : T("Proposta da {0}", w.email || "")}</p>
        <div class="row end"><a class="btn ghost small" href="#/admin/modello/${encodeURIComponent(p.id)}">${T("Modifica")}</a>
          <button class="btn ghost small danger-text" data-rej="${esc(p.id)}">${T("Rifiuta")}</button><button class="btn small" data-ok="${esc(p.id)}">${T("Approva")}</button></div></div>`; }).join("")}</div>`;
  const set = async (b, id, status) => {
    const p = list.find((x) => x.id === id);
    if ((await act(b, () => q(sb.from("printer_models").update({ status }).eq("id", id)), status === "approved" ? t("{0} approvata", fullName(p)) : t("{0} rifiutata", fullName(p)))) !== undefined) pending(body, refreshCounts);
  };
  body.querySelectorAll("[data-ok]").forEach((b) => (b.onclick = () => set(b, b.dataset.ok, "approved")));
  body.querySelectorAll("[data-rej]").forEach((b) => (b.onclick = async () => {
    const p = list.find((x) => x.id === b.dataset.rej);
    if (await confirmBox({ title: t("Rifiutare {0}?", fullName(p)), text: t("Non comparirà nel catalogo. Il maker che l'ha proposta la vedrà come \"non approvata\". Potrai riapprovarla dalla scheda Catalogo."), ok: t("Rifiuta"), danger: true })) set(b, p.id, "rejected");
  }));
}

// ================================================================ Crash
async function crashes(body, refreshCounts) {
  const done = new URLSearchParams(location.hash.split("?")[1] || "").get("v") === "risolti";
  body.innerHTML = `<div class="row quick"><a class="chip${done ? "" : " dark"}" href="#/admin/crash">${T("Da sistemare")}</a><a class="chip${done ? " dark" : ""}" href="#/admin/crash?v=risolti">${T("Risolti")}</a></div><div id="cl">${loading(t("Carico i crash…"))}</div>`;
  const list = await rpc("admin_crashes", { p_resolved: done });
  if (!done && list.length !== counts.crash) { counts.crash = list.length; refreshCounts?.(); }
  $("cl").innerHTML = (!list.length ? empty("✓", done ? t("Nessun crash risolto") : t("Nessun crash"), done ? t("Qui trovi i crash che hai segnato come risolti.") : t("Quando l'app si chiude per un errore, al riavvio successivo lo trovi qui."))
    : list.map((c) => `<div class="card"><div class="row"><strong class="grow mono" translate="no">${esc(c.signature)}</strong>${chip(c.occurrences === 1 ? T("1 volta") : T("{0} volte", c.occurrences), "bad")}</div>
      ${c.message ? `<p class="small" translate="no">${esc(String(c.message).slice(0, 300))}</p>` : ""}
      <p class="small muted">${c.users === 1 ? T("1 persona") : T("{0} persone", c.users)}${c.last_at ? T(" · ultima volta {0}", fmtWhen(c.last_at)) : ""}<br>
        ${T("Versioni: {0} · Telefoni: {1}", (c.app_versions || []).filter(Boolean).join(", ") || "?", (c.devices || []).filter(Boolean).join(", ") || "?")}</p>
      <div class="row"><button class="btn ghost small" data-more>${T("Dettagli tecnici")}</button><button class="btn ghost small" data-sig="${esc(c.signature)}">${done ? T("Riapri") : T("Risolto")}</button></div>
      <pre class="src" data-det hidden translate="no">${esc(String(c.stacktrace || "").slice(0, 6000))}</pre></div>`).join(""))
    + (done ? "" : `<button class="linkish small muted" id="test">${T("Prova: simula un errore del sito")}</button>`);
  $("cl").querySelectorAll("[data-more]").forEach((b) => (b.onclick = () => { const d = b.closest(".card").querySelector("[data-det]"); d.hidden = !d.hidden; b.textContent = d.hidden ? t("Dettagli tecnici") : t("Nascondi i dettagli"); }));
  $("cl").querySelectorAll("[data-sig]").forEach((b) => (b.onclick = async () => {
    if ((await act(b, () => rpc("admin_crash_resolve", { p_signature: b.dataset.sig, p_resolved: !done }), done ? t("Riaperto") : t("Segnato come risolto"))) !== undefined) crashes(body, refreshCounts);
  }));
  $("test")?.addEventListener("click", async () => {
    if (!await confirmBox({ title: t("Simulare un errore?"), text: t("Il sito registra un errore di prova, come farebbe con uno vero. Tra qualche secondo tocca Aggiorna: comparirà qui."), ok: t("Simula") })) return;
    setTimeout(() => { throw new Error(t("Errore di prova dalla sezione Admin")); }, 0);
    toast(t("Errore di prova inviato"));
  });
}

// ================================================================ Maker
async function makers(body) {
  const me = myId();
  let search = "", timer = null, list = [];
  body.innerHTML = `<input type="search" id="ms" placeholder="${T("Cerca nome, città o email")}"><div id="ml">${loading(t("Carico i maker…"))}</div>`;
  const draw = () => {
    $("ml").innerHTML = !list.length ? empty("🏪", search ? t("Nessun risultato") : t("Ancora nessun maker"), search ? t("Prova con un'altra parola.") : t("Quando qualcuno crea un profilo maker lo trovi qui."))
      : `<p class="small muted">${list.length === 1 ? T("1 maker") : T("{0} maker", list.length)}</p><div class="list">${list.map((m) => `<div class="card">
        <div class="row">${avatar(m.display_name)}<div class="grow"><strong translate="no">${esc(m.display_name)}</strong>${m.id === me ? " " + T("(tu)") : ""}<br><span class="small muted">${esc([m.city, m.email].filter(Boolean).join(" · "))}</span></div>
        ${m.suspended ? chip(T("Sospeso"), "bad") : !m.active ? chip(T("In pausa")) : m.has_location && m.printer_count > 0 ? chip(T("Visibile"), "green") : chip(T("Incompleto"), "warn")}</div>
        <p class="small">${esc([m.printer_count === 1 ? t("1 stampante") : t("{0} stampanti", m.printer_count), m.has_location ? "" : t("senza posizione")].filter(Boolean).join(" · "))}
          ${m.verified ? ` · ✔ ${T("Verificato")}` : ""} · ${m.rating_count ? `★ ${esc(num(m.rating_avg, 1))} (${m.rating_count})` : T("Nessuna recensione")}</p>
        ${m.suspended && m.suspension_reason ? `<p class="small bad">${T("Motivo: {0}", m.suspension_reason)}</p>` : ""}
        <div class="row"><a class="btn ghost small" href="#/m/${esc(m.id)}">${T("Apri profilo")}</a><button class="btn ghost small" data-ver="${esc(m.id)}">${m.verified ? T("Togli verifica") : T("Verifica")}</button>
          ${m.id === me ? "" : m.suspended ? `<button class="btn ghost small" data-res="${esc(m.id)}">${T("Riattiva")}</button>` : `<button class="btn ghost small danger-text" data-sus="${esc(m.id)}">${T("Sospendi")}</button>`}</div></div>`).join("")}</div>`;
    const find = (id) => list.find((x) => x.id === id);
    $("ml").querySelectorAll("[data-ver]").forEach((b) => (b.onclick = async () => { const m = find(b.dataset.ver);
      if ((await act(b, () => rpc("admin_set_verified", { p_maker: m.id, p_verified: !m.verified }), m.verified ? t("Verifica tolta a {0}", m.display_name) : t("{0} ora è verificato", m.display_name))) !== undefined) load(); }));
    $("ml").querySelectorAll("[data-sus]").forEach((b) => (b.onclick = async () => { const m = find(b.dataset.sus);
      const r = await formBox({ title: t("Sospendere {0}?", m.display_name), text: t("Sparisce dalla mappa e dalle ricerche. L'utente vedrà l'avviso nel suo profilo, con il motivo."), ok: t("Sospendi"), danger: true,
        fields: [{ id: "r", label: t("Motivo (facoltativo)"), type: "textarea", max: 200 }] });
      if (r && (await act(b, () => rpc("admin_set_suspended", { p_user: m.id, p_suspended: true, p_reason: r.r }), t("{0} sospeso", m.display_name))) !== undefined) load(); }));
    $("ml").querySelectorAll("[data-res]").forEach((b) => (b.onclick = async () => { const m = find(b.dataset.res);
      if (!await confirmBox({ title: t("Riattivare {0}?", m.display_name), text: t("Tornerà visibile sulla mappa (se è disponibile e ha posizione e stampanti)."), ok: t("Riattiva") })) return;
      if ((await act(b, () => rpc("admin_set_suspended", { p_user: m.id, p_suspended: false, p_reason: "" }), t("{0} riattivato", m.display_name))) !== undefined) load(); }));
  };
  const load = async () => { try { list = await rpc("admin_list_makers", { p_search: search }); draw(); } catch (e) { errorBox($("ml"), e, load); } };
  $("ms").oninput = (e) => { clearTimeout(timer); timer = setTimeout(() => { search = e.target.value.trim(); load(); }, 300); };
  onLeave(() => clearTimeout(timer));
  load();
}

// ================================================================ Catalogo
async function catalog(body) {
  const all = await q(sb.from("printer_models").select("*").order("brand").order("model"));
  const f = { q: "", st: "" };
  const FILTERS = [["", "Tutte"], ["approved", "Approvate"], ["pending", "In attesa"], ["rejected", "Rifiutate"]];
  body.innerHTML = `<div class="row"><input type="search" id="cq" class="grow" placeholder="${T("Cerca marca o modello")}"><a class="btn" href="#/admin/modello-nuovo">+ ${T("Aggiungi stampante al catalogo")}</a></div><div id="cf"></div><div id="cl2"></div>`;
  const draw = () => {
    $("cf").innerHTML = segs(FILTERS.map(([k, l]) => [k, `${t(l)} ${k ? all.filter((p) => p.status === k).length : all.length}`]), f.st, "data-st");
    $("cf").querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { f.st = b.dataset.st; draw(); }));
    const shown = all.filter((p) => (!f.st || p.status === f.st) && (!f.q || fullName(p).toLowerCase().includes(f.q.toLowerCase())));
    $("cl2").innerHTML = shown.length ? `<div class="list">${shown.map((p) => `<a class="maker" href="#/admin/modello/${encodeURIComponent(p.id)}">
      ${p.image_url ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(p.image_url, CATALOG_BUCKET))}" alt="" loading="lazy">` : `<div class="avatar">🖨️</div>`}
      <div class="grow"><strong translate="no">${esc(fullName(p))}</strong> ${p.status === "pending" ? chip(T("In attesa"), "warn") : p.status === "rejected" ? chip(T("Rifiutata"), "bad") : ""}
      <div class="small muted">${esc(volume(p))} · ${esc(p.technology === "Resina" ? t("Resina") : t("Filamento"))}</div></div><span aria-label="${T("Modifica")}">✏️</span></a>`).join("")}</div>`
      : `<p class="muted">${T("Nessuna stampante con questi filtri.")}</p>`;
  };
  $("cq").oninput = (e) => { f.q = e.target.value.trim(); draw(); };
  draw();
}
const slugOf = (s) => String(s).toLowerCase().replace(/[àáâä]/g, "a").replace(/[èéêë]/g, "e").replace(/[ìíîï]/g, "i").replace(/[òóôö]/g, "o").replace(/[ùúûü]/g, "u")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
async function toJpeg(blob, maxSide = 1600) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
}
/** #/admin/modello/<id> e #/admin/modello-nuovo: tutti i campi del catalogo, la foto e lo stato (AdminModelEditScreen). */
export async function modelEdit(rawId) {
  if (requireAccount()) return;
  if (!(await gate())) return;
  const id = rawId ? decodeURIComponent(rawId) : null;
  const back = "#/admin/catalogo";
  const v = view();
  setTitle(id ? t("Modifica catalogo") : t("Nuova stampante"));
  v.innerHTML = backBar(id ? t("Modifica catalogo") : t("Nuova stampante"), back) + loading();
  const o = id ? await sb.from("printer_models").select("*").eq("id", id).maybeSingle().then((r) => r.data).catch(() => null) : null;
  if (id && !o) { v.innerHTML = backBar(t("Modifica catalogo"), back) + empty("🖨️", t("Stampante non trovata"), t("Aggiorna il catalogo e riprova.")); return; }
  const n = (x) => (x == null ? "" : num(x, Number.isInteger(+x) ? 0 : 2));
  const f = { brand: o?.brand || "", model: o?.model || "", code: "", codeEdited: false, tech: o?.technology || "FDM", kin: o?.kinematics || "CoreXY", enc: o?.enclosure || "Aperta",
    mats: new Set(o?.materials || ["PLA", "PETG"]), status: o?.status || "approved", file: null, preview: null, remove: false, credit: o?.image_credit || "" };
  const oldImage = o?.image_url || null;
  const candidates = o ? (await q(sb.from("maker_printers").select("id,photo_path,photo_blocked,maker:makers(display_name)").eq("model_id", o.id)).catch(() => [])).filter((c) => c.photo_path && !c.photo_blocked) : [];
  const chips = (name, opts, cur) => `<div class="row">${opts.map(([k, l]) => `<label class="chip"><input type="radio" name="${name}" value="${esc(k)}" ${k === cur ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>`;
  v.innerHTML = `${backBar(id ? t("Modifica catalogo") : t("Nuova stampante"), back)}<div class="narrow" id="me">
    ${o ? `<p>${T("Stato attuale: ")}${o.status === "pending" ? chip(T("In attesa"), "warn") : o.status === "rejected" ? chip(T("Rifiutata"), "bad") : chip(T("Approvata"), "green")}</p>
      ${o.custom ? `<div class="notice">${T("Proposta da un maker: controlla bene i dati prima di approvarla.")}</div>` : ""}` : ""}
    <h2>${T("Foto del modello")}</h2><div class="photo-frame" id="pf"></div>
    <div class="row"><button class="btn ghost" id="pick">📷 ${T("Scegli una foto")}</button><button class="btn ghost danger-text" id="rm">${T("Rimuovi la foto")}</button></div>
    <label for="cr">${T("Crediti della foto")}</label><input id="cr" maxlength="120" placeholder="${T("Es. Foto: Mario Rossi · Wikimedia Commons, CC BY-SA 4.0")}" value="${esc(f.credit)}">
    ${hint(t("Usa solo foto tue, con licenza libera (citando l'autore) o con il permesso di chi le ha fatte. Non copiare le foto dai siti dei produttori."))}
    ${candidates.length ? `<h3>${T("Foto dei maker con questa stampante")}</h3><div class="cand">${candidates.map((c) => `<div><img src="${esc(photo(c.photo_path))}" alt="${T("Foto di {0}", c.maker?.display_name || t("Maker"))}" loading="lazy">
      <span class="small" translate="no">${esc(c.maker?.display_name || t("Maker"))}</span><button class="btn ghost small" data-cand="${esc(c.id)}">${T("Usa questa")}</button></div>`).join("")}</div>
      ${hint(t("La foto viene copiata nel catalogo: resta anche se il maker la cambia."))}` : ""}
    <h2>${T("Identità")}</h2>
    <div class="row"><label class="grow">${T("Marca")}<input id="b" maxlength="60" value="${esc(f.brand)}"></label><label class="grow">${T("Modello")}<input id="m" maxlength="80" value="${esc(f.model)}"></label></div>
    ${o ? `<p class="small muted">${T("Codice: {0}", o.id)}</p>` : `<label for="code">${T("Codice (non si potrà cambiare)")}</label><input id="code" maxlength="60">${hint(t("Creato dal nome; solo lettere minuscole, numeri e trattini"))}`}
    <h2>${T("Tecnologia")}</h2><div id="tech"></div><div id="kin"></div>
    <h2>${T("Volume di stampa (mm)")}</h2><div class="row"><input id="x" inputmode="decimal" placeholder="X" value="${esc(n(o?.build_x))}"><input id="y" inputmode="decimal" placeholder="Y" value="${esc(n(o?.build_y))}"><input id="z" inputmode="decimal" placeholder="Z" value="${esc(n(o?.build_z))}"></div>
    <h2>${T("Velocità e stime per i tempi")}</h2><div id="speed"></div>
    <h2>${T("Struttura")}</h2><div id="enc"></div>
    <label for="ch">${T("Camera riscaldata fino a (°C, facoltativo)")}</label><input id="ch" inputmode="numeric" value="${esc(o?.chamber_heated_c ?? "")}">
    <label for="mc">${T("Multicolore (facoltativo, es. AMS fino a 16 colori)")}</label><input id="mc" maxlength="80" value="${esc(o?.multicolor || "")}">
    <h2>${T("Materiali")}</h2><div class="row" id="mats"></div>
    <h2>${T("Descrizione e fonte")}</h2><label for="ds">${T("Descrizione")}</label><textarea id="ds" rows="3" maxlength="600">${esc(o?.description || "")}</textarea>
    <label for="src">${T("Fonte dei dati (https://…)")}</label><input id="src" maxlength="300" inputmode="url" value="${esc(o?.source_url || "")}">
    <h2>${T("Stato")}</h2>${chips("st", [["approved", t("Approvata")], ["pending", t("In attesa")], ["rejected", t("Rifiutata")]], f.status)}
    ${hint(t("Solo le stampanti approvate sono visibili a tutti e compaiono nelle ricerche."))}
    <p class="bad" id="err" hidden></p><button class="btn wide" id="save">${o ? T("Salva modifiche") : T("Aggiungi al catalogo")}</button></div>`;
  const val = { speed: { flow: n(o?.est_flow_mm3s), max: o?.max_speed_mm_s ?? "", noz: o?.max_nozzle_c ?? "", zs: n(o?.est_z_speed_mm_h), zmax: o?.max_z_speed_mm_h ?? "" } };
  const keepSpeed = () => ["flow", "max", "noz", "zs", "zmax"].forEach((k) => { const el = $("sp-" + k); if (el) val.speed[k] = el.value; });
  const showPhoto = () => {
    const src = f.preview || (!f.remove && oldImage ? photo(oldImage, CATALOG_BUCKET) : null);
    $("pf").innerHTML = src ? `<img src="${esc(src)}" alt="">` : `<span class="muted">${T("Nessuna foto: si vedono le iniziali")}</span>`;
    $("rm").hidden = !src;
  };
  const draw = () => {
    keepSpeed();
    const resin = f.tech === "Resina";
    $("tech").innerHTML = chips("tc", [["FDM", t("Filamento (FDM)")], ["Resina", t("Resina")]], f.tech);
    $("kin").innerHTML = chips("kn", [...new Set([...(resin ? ["MSLA", "DLP", "LCD"] : ["CoreXY", "Bedslinger", "IDEX", "Delta"]), f.kin].filter(Boolean))].map((k) => [k, t(k)]), f.kin);
    $("enc").innerHTML = chips("en", [...new Set(["Aperta", "Chiusa", "Chiusa, camera riscaldata", f.enc])].map((k) => [k, t(k)]), f.enc);
    const field = (k, label, int) => `<label for="sp-${k}">${esc(label)}</label><input id="sp-${k}" inputmode="${int ? "numeric" : "decimal"}" value="${esc(val.speed[k])}">`;
    $("speed").innerHTML = resin ? field("zs", t("Velocità verticale tipica (mm/h) — usata per i tempi")) + field("zmax", t("Velocità verticale max dichiarata (mm/h)"), true)
      : field("flow", t("Flusso medio stimato (mm³/s) — usato per i tempi")) + hint(t("Riferimento: piatto mobile 4–6, CoreXY veloce 7–12 mm³/s.")) + field("max", t("Velocità max dichiarata (mm/s)"), true) + field("noz", t("Temperatura max ugello (°C)"), true);
    const opts = [...new Set([...(resin ? MATERIALS.RESIN : MATERIALS.FDM), ...[...f.mats].filter((m) => !MATERIALS.ALL.includes(m))])];
    $("mats").innerHTML = opts.map((m) => `<label class="chip"><input type="checkbox" value="${esc(m)}" ${f.mats.has(m) ? "checked" : ""}> ${T(m)}</label>`).join("");
    $("mats").querySelectorAll("input").forEach((c) => (c.onchange = () => (c.checked ? f.mats.add(c.value) : f.mats.delete(c.value))));
    v.querySelectorAll("input[name=tc]").forEach((r) => (r.onchange = () => { f.tech = r.value; f.kin = r.value === "Resina" ? "MSLA" : "CoreXY"; f.mats = new Set(r.value === "Resina" ? ["Resina standard"] : ["PLA", "PETG"]); draw(); }));
    v.querySelectorAll("input[name=kn]").forEach((r) => (r.onchange = () => (f.kin = r.value)));
    v.querySelectorAll("input[name=en]").forEach((r) => (r.onchange = () => (f.enc = r.value)));
  };
  const syncCode = () => { if ($("code") && !f.codeEdited) $("code").value = slugOf(`${$("b").value} ${$("m").value}`); };
  $("b").oninput = syncCode; $("m").oninput = syncCode;
  $("code")?.addEventListener("input", (e) => { f.codeEdited = true; f.code = slugOf(e.target.value); });
  $("code")?.addEventListener("blur", (e) => { e.target.value = slugOf(e.target.value); });
  v.querySelectorAll("input[name=st]").forEach((r) => (r.onchange = () => (f.status = r.value)));
  $("pick").onclick = async () => {
    const file = await pickFile("image/*"); if (!file) return;
    try { f.file = await toJpeg(file); f.preview = URL.createObjectURL(f.file); f.remove = false; showPhoto(); } catch (_) { toast(t("Scegli una foto (JPG o PNG).")); }
  };
  $("rm").onclick = () => { f.file = null; f.preview = null; f.remove = true; showPhoto(); };
  v.querySelectorAll("[data-cand]").forEach((b) => (b.onclick = async () => {
    const c = candidates.find((x) => x.id === b.dataset.cand), name = c.maker?.display_name || t("Maker");
    b.disabled = true; b.textContent = t("Copio…");
    try { const blob = await fetch(photo(c.photo_path)).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); }); f.file = await toJpeg(blob); f.preview = URL.createObjectURL(f.file); f.remove = false; $("cr").value = t("Foto: {0}", name); showPhoto(); }
    catch (e) { toast(errText(e)); }
    b.disabled = false; b.textContent = t("Usa questa");
  }));
  showPhoto(); draw(); syncCode();
  $("save").onclick = async () => {
    keepSpeed();
    const resin = f.tech === "Resina", brand = $("b").value.trim(), model = $("m").value.trim(), code = o ? o.id : slugOf($("code").value || `${brand} ${model}`);
    const bx = parseDecimal($("x").value), by = parseDecimal($("y").value), bz = parseDecimal($("z").value);
    const flow = parseDecimal(val.speed.flow), zs = parseDecimal(val.speed.zs);
    const optInt = (s) => { s = String(s ?? "").trim(); return s ? (/^\d+$/.test(s) ? +s : NaN) : null; };
    const ints = { max: optInt(val.speed.max), zmax: optInt(val.speed.zmax), noz: optInt(val.speed.noz), ch: optInt($("ch").value) };
    const source = $("src").value.trim();
    const problem = !brand || !model ? t("Scrivi marca e modello.") : brand.length > 60 || model.length > 80 ? t("Marca o modello troppo lunghi.")
      : !o && code.length < 3 ? t("Il codice deve avere almeno 3 caratteri (lettere, numeri, trattini).") : bx == null || by == null || bz == null ? t("Inserisci le tre misure del volume in mm.")
      : [bx, by, bz].some((x) => x <= 0 || x > 2000) ? t("Misure non valide (tra 1 e 2000 mm).") : !resin && !(flow > 0) ? t("Serve il flusso medio stimato (mm³/s) per calcolare i tempi.")
      : resin && !(zs > 0) ? t("Serve la velocità verticale tipica (mm/h) per calcolare i tempi.") : Object.values(ints).some((x) => Number.isNaN(x)) ? t("Velocità e temperature vanno scritte come numeri interi.")
      : !f.mats.size ? t("Scegli almeno un materiale.") : source && !source.startsWith("https://") ? t("La fonte deve iniziare con https://") : null;
    $("err").hidden = !problem; $("err").textContent = problem || "";
    if (problem) return;
    const btn = $("save"); btn.disabled = true; btn.textContent = t("Salvo…");
    let uploaded = null;
    try {
      // 1) la foto nuova va online, 2) si salva la riga del catalogo, 3) si cancella la vecchia
      if (f.file) {
        uploaded = `models/${slugOf(o?.id || code) || "modello"}-${Date.now()}.jpg`;
        const { error } = await sb.storage.from(CATALOG_BUCKET).upload(uploaded, f.file, { contentType: "image/jpeg" });
        if (error) { uploaded = null; throw error; }
      }
      const image = uploaded || (f.remove ? null : oldImage);
      const opts = [...new Set([...(resin ? MATERIALS.RESIN : MATERIALS.FDM), ...[...f.mats]])];
      const row = { brand, model, technology: f.tech, kinematics: f.kin, build_x: bx, build_y: by, build_z: bz,
        max_speed_mm_s: resin ? null : ints.max, max_z_speed_mm_h: resin ? ints.zmax : null, est_flow_mm3s: resin ? null : flow, est_z_speed_mm_h: resin ? zs : null,
        max_nozzle_c: resin ? null : ints.noz, enclosure: f.enc, chamber_heated_c: ints.ch, multicolor: $("mc").value.trim() || null, materials: opts.filter((m) => f.mats.has(m)),
        description: $("ds").value.trim(), source_url: source || null, status: f.status, image_url: image, image_credit: image ? $("cr").value.trim() : "" };
      if (o) await q(sb.from("printer_models").update(row).eq("id", o.id));
      else await q(sb.from("printer_models").insert({ id: code, custom: false, ...row }));
      if (oldImage && oldImage !== image && !/^https?:/.test(oldImage)) await sb.storage.from(CATALOG_BUCKET).remove([oldImage]).catch(() => {});
      toast(o ? t("Catalogo aggiornato") : t("Stampante aggiunta al catalogo"));
      location.hash = back;
    } catch (e) {
      if (uploaded) await sb.storage.from(CATALOG_BUCKET).remove([uploaded]).catch(() => {});   // la foto appena caricata non deve restare orfana
      $("err").hidden = false; $("err").textContent = errText(e);
      btn.disabled = false; btn.textContent = o ? t("Salva modifiche") : t("Aggiungi al catalogo");
    }
  };
}

// ================================================================ Utenti (solo sul sito: tutti gli iscritti)
async function users(body) {
  let query = "";
  body.innerHTML = `<form class="searchbar" id="us"><input type="search" id="uq" placeholder="${T("Cerca per email o nome")}"><button class="btn">${T("Cerca")}</button></form><div id="ul">${loading()}</div>`;
  const load = async () => {
    const list = await rpc("admin_users", { p_query: query || null, p_limit: 200 });
    $("ul").innerHTML = `<p class="small muted">${T("{0} risultati (al massimo 200, dai più recenti).", list.length)}</p>
      <div class="scroll"><table class="adm-table"><thead><tr><th>${T("Nome")}</th><th>${T("Email")}</th><th>${T("Iscritto")}</th><th>${T("Ultima apertura")}</th><th>${T("Ruolo")}</th><th class="num">${T("Richieste")}</th><th>${T("Stato")}</th></tr></thead><tbody>
      ${list.map((x) => `<tr><td translate="no">${esc(x.name)}</td><td>${esc(x.email)}</td><td>${esc(fmtDay(x.created_at))}</td><td>${esc(x.last_seen ? fmtDay(x.last_seen) : "—")}</td>
        <td>${x.is_maker ? chip(T("Maker"), "dark") : chip(T("Cliente"))}</td><td class="num">${x.requests}</td><td>${x.suspended ? chip(T("Sospeso"), "bad") : ""}</td></tr>`).join("")}</tbody></table></div>`;
  };
  $("us").onsubmit = (e) => { e.preventDefault(); query = $("uq").value.trim(); load().catch((er) => errorBox($("ul"), er, load)); };
  await load();
}


// ================================================================ Pagamenti (Stripe)
export async function paymentsAdmin(body) {
  const { payCall } = await import("./order.js");
  const f = new URLSearchParams(location.hash.split("?")[1] || "").get("f") || "held";
  body.innerHTML = `<div id="ptot">${loading()}</div><div class="row quick">${[["held", "Trattenuti"], ["problems", "Da controllare"], ["all", "Tutti"]].map(([k, l]) => `<a class="chip${k === f ? " dark" : ""}" href="#/admin/pagamenti?f=${k}">${T(l)}</a>`).join("")}</div>
    <p class="small muted">${T("I soldi trattenuti vengono girati al maker da soli dopo la consegna. Qui puoi bloccare un pagamento, girarlo subito o rimborsare il cliente (anche in parte). Le contestazioni bloccano e rimborsano da sole.")}</p><div id="pl">${loading()}</div>`;
  const [tot, list] = await Promise.all([rpcOr("admin_payments_totals", {}, null), rpcOr("admin_payments_list", { p_filter: f }, [])]);
  if (tot) $("ptot").innerHTML = `<div class="tiles">${[[t("Trattenuti ora"), euro(tot.held)], [t("Girati ai maker"), euro(tot.released)], [t("Commissioni"), euro(tot.commission)], [t("Rimborsati"), euro(tot.refunded)], [t("Buoni venduti"), euro(tot.gifts)], [t("Da controllare"), tot.problems]].map(([l, x]) => `<div class="tile"><span class="small muted">${esc(l)}</span><strong>${esc(x)}</strong></div>`).join("")}</div>`;
  const kind = (k) => ({ full: t("Stampa"), deposit: t("Acconto"), balance: t("Saldo"), tip: t("Mancia"), gift: t("Buono regalo") }[k] || k);
  const st = (s) => ({ paid: t("Trattenuto"), releasing: t("In invio"), released: t("Pagato al maker"), refunding: t("In rimborso"), refunded: t("Rimborsato") }[s] || s);
  $("pl").innerHTML = !list.length ? `<p class="muted">${T("Nessun pagamento.")}</p>` : list.map((x) => `<div class="card">
    <div class="row"><strong class="grow">${esc(kind(x.kind))} · <span translate="no">${esc(x.file_name || "—")}</span></strong>${chip(esc(st(x.status)), x.status === "released" ? "green" : "")}${x.on_hold ? chip(T("Bloccato"), "dark") : ""}</div>
    <p class="small">${T("Cliente: {0} · Maker: {1}", x.payer_name || "—", x.maker_name || "—")}<br>
      ${T("Totale {0} (carta {1}, credito {2}) · al maker {3}", euro(x.amount), euro(x.card_amount), euro(x.credit_used), euro(x.maker_amount))}${x.refunded_amount > 0 ? " · " + T("rimborsati {0}", euro(x.refunded_amount)) : ""}<br>
      <span class="muted">${esc(fmtWhen(x.created_at))}${x.request_status ? " · " + T("richiesta: {0}", x.request_status) : ""}${x.release_after && x.status === "paid" ? " · " + T("si gira dal {0}", fmtWhen(x.release_after)) : ""}${!x.maker_ready && x.kind !== "gift" ? " · " + T("il maker non ha Stripe attivo") : ""}</span></p>
    ${x.last_error ? `<p class="small bad">⚠️ ${esc(x.last_error)}</p>` : ""}
    ${x.status === "paid" ? `<div class="row end">
      <button class="btn ghost small" data-hold="${esc(x.id)}" data-on="${x.on_hold ? "0" : "1"}">${x.on_hold ? T("Sblocca") : T("Blocca")}</button>
      ${x.kind !== "gift" ? `<button class="btn ghost small" data-rel="${esc(x.id)}">${T("Gira al maker ora")}</button>` : ""}
      <button class="btn small" data-ref="${esc(x.id)}" data-max="${esc(x.amount - x.refunded_amount)}">${T("Rimborsa")}</button></div>` : ""}</div>`).join("");
  const again = () => paymentsAdmin(body);
  $("pl").querySelectorAll("[data-hold]").forEach((b) => (b.onclick = () => act(b, () => rpc("admin_payment_hold", { p_id: b.dataset.hold, p_hold: b.dataset.on === "1" })).then(again)));
  $("pl").querySelectorAll("[data-rel]").forEach((b) => (b.onclick = async () => {
    if (!await confirmBox({ title: t("Girare subito i soldi al maker?"), text: t("Il trasferimento su Stripe non si può annullare."), ok: t("Gira ora") })) return;
    act(b, () => payCall({ action: "admin_release", payment_id: b.dataset.rel }), t("Fatto")).then(again);
  }));
  $("pl").querySelectorAll("[data-ref]").forEach((b) => (b.onclick = async () => {
    const max = +b.dataset.max;
    const r = await formBox({ title: t("Rimborso al cliente"), fields: [{ id: "amt", label: t("Importo (€), massimo {0}", num(max)), value: num(max), inputmode: "decimal" }], ok: t("Rimborsa") });
    if (!r) return;
    const amount = parseDecimal(r.amt);
    if (!(amount > 0 && amount <= max + 0.001)) { toast(t("Importo non valido.")); return; }
    act(b, () => payCall({ action: "admin_refund", payment_id: b.dataset.ref, amount }), t("Rimborso fatto")).then(again);
  }));
}


// ================================================================ 31 · Punti di ritiro partner e locker
export async function pickupAdmin(body) {
  const list = await rpcOr("admin_pickup_points", {}, []);
  const kinds = [["shop", t("Negozio")], ["locker", t("Locker")], ["fablab", t("FabLab")], ["other", t("Altro")]];
  body.innerHTML = `<p class="small muted">${T("Negozi, bar, FabLab o locker dove i maker lasciano i pezzi e i clienti li ritirano. Il cliente vede quelli entro 15 km dal maker.")}</p>
    <button class="btn" id="ppNew">＋ ${T("Nuovo punto")}</button>
    ${list.length ? `<div class="list">${list.map((x) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(x.name)}</strong> ${x.active ? "" : chip(T("Spento"))}<br><span class="small muted" translate="no">${esc([x.address, x.city, x.hours].filter(Boolean).join(" · "))}</span></span>
      <button class="btn ghost small" data-ed="${esc(x.id)}">${T("Modifica")}</button></div>`).join("")}</div>` : `<p class="muted">${T("Nessun punto per ora.")}</p>`}`;
  const edit = async (x) => {
    const r = await formBox({ title: x ? t("Modifica punto") : t("Nuovo punto"), fields: [
      { id: "name", label: t("Nome"), value: x?.name || "", required: true, max: 80 },
      { id: "kind", label: t("Tipo"), type: "select", value: x?.kind || "shop", options: kinds },
      { id: "address", label: t("Indirizzo"), value: x?.address || "", required: true, max: 200 },
      { id: "city", label: t("Città"), value: x?.city || "", max: 80 },
      { id: "hours", label: t("Orari (facoltativo)"), value: x?.hours || "", max: 200 },
      { id: "active", label: t("Attivo"), type: "checkbox", value: x ? x.active : true }], ok: t("Salva") });
    if (!r) return;
    let lat = x?.lat, lng = x?.lng;
    if (!x || r.address !== x.address || r.city !== x.city) {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(r.address + ", " + r.city)}`).then((q) => q.json()).catch(() => []);
      if (!res[0]) { toast(t("Indirizzo non trovato sulla mappa: controllalo.")); return; }
      lat = +res[0].lat; lng = +res[0].lon;
    }
    try {
      await rpc("admin_pickup_point_save", { p_id: x?.id || null, p_name: r.name, p_kind: r.kind, p_address: r.address, p_city: r.city, p_hours: r.hours, p_lat: lat, p_lng: lng, p_active: r.active });
      toast(t("Salvato")); pickupAdmin(body);
    } catch (e) { toast(errText(e)); }
  };
  $("ppNew").onclick = () => edit(null);
  body.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => edit(list.find((x) => x.id === b.dataset.ed))));
}

// ================================================================ 47 · Metriche
export async function metricsAdmin(body) {
  const days = +(new URLSearchParams(location.hash.split("?")[1] || "").get("d") || 30);
  const x = await rpc("admin_metrics", { p_days: days });
  body.innerHTML = `<div class="segs">${[7, 30, 90, 365].map((d) => `<a class="seg${d === days ? " on" : ""}" href="#/admin/metriche?d=${d}">${d === 365 ? T("1 anno") : T("{0} giorni", d)}</a>`).join("")}</div>
    <div class="kpis">${[["💶", t("Pagato nell'app"), euro(+x.gmv)], ["🏦", t("Commissioni"), euro(+x.fees)], ["🤝", t("Accordato fuori dall'app"), euro(+x.offapp_value)],
      ["📨", t("Richieste"), x.requests], ["✅", t("Consegnate"), x.completed], ["⏱", t("Giorni medi alla consegna"), x.avg_delivery_days != null ? num(+x.avg_delivery_days, 1) : "—"],
      ["👤", t("Nuovi utenti"), x.new_users], ["🖨", t("Nuovi maker"), x.new_makers]].map(([i, l, val]) => tile(i, l, String(val))).join("")}</div>
    <h3>${T("Città con più richieste")}</h3><div class="list">${(x.cities || []).map((c) => `<div class="mrow"><span class="grow" translate="no">${esc(c.city)}</span><strong>${c.n}</strong></div>`).join("") || `<p class="muted">${T("Nessun dato.")}</p>`}</div>`;
}

// ================================================================ 45 · Account sospetti
export async function fraudAdmin(body) {
  const [list, audit, pairs, events, integ] = await Promise.all([rpc("admin_fraud_flags"), rpc("pp_security_audit").catch((e) => [{ severity: "alta", item: t("Controllo dei permessi"), problem: errText(e) }]),
    rpc("admin_fraud_pairs").catch(() => null), rpc("admin_security_events", { p_limit: 60 }).catch(() => null), rpc("admin_integrity_summary").catch(() => null)]);
  const KIND = { not_me: "🚨 " + t("\"Non sono io\""), stl_block: "🔫 " + t("File bloccato (arma)"), integrity_fail: "📱 " + t("App o telefono modificati"), gift_fraud: "🎁 " + t("Buono sospetto"), same_network: "🔗 " + t("Stessa rete") };
  const bad = audit.filter((a) => a.severity !== "info");
  body.innerHTML = `<p class="small muted">${T("Segnali automatici degli ultimi 90 giorni: non sono prove. Guarda i pagamenti e le chat prima di sospendere qualcuno.")}</p>
    <div class="list">${list.length ? list.map((u) => `<div class="mrow"><span class="mrow-ico">⚠️</span><span class="grow"><strong translate="no">${esc(u.name || u.user_id.slice(0, 8))}</strong>
      <span class="small muted"> · ${T("iscritto il {0}", fmtDay(u.since))}</span><br><span class="small">${u.reasons.map((r) => esc(t(r))).join(" · ")}</span></span>
      <a class="btn ghost small" href="#/admin/utenti?q=${encodeURIComponent(u.user_id)}">${T("Apri")}</a></div>`).join("") : `<p class="muted">✓ ${T("Nessun account sospetto.")}</p>`}</div>
    <h3>🔐 ${T("Permessi del database")}</h3>
    ${bad.length ? `<div class="list">${bad.map((a) => `<div class="mrow"><span class="mrow-ico">${a.severity === "alta" ? "🔴" : "🟠"}</span><span class="grow"><strong translate="no">${esc(a.item)}</strong><br><span class="small">${esc(a.problem)}</span></span></div>`).join("")}</div>`
      : `<p class="good">✓ ${T("Nessun problema nei permessi del database.")}</p>`}
    <h3>🔗 ${T("Cliente e maker sulla stessa rete")}</h3>
    <p class="small muted">${T("Possibili ordini finti per cashback, inviti o recensioni. Può essere anche una famiglia o un ufficio: controlla prima di agire.")}</p>
    ${pairs == null ? `<p class="small muted">${T("Esegui 49_sicurezza_2.sql per vedere questa parte.")}</p>` : pairs.length ? `<div class="list">${pairs.map((x) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(x.customer || "?")}</strong> → <strong translate="no">${esc(x.maker || "?")}</strong>
      <br><span class="small">${T("{0} ordini · {1}", x.orders, euro(x.total))}</span></span><a class="btn ghost small" href="#/admin/utenti?q=${encodeURIComponent(x.customer_id)}">${T("Apri")}</a></div>`).join("")}</div>` : `<p class="muted">✓ ${T("Nessuna coppia sospetta.")}</p>`}
    <h3>📋 ${T("Eventi di sicurezza")}</h3>
    ${events == null ? "" : events.length ? `<div class="list">${events.map((e) => `<div class="mrow"><span class="grow"><strong>${esc(KIND[e.kind] || e.kind)}</strong> · <span translate="no">${esc(e.name || "")}</span>
      <br><span class="small muted" translate="no">${esc(e.detail)} · ${esc(fmtWhen(e.created_at))}</span></span></div>`).join("")}</div>` : `<p class="muted">✓ ${T("Nessun evento.")}</p>`}
    ${integ ? `<h3>📱 ${T("Controllo dell'app (Play Integrity)")}</h3><p class="small">${T("Ultimi 30 giorni: {0} controlli, {1} app non originali, {2} telefoni modificati.", integ.checked, integ.app_bad, integ.device_bad)}
      ${integ.required ? T("Obbligatorio: acceso.") : T("Obbligatorio: spento (solo registra). Si accende dal flag integrity_required in Funzioni.")}</p>` : ""}
    <p class="small muted">${T("Bucket pubblici: {0}", audit.filter((a) => a.severity === "info").map((a) => a.item.replace("bucket ", "")).join(", ") || "—")}</p>`;
}

// ================================================================ 46 · Assistenza
export async function supportAdmin(body) {
  const st = new URLSearchParams(location.hash.split("?")[1] || "").get("s") === "closed" ? "closed" : "open";
  const list = await rpc("admin_support_tickets", { p_status: st });
  body.innerHTML = `<div class="segs"><a class="seg${st === "open" ? " on" : ""}" href="#/admin/assistenza">${T("Da rispondere")}</a><a class="seg${st === "closed" ? " on" : ""}" href="#/admin/assistenza?s=closed">${T("Chiuse")}</a></div>
    <p class="small muted">${T("Domande che l'AI non ha risolto. Rispondi con un avviso o in chat, poi chiudi.")}</p>
    <div class="list">${list.length ? list.map((x) => `<div class="card"><strong translate="no">${esc(x.name || "")}</strong> <span class="small muted">· ${esc(fmtDay(x.created_at))}</span>
      <p translate="no">${esc(x.question)}</p>${x.ai_answer ? `<p class="small muted">${T("Risposta dell'AI")}: <span translate="no">${esc(x.ai_answer)}</span></p>` : ""}
      ${x.status === "open" ? `<button class="btn ghost small" data-close="${esc(x.id)}">${T("Chiudi")}</button>` : x.admin_note ? `<p class="small">${esc(x.admin_note)}</p>` : ""}</div>`).join("") : `<p class="muted">${T("Nessuna domanda.")}</p>`}</div>`;
  body.querySelectorAll("[data-close]").forEach((b) => (b.onclick = async () => {
    const r = await formBox({ title: t("Chiudi la domanda"), fields: [{ id: "n", label: t("Nota (facoltativa)"), max: 1000 }], ok: t("Chiudi") });
    if (!r) return;
    try { await rpc("admin_support_close", { p_id: b.dataset.close, p_note: r.n || "" }); supportAdmin(body); } catch (e) { toast(errText(e)); }
  }));
}
