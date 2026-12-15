// PrintPrompt web — migliorie 55 (SQL 55): clienti e maker, doc "quarte 100 migliorie" (gruppi 2 e 3).
// Email sugli ordini, indennizzo per i ritardi, data entro cui serve, primo pezzo da approvare, Plus, recensioni utili,
// pagamento a 30 giorni, numero d'ordine, promemoria dei ricambi, riparo o ricompro, misure a confronto, link di pagamento,
// videochiamata, suggerimenti nella ricerca, modifica dei messaggi, bozze sincronizzate, IVA OSS, spese e utile, timer
// della post-produzione, chiosco, listini riservati, voto al cliente, mercatino dell'usato, acquisto di gruppo,
// prelievi, commissioni, rimborso in credito, stampe di notte, "Condividi" verso il sito.
import {
  sb, state, t, T, esc, rpc, rpcOr, toast, errText, formBox, confirmBox, view, $, backBar, loading, empty,
  setTitle, requireAccount, myId, fmtDay, fmtDateTime, euro, num, item, chip, parseDecimal, isGuest, edge,
} from "../core.js";
import { openExternal } from "../native.js";

const page = (title, back, body) => { setTitle(title); view().innerHTML = `${backBar(title, back)}<div class="narrow">${body}</div>`; };
const pay = (body) => import("./extra51.js").then((x) => x.payEdge({ ...body, from: "web", language: document.documentElement.lang || "it" }));
const list = (rows) => `<div class="list menu">${rows.map(([h, i, a, b]) => item(h, i, t(a), b ? t(b) : "")).join("")}</div>`;
const today = () => new Date().toISOString().slice(0, 10);

// ================================================================ hub (#/altro)
export async function hub55() {
  setTitle(t("Altre funzioni"));
  const maker = !!state.maker;
  view().innerHTML = `${backBar(t("Altre funzioni"), "#/profilo")}<div class="narrow">
    <h2 class="sub">${T("Per i clienti")}</h2>${list([
      ["#/email-ordini", "✉️", "Email sugli ordini e rimborsi", "Email a ogni cambio di stato, rimborso in credito con bonus"],
      ["#/plus", "⭐", "PrintPrompt Plus", "Spedizione gratis dai maker che aderiscono, assistenza prima"],
      ["#/promemoria", "⏰", "Promemoria dei ricambi", "Ti ricordiamo quando un pezzo va cambiato"],
      ["#/riparo", "🔧", "Riparo o ricompro?", "Confronta il ricambio stampato con un oggetto nuovo"],
      ["#/quanto-grande", "📏", "Quanto è grande?", "Il pezzo accanto a una moneta, una carta e una mano"],
      ["#/pagamenti-30", "🏢", "Pagamento a 30 giorni (aziende)", "Fatture aperte e fido"],
      ["#/strumenti", "🧰", "Strumenti 3D", "Viti, ingranaggi, formine, Braille, QR in rilievo e altro"],
      ["#/traduzione", "🌍", "Correggi una traduzione", "Segnala una frase tradotta male"],
      ["#/pulsante", "🖨️", "Pulsante \"Stampalo con PrintPrompt\"", "Per designer e blog"],
    ])}
    ${maker ? `<h2 class="sub">${T("Per i maker")}</h2>${list([
      ["#/maker/prelievi", "🏦", "Prelievi e commissioni", "Ritira i guadagni quando vuoi, anche in pochi minuti"],
      ["#/maker/link-pagamento", "🔗", "Link di pagamento", "Per i tuoi clienti che non usano PrintPrompt"],
      ["#/maker/spese", "🧾", "Spese e utile del mese", "Entrate meno spese, tempo di lavoro a mano"],
      ["#/maker/opzioni55", "⚙️", "Consulenza, lavoro a mano, spedizione Plus", ""],
      ["#/maker/listini", "🏷️", "Listini riservati alle aziende", "Sconto applicato da solo ai loro ordini"],
      ["#/maker/oss", "🇪🇺", "IVA OSS (vendite nell'UE)", "Per i professionisti che spediscono all'estero"],
      ["#/chiosco", "🖥️", "Modalità chiosco", "Un tablet al bancone per chi passa"],
      ["#/notte", "🌙", "Stampe lunghe di notte", "Quando la corrente costa meno"],
      ["#/mercatino", "♻️", "Mercatino dell'usato tra maker", ""],
      ["#/acquisti-gruppo", "📦", "Acquisto di gruppo del filamento", ""],
      ["#/maker/google", "⭐", "Recensioni su Google", "Link alla tua scheda dopo le consegne andate bene"],
    ])}` : ""}
    ${state.me?.is_admin ? `<h2 class="sub">Admin</h2>${list([["#/admin/aziende", "🏢", "Admin: aziende a 30 giorni e aliquote IVA", ""], ["#/admin/crescita", "📈", "Admin: crescita e qualità", "Iscritti, clienti che tornano, zone senza maker, AI, traduzioni"]])}` : ""}</div>`;
}

// ================================================================ 23, 65 · email e rimborsi (#/email-ordini)
export async function prefsPage() {
  if (requireAccount()) return;
  const p = await rpcOr("email_prefs55", {}, {});
  page(t("Email sugli ordini e rimborsi"), "#/altro", `<div class="card">
      <label class="check"><input type="checkbox" id="em"${p.email_status !== false ? " checked" : ""}> ✉️ ${T("Mandami un'email a ogni cambio di stato")}</label>
      <p class="small muted">${T("Offerta ricevuta, ordine confermato, in stampa, pronto o spedito, consegnato: utile se non apri spesso l'app.")}</p></div>
    <div class="card"><label class="check"><input type="checkbox" id="rc"${p.refund_credit ? " checked" : ""}> 🎁 ${T("Rimborsi in credito PrintPrompt con il {0}% in più", p.refund_bonus || 0)}</label>
      <p class="small muted">${T("Se un ordine viene rimborsato, invece dei soldi sulla carta ricevi credito da usare per le prossime stampe, con un bonus. Il credito non si può cambiare in soldi.")}</p></div>`);
  const save = (k, el) => rpc("email_prefs_set55", { p_email: k === "em" ? el.checked : null, p_refund_credit: k === "rc" ? el.checked : null })
    .then(() => toast(t("Salvato"))).catch((e) => { el.checked = !el.checked; toast(errText(e)); });
  $("em").onchange = (e) => save("em", e.target);
  $("rc").onchange = (e) => save("rc", e.target);
}

// ================================================================ 27 · Plus (#/plus)
export async function plusPage() {
  if (requireAccount()) return;
  const sid = new URLSearchParams(location.hash.split("?")[1] || "").get("session");
  if (sid) { await pay({ action: "plus_confirm", session_id: sid }).catch(() => {}); history.replaceState(null, "", "#/plus"); }
  const x = await rpcOr("plus_info55", {}, {});
  page("PrintPrompt Plus", "#/altro", `<div class="card"><h3>⭐ PrintPrompt Plus</h3>
      <ul><li>${T("Spedizione gratis dai maker che aderiscono (segno 🚚 Plus sul profilo)")}</li><li>${T("Assistenza prima degli altri")}</li><li>${T("Segno Plus nelle tue richieste")}</li></ul>
      ${x.active ? `<p>✅ ${T("Attivo fino al {0}", fmtDay(x.until))}</p><button class="btn ghost" id="pc">${x.cancel ? T("Riattiva il rinnovo") : T("Disdici (resta attivo fino alla scadenza)")}</button>`
        : x.enabled && x.price ? `<p><strong>${euro(x.price)}</strong> ${T("al mese, disdici quando vuoi")}</p><button class="btn" id="ps">${T("Attiva Plus")}</button>`
        : `<p class="muted">${T("Plus arriva presto.")}</p>`}</div>`);
  $("ps")?.addEventListener("click", async (e) => { e.target.disabled = true; try { openExternal((await pay({ action: "plus_subscribe" })).url); } catch (err) { toast(errText(err)); e.target.disabled = false; } });
  $("pc")?.addEventListener("click", async () => { try { await pay({ action: x.cancel ? "plus_resume" : "plus_cancel" }); toast(t("Fatto")); plusPage(); } catch (e) { toast(errText(e)); } });
}

// ================================================================ 34 · promemoria dei ricambi (#/promemoria)
export async function remindersPage() {
  if (requireAccount()) return;
  const { data } = await sb.from("part_reminders").select("*").eq("user_id", myId()).order("next_on");
  page(t("Promemoria dei ricambi"), "#/altro", `<p class="muted">${T("Guarnizioni, filtri, ganci: ti avvisiamo quando è ora di ristamparli.")}</p>
    <div class="list">${(data || []).map((r) => `<div class="mrow"><span class="mrow-ico">⏰</span><span class="grow"><strong translate="no">${esc(r.title)}</strong><br>
      <span class="small muted">${T("Prossimo: {0} · ogni {1} mesi", fmtDay(r.next_on), r.every_months)}</span></span>
      ${r.request_id ? `<a class="btn ghost small" href="#/chat/${esc(r.request_id)}">${T("Ristampa")}</a>` : ""}<button class="btn ghost small" data-del="${esc(r.id)}">✕</button></div>`).join("")
      || empty("⏰", t("Nessun promemoria"), t("Lo aggiungi da una richiesta consegnata o qui sotto."))}</div>
    <button class="btn" id="add">${T("Aggiungi un promemoria")}</button>`);
  $("add").onclick = () => addReminder(null, "").then((ok) => ok && remindersPage());
  view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { await sb.from("part_reminders").delete().eq("id", b.dataset.del); remindersPage(); }));
}
async function addReminder(requestId, title) {
  const r = await formBox({ title: t("Promemoria del ricambio"), fields: [
    { id: "t", label: t("Cosa va cambiato"), value: title, max: 80, required: true },
    { id: "m", label: t("Ogni quanti mesi"), type: "number", value: 6, min: 1, maxv: 60 },
  ] });
  if (!r) return false;
  const months = Math.max(1, Math.min(60, Math.round(r.m || 6)));
  const next = new Date(); next.setMonth(next.getMonth() + months);
  const { error } = await sb.from("part_reminders").insert({ title: r.t, every_months: months, next_on: next.toISOString().slice(0, 10), request_id: requestId });
  if (error) { toast(errText(error)); return false; }
  toast(t("Ti avviseremo il {0}", fmtDay(next.toISOString().slice(0, 10)))); return true;
}

// ================================================================ 35 · riparo o ricompro (#/riparo)
export async function repairPage() {
  page(t("Riparo o ricompro?"), "#/altro", `<p class="muted">${T("Confronta il ricambio stampato con un oggetto nuovo: soldi e rifiuti risparmiati.")}</p>
    <div class="card"><label>${T("Prezzo del ricambio stampato (€)")}<input id="a" inputmode="decimal" value="8"></label>
      <label>${T("Prezzo dell'oggetto nuovo (€)")}<input id="b" inputmode="decimal" value="120"></label>
      <label>${T("Peso dell'oggetto nuovo (kg, circa)")}<input id="w" inputmode="decimal" value="5"></label>
      <label>${T("Anni che ha già")}<input id="y" inputmode="decimal" value="4"></label></div><div id="out"></div>`);
  const calc = () => {
    const a = parseDecimal($("a").value) || 0, b = parseDecimal($("b").value) || 0, w = parseDecimal($("w").value) || 0, y = parseDecimal($("y").value) || 0;
    const save = b - a, ok = a > 0 && b > 0 && a < b * 0.5 && y < 12;
    $("out").innerHTML = a > 0 && b > 0 ? `<div class="card ${ok ? "" : "warn"}"><h3>${ok ? "🔧 " + T("Conviene riparare") : "🛒 " + T("Valuta l'oggetto nuovo")}</h3>
      <p>${T("Risparmi {0}", euro(Math.max(0, save)))} · ${T("Eviti circa {0} kg di rifiuti e {1} kg di CO₂", num(w, 1), num(w * 6, 0))}</p>
      <p class="small muted">${ok ? T("Il ricambio costa meno della metà del nuovo.") : y >= 12 ? T("L'oggetto è vecchio: altri pezzi potrebbero rompersi presto.") : T("Il ricambio costa quasi quanto il nuovo.")}</p>
      ${ok ? `<a class="btn" href="#/">${T("Trova un maker")}</a>` : ""}</div>` : "";
  };
  view().querySelectorAll("input").forEach((i) => (i.oninput = calc));
  calc();
}

// ================================================================ 36 · misure a confronto (#/quanto-grande)
const REFS = [["🪙", "Moneta da 2 €", 25.75, 25.75], ["💳", "Carta di credito", 85.6, 54], ["✋", "Mano", 185, 85]];
export function sizeSvg(x, y, z) {
  const w = Math.max(x || 0, 1), h = Math.max(z || y || 0, 1), maxH = Math.max(h, 185);
  const k = 160 / maxH, gap = 14;
  let cx = 10;
  const parts = [[null, t("Il pezzo"), w, h], ...REFS.map(([i, n, a, b]) => [i, t(n), a, b])].map(([icon, name, a, b], idx) => {
    const W = a * k, H = b * k, s = `<g><rect x="${cx}" y="${170 - H}" width="${W}" height="${H}" rx="${idx === 1 ? W / 2 : 4}" fill="${idx ? "#cfd8e3" : "#2f6fdb"}" opacity="${idx ? 0.8 : 1}"/>
      <text x="${cx + W / 2}" y="188" font-size="10" text-anchor="middle">${esc(name)}</text></g>`;
    cx += W + gap; return s;
  }).join("");
  return `<svg viewBox="0 0 ${cx} 196" style="width:100%;max-width:${Math.min(560, cx * 1.6)}px" role="img" aria-label="${T("Il pezzo accanto a oggetti noti")}">${parts}</svg>
    <p class="small muted">${T("Pezzo: {0} × {1} × {2} mm", num(x, 0), num(y, 0), num(z, 0))}</p>`;
}
export async function sizePage() {
  page(t("Quanto è grande?"), "#/altro", `<div class="card row wrap"><label class="grow">X (mm)<input id="sx" inputmode="decimal" value="60"></label>
    <label class="grow">Y (mm)<input id="sy" inputmode="decimal" value="40"></label><label class="grow">Z (mm)<input id="sz" inputmode="decimal" value="30"></label></div><div class="card" id="svg"></div>`);
  const draw = () => { $("svg").innerHTML = sizeSvg(parseDecimal($("sx").value), parseDecimal($("sy").value), parseDecimal($("sz").value)); };
  view().querySelectorAll("input").forEach((i) => (i.oninput = draw));
  draw();
}

// ================================================================ 37 · link di pagamento (#/maker/link-pagamento e #/paga/<codice>)
export async function payLinksPage() {
  if (requireAccount()) return;
  const { data } = await sb.from("pay_links").select("*").eq("maker_id", myId()).order("created_at", { ascending: false }).limit(50);
  const st = { open: t("Da pagare"), paid: t("Pagato, in attesa di conferma"), received: t("Ricevuto"), cancelled: t("Annullato") };
  page(t("Link di pagamento"), "#/altro", `<p class="muted">${T("Per un tuo cliente che non usa PrintPrompt: paga con carta e i soldi ti arrivano quando conferma di aver ricevuto il pezzo (o dopo 14 giorni), meno la commissione.")}</p>
    <button class="btn" id="new">${T("Nuovo link")}</button>
    <div class="list">${(data || []).map((l) => `<div class="mrow"><span class="grow"><strong>${euro(l.amount)}</strong> · <span translate="no">${esc(l.description)}</span><br>
      <span class="small muted">${esc(st[l.status] || l.status)} · ${esc(fmtDay(l.created_at))}${l.buyer_name ? ` · <span translate="no">${esc(l.buyer_name)}</span>` : ""}</span></span>
      ${l.status === "open" ? `<button class="btn ghost small" data-copy="${esc(l.token)}">${T("Copia")}</button><button class="btn ghost small" data-x="${esc(l.id)}">✕</button>` : ""}</div>`).join("")}</div>`);
  const url = (tk) => location.origin + location.pathname + "#/paga/" + tk;
  $("new").onclick = async () => {
    const r = await formBox({ title: t("Nuovo link"), fields: [
      { id: "a", label: t("Importo (€)"), required: true }, { id: "d", label: t("Per cosa"), max: 200, required: true },
      { id: "b", label: t("Nome del cliente (facoltativo)"), max: 80 }] });
    if (!r) return;
    try { const tk = await rpc("pay_link_create55", { p_amount: parseDecimal(r.a), p_description: r.d, p_buyer: r.b || "" }); await navigator.clipboard?.writeText(url(tk)).catch(() => {}); toast(t("Link copiato: mandalo al cliente")); payLinksPage(); }
    catch (e) { toast(errText(e)); }
  };
  view().querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => navigator.clipboard?.writeText(url(b.dataset.copy)).then(() => toast(t("Copiato")))));
  view().querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => rpc("pay_link_cancel55", { p_id: b.dataset.x }).then(payLinksPage).catch((e) => toast(errText(e)))));
}
export async function payPublic(token) {
  setTitle(t("Pagamento"));
  view().innerHTML = `<div class="narrow" id="pl">${loading()}</div>`;
  let l;
  try { l = await edge("payments", { action: "link_info", token }); } catch (e) { $("pl").innerHTML = empty("⚠️", t("Link non valido"), errText(e)); return; }
  const back = new URLSearchParams(location.hash.split("?")[1] || "").get("session");
  $("pl").innerHTML = `<div class="card"><h2>${euro(l.amount)}</h2><p translate="no">${esc(l.description)}</p>
    <p class="small muted">${T("Da pagare a:")} <strong translate="no">${esc(l.maker)}</strong>${l.city ? ` · <span translate="no">${esc(l.city)}</span>` : ""}</p>
    ${l.status === "open" ? `<button class="btn" id="go">${T("Paga con carta")}</button><p class="small muted">${T("Pagamento sicuro con Stripe. PrintPrompt tiene i soldi finché confermi di aver ricevuto il pezzo (al massimo 14 giorni).")}</p>`
      : l.status === "paid" ? `<p>✅ ${T("Pagato. Quando ricevi il pezzo, confermalo qui: il maker riceverà i soldi.")}</p><button class="btn" id="ok">${T("Ho ricevuto il pezzo")}</button>`
      : `<p>${l.status === "received" ? "✅ " + T("Tutto concluso, grazie!") : T("Questo link non è più attivo.")}</p>`}
    ${back && l.status === "open" ? `<p class="small">${T("Il pagamento è in verifica: ricarica la pagina tra poco.")}</p>` : ""}</div>`;
  $("go")?.addEventListener("click", async (e) => { e.target.disabled = true; try { location.href = (await edge("payments", { action: "link_pay", token, language: document.documentElement.lang || "it" })).url; } catch (err) { toast(errText(err)); e.target.disabled = false; } });
  $("ok")?.addEventListener("click", async () => { try { await edge("payments", { action: "link_confirm", token }); payPublic(token); } catch (e) { toast(errText(e)); } });
}

// ================================================================ 31 · pagamento a 30 giorni (#/pagamenti-30)
export async function net30Page() {
  if (requireAccount()) return;
  if (new URLSearchParams(location.hash.split("?")[1] || "").get("session")) { toast(t("Pagamento ricevuto, grazie")); history.replaceState(null, "", "#/pagamenti-30"); }
  const x = await rpcOr("my_net30_55", {}, null);
  page(t("Pagamento a 30 giorni"), "#/altro", !x || !(+x.limit > 0) ? `<p>${T("Le aziende verificate possono confermare gli ordini senza carta e pagare la fattura entro 30 giorni. Chiedilo all'assistenza indicando ragione sociale e P.IVA.")}</p><a class="btn" href="#/aiuto">${T("Scrivi all'assistenza")}</a>`
    : `<div class="card"><p>${T("Fido: {0} · da pagare: {1}", euro(x.limit), euro(x.open))}</p></div>
      <div class="list">${(x.invoices || []).map((i) => `<div class="mrow"><span class="grow"><strong>${euro(i.amount)}</strong>${i.po ? ` · ${T("Ordine")} <span translate="no">${esc(i.po)}</span>` : ""}<br>
        <span class="small ${!i.paid_at && i.due < today() ? "bad" : "muted"}">${i.paid_at ? T("Pagata il {0}", fmtDay(i.paid_at)) : T("Scade il {0}", fmtDay(i.due))}</span></span>
        ${i.paid_at ? "" : `<button class="btn small" data-pay="${esc(i.id)}">${T("Paga")}</button>`}</div>`).join("") || empty("🧾", t("Nessuna fattura"))}</div>`);
  view().querySelectorAll("[data-pay]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { const r = await pay({ action: "net30_pay", payment_id: b.dataset.pay }); if (r.url) openExternal(r.url); else net30Page(); } catch (e) { toast(errText(e)); b.disabled = false; } }));
}
export async function adminNet30() {
  if (!state.me?.is_admin) return page("Admin", "#/altro", empty("🔒", t("Solo per amministratori")));
  const [rows, { data: vat }] = await Promise.all([rpcOr("admin_net30_list55", {}, []), sb.from("vat_rates").select("*").order("country")]);
  page("Admin: aziende e IVA", "#/altro", `<h2 class="sub">${T("Aziende a 30 giorni")}</h2>
    <p class="small muted">${T("Per dare un fido apri il profilo dell'azienda nell'admin e copia il suo id qui.")}</p><button class="btn" id="add">${T("Imposta un fido")}</button>
    <div class="list">${rows.map((r) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(r.name)}</strong><br><span class="small">${T("Fido {0} · aperto {1}", euro(r.net30_limit), euro(r.open))}${+r.overdue > 0 ? ` · <span class="bad">${T("scaduto {0}", euro(r.overdue))}</span>` : ""}</span></span></div>`).join("")}</div>
    <h2 class="sub">${T("Aliquote IVA ordinarie (OSS)")}</h2><div class="list">${(vat || []).map((v) => `<div class="mrow"><span class="grow">${esc(v.country)} · ${esc(v.name)}</span><button class="btn ghost small" data-c="${esc(v.country)}" data-r="${esc(v.rate)}">${num(v.rate, 1)}%</button></div>`).join("")}</div>`);
  $("add").onclick = async () => {
    const r = await formBox({ title: t("Imposta un fido"), fields: [{ id: "u", label: "ID utente", required: true }, { id: "l", label: t("Fido (€), 0 per togliere"), required: true }] });
    if (r) rpc("admin_net30_set55", { p_user: r.u, p_limit: parseDecimal(r.l) || 0 }).then(adminNet30).catch((e) => toast(errText(e)));
  };
  view().querySelectorAll("[data-c]").forEach((b) => (b.onclick = async () => {
    const r = await formBox({ title: b.dataset.c, fields: [{ id: "r", label: t("Aliquota %"), value: b.dataset.r }] });
    if (r) rpc("admin_vat_rate_set55", { p_country: b.dataset.c, p_rate: parseDecimal(r.r) }).then(adminNet30).catch((e) => toast(errText(e)));
  }));
}

// ================================================================ 61, 62, 63, 64 · prelievi e commissioni (#/maker/prelievi)
export async function payoutsPage() {
  if (requireAccount()) return;
  page(t("Prelievi e commissioni"), "#/altro", `<div id="po">${loading()}</div>`);
  const [info, fee] = await Promise.all([pay({ action: "payout_info" }).catch((e) => ({ error: errText(e) })), rpcOr("my_fee55", {}, null)]);
  $("po").innerHTML = `${fee ? `<div class="card"><h3>${T("Le tue commissioni")}</h3><p>${T("Stampe: {0}% · file digitali: {1}% · piccole serie: {2}%", num(fee.print * 100, 0), num(fee.digital * 100, 0), num(Math.min(fee.series, fee.print) * 100, 0))}</p></div>` : ""}
    ${info.error ? `<p class="muted">${esc(info.error)}</p>` : `<div class="card"><h3>🏦 ${T("Saldo su Stripe")}</h3>
      <p>${T("Disponibile: {0} · in arrivo: {1}", euro(info.available), euro(info.pending))}</p>
      <label class="check"><input type="checkbox" id="man"${info.mode === "manual" ? " checked" : ""}> ${T("Lascia i soldi nel saldo e li prelevo io quando voglio")}</label>
      ${info.mode === "manual" ? `<div class="row wrap"><button class="btn" id="std"${info.available >= 1 ? "" : " disabled"}>${T("Preleva {0} (1-2 giorni)", euro(info.available))}</button>
        <button class="btn ghost" id="ins"${info.instant >= 1 ? "" : " disabled"}>⚡ ${T("Preleva subito {0}", euro(info.instant))}</button></div>
        <p class="small muted">${T("Il prelievo istantaneo arriva in pochi minuti su una carta di debito collegata a Stripe; Stripe trattiene circa l'1%. Non tutte le banche lo permettono.")}</p>` : ""}</div>`}`;
  $("man")?.addEventListener("change", async (e) => { try { await pay({ action: "payout_mode", mode: e.target.checked ? "manual" : "auto" }); payoutsPage(); } catch (err) { e.target.checked = !e.target.checked; toast(errText(err)); } });
  const now = async (method) => { try { const r = await pay({ action: "payout_now", method }); toast(t("Prelievo di {0} partito", euro(r.amount))); payoutsPage(); } catch (e) { toast(errText(e)); } };
  $("std")?.addEventListener("click", () => now("standard"));
  $("ins")?.addEventListener("click", () => now("instant"));
}

// ================================================================ 49, 50 · spese, utile, lavoro a mano (#/maker/spese)
const CATS = [["filamento", "Filamento"], ["ricambi", "Ricambi"], ["corrente", "Corrente"], ["spedizioni", "Spedizioni"], ["attrezzi", "Attrezzi"], ["altro", "Altro"]];
export async function expensesPage(month) {
  if (requireAccount()) return;
  const m = month || today().slice(0, 7);
  const m0 = m + "-01", m1 = new Date(new Date(m0).setMonth(new Date(m0).getMonth() + 1)).toISOString().slice(0, 10);
  const [sum, { data: rows }] = await Promise.all([rpcOr("maker_month55", { p_month: m0 }, {}), sb.from("maker_expenses").select("*").eq("maker_id", myId()).gte("day", m0).lt("day", m1).order("day", { ascending: false })]);
  const shift = (d) => { const x = new Date(m0); x.setMonth(x.getMonth() + d); return x.toISOString().slice(0, 7); };
  page(t("Spese e utile del mese"), "#/altro", `<div class="row"><button class="btn ghost small" id="pv">‹</button><h2 class="grow center">${esc(new Date(m0 + "T12:00").toLocaleDateString(undefined, { month: "long", year: "numeric" }))}</h2><button class="btn ghost small" id="nx">›</button></div>
    <div class="card"><p>${T("Entrate (girate da PrintPrompt): {0}", euro(sum.income || 0))}<br>${T("Spese: {0}", euro(sum.expenses || 0))}</p>
      <h3>${T("Utile: {0}", euro((sum.income || 0) - (sum.expenses || 0)))}</h3>${sum.labor_min ? `<p class="small muted">${T("Lavoro a mano cronometrato: {0} min", sum.labor_min)}</p>` : ""}
      <p class="small muted">${T("Le entrate fuori da PrintPrompt non sono contate. Per le tasse vale quello che dice il tuo commercialista.")}</p></div>
    <button class="btn" id="add">${T("Aggiungi una spesa")}</button><p class="small muted">${T("Nell'app Android puoi fotografare lo scontrino: l'importo si legge da solo.")}</p>
    <div class="list">${(rows || []).map((r) => `<div class="mrow"><span class="grow"><strong>${euro(r.amount)}</strong> · ${esc(t(CATS.find((c) => c[0] === r.category)?.[1] || r.category))}<br><span class="small muted">${esc(fmtDay(r.day))}${r.note ? ` · <span translate="no">${esc(r.note)}</span>` : ""}</span></span><button class="btn ghost small" data-del="${esc(r.id)}">✕</button></div>`).join("")}</div>`);
  $("pv").onclick = () => expensesPage(shift(-1));
  $("nx").onclick = () => expensesPage(shift(1));
  $("add").onclick = async () => {
    const r = await formBox({ title: t("Aggiungi una spesa"), fields: [{ id: "a", label: t("Importo (€)"), required: true },
      { id: "c", label: t("Tipo"), type: "select", options: CATS.map(([v, l]) => [v, t(l)]), value: "filamento" },
      { id: "d", label: t("Data"), type: "date", value: today() }, { id: "n", label: t("Nota"), max: 120 }] });
    if (!r) return;
    const { error } = await sb.from("maker_expenses").insert({ amount: parseDecimal(r.a), category: r.c, day: r.d || today(), note: r.n || "" });
    if (error) toast(errText(error)); else expensesPage(m);
  };
  view().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { await sb.from("maker_expenses").delete().eq("id", b.dataset.del); expensesPage(m); }));
}

// ================================================================ 27, 38, 50 · opzioni del maker (#/maker/opzioni55)
export async function makerOptions55() {
  if (requireAccount()) return;
  const { data: m } = await sb.from("makers").select("plus_free_ship, consult_price, labor_rate").eq("id", myId()).maybeSingle();
  if (!m) return page(t("Opzioni"), "#/altro", empty("🙂", t("Solo per i maker")));
  page(t("Opzioni"), "#/altro", `<div class="card"><label class="check"><input type="checkbox" id="ps"${m.plus_free_ship ? " checked" : ""}> 🚚 ${T("Spedizione gratis ai clienti Plus")}</label>
      <p class="small muted">${T("I clienti Plus ti trovano più facilmente; la spedizione la togli tu dall'offerta.")}</p></div>
    <div class="card"><label>${T("Prezzo della videochiamata di consulenza (15 min, €)")}<input id="cp" inputmode="decimal" value="${m.consult_price != null ? esc(num(m.consult_price)) : ""}" placeholder="${T("Vuoto = non la offro")}"></label>
      <label>${T("Quanto chiedi all'ora per il lavoro a mano (€)")}<input id="lr" inputmode="decimal" value="${m.labor_rate != null ? esc(num(m.labor_rate)) : ""}"></label>
      <button class="btn" id="sv">${T("Salva")}</button></div>`);
  $("ps").onchange = (e) => rpc("maker_plus_ship_set55", { p_on: e.target.checked }).then(() => toast(t("Salvato"))).catch((err) => toast(errText(err)));
  $("sv").onclick = async () => {
    const { error } = await sb.from("makers").update({ consult_price: $("cp").value.trim() ? parseDecimal($("cp").value) : null, labor_rate: $("lr").value.trim() ? parseDecimal($("lr").value) : null }).eq("id", myId());
    toast(error ? errText(error) : t("Salvato"));
  };
}

// ================================================================ 53 · listini riservati (#/maker/listini)
export async function priceListsPage() {
  if (requireAccount()) return;
  const rows = await rpcOr("my_price_lists55", {}, []);
  page(t("Listini riservati alle aziende"), "#/altro", `<p class="muted">${T("Uno sconto fisso per un cliente: quando gli fai un prezzo, lo sconto si applica da solo e compare in chat. Lo aggiungi dalla pagina di una sua richiesta (menu del maker).")}</p>
    <div class="list">${rows.map((r) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(r.name)}</strong> · −${r.discount_pct}%${r.note ? `<br><span class="small muted" translate="no">${esc(r.note)}</span>` : ""}</span></div>`).join("") || empty("🏷️", t("Nessun listino"))}</div>`);
}

// ================================================================ 48 · IVA OSS (#/maker/oss)
export async function ossPage(y, q) {
  if (requireAccount()) return;
  const now = new Date(), year = +y || now.getFullYear(), quarter = +q || Math.floor(now.getMonth() / 3) + 1;
  const rows = await rpcOr("maker_oss55", { p_year: year, p_quarter: quarter }, []);
  page(t("IVA OSS (vendite nell'UE)"), "#/altro", `<p class="muted">${T("Se sei un professionista e vendi a privati in altri paesi UE oltre 10.000 € l'anno, l'IVA è quella del paese del cliente e si dichiara ogni trimestre con lo sportello OSS. Qui trovi le vendite spedite all'estero divise per paese, con l'IVA scorporata all'aliquota ordinaria.")}</p>
    <div class="row"><select id="yq">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const d = new Date(now.getFullYear(), now.getMonth() - i * 3, 1), yy = d.getFullYear(), qq = Math.floor(d.getMonth() / 3) + 1; return `<option value="${yy}-${qq}"${yy === year && qq === quarter ? " selected" : ""}>${qq}° ${T("trimestre")} ${yy}</option>`; }).join("")}</select></div>
    <table class="table"><tr><th>${T("Paese")}</th><th>${T("Ordini")}</th><th>${T("Incassato")}</th><th>${T("IVA")}</th></tr>
      ${rows.map((r) => `<tr><td>${esc(r.name)} (${num(r.rate, 1)}%)</td><td>${r.orders}</td><td>${euro(r.gross)}</td><td>${euro(r.vat)}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">${T("Nessuna vendita all'estero in questo trimestre.")}</td></tr>`}</table>
    <p class="small muted">${T("Le aliquote ridotte e il controllo finale li fa il commercialista.")}</p>`);
  $("yq").onchange = (e) => { const [a, b] = e.target.value.split("-"); ossPage(a, b); };
}

// ================================================================ 52 · chiosco (#/chiosco)
export async function kioskPage() {
  if (requireAccount()) return;
  if (!state.maker) return page(t("Modalità chiosco"), "#/altro", empty("🙂", t("Solo per i maker")));
  const { data: rows } = await sb.from("kiosk_requests").select("*").eq("maker_id", myId()).order("created_at", { ascending: false }).limit(30);
  page(t("Modalità chiosco"), "#/altro", `<p class="muted">${T("Apri questa pagina sul tablet del bancone e tocca \"Avvia\": chi passa lascia nome, contatto e file, e tu lo ritrovi qui.")}</p>
    <button class="btn" id="go">${T("Avvia il chiosco")}</button>
    <div class="list">${(rows || []).map((r) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(r.name)}</strong> · <span translate="no">${esc(r.contact)}</span><br>
      <span class="small muted">${esc(fmtDateTime(r.created_at))}${r.file_name ? ` · <span translate="no">${esc(r.file_name)}</span>` : ""}${r.notes ? ` · <span translate="no">${esc(r.notes.slice(0, 80))}</span>` : ""}</span></span>
      ${r.file_path ? `<button class="btn ghost small" data-dl="${esc(r.file_path)}" data-n="${esc(r.file_name || "file")}">📥</button>` : ""}
      ${r.status === "new" ? `<button class="btn ghost small" data-done="${esc(r.id)}">✓</button>` : ""}</div>`).join("") || empty("🖥️", t("Ancora nessuno dal chiosco"))}</div>`);
  view().querySelectorAll("[data-dl]").forEach((b) => (b.onclick = async () => { const { data } = await sb.storage.from("request-files").createSignedUrl(b.dataset.dl, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); }));
  view().querySelectorAll("[data-done]").forEach((b) => (b.onclick = async () => { await sb.from("kiosk_requests").update({ status: "done" }).eq("id", b.dataset.done); kioskPage(); }));
  $("go").onclick = () => kioskRun();
}
function kioskRun() {
  document.documentElement.requestFullscreen?.().catch(() => {});
  const draw = () => {
    view().innerHTML = `<div class="narrow" style="font-size:1.2em"><h1 class="center">🖨️ ${T("Vuoi stampare qualcosa?")}</h1>
      <p class="center muted">${T("Lascia il tuo file e un contatto: ti mandiamo il preventivo.")}</p>
      <form id="kf" class="card"><label>${T("Nome")}<input id="kn" required maxlength="80"></label><label>${T("Telefono o email")}<input id="kc" required maxlength="120"></label>
        <label>${T("Cosa ti serve")}<textarea id="kt" maxlength="1000" rows="3"></textarea></label><label>${T("File (STL, 3MF, foto)")}<input id="kfile" type="file" accept=".stl,.3mf,.obj,.step,.stp,image/*"></label>
        <label class="check"><input type="checkbox" required> ${T("Accetto che il laboratorio usi questi dati solo per il preventivo")}</label>
        <button class="btn">${T("Invia")}</button></form><p class="center small"><button class="btn ghost small" id="kx">${T("Esci dal chiosco")}</button></p></div>`;
    $("kx").onclick = async () => { if (await confirmBox({ title: t("Esci dal chiosco?") })) { document.exitFullscreen?.().catch(() => {}); kioskPage(); } };
    $("kf").onsubmit = async (ev) => {
      ev.preventDefault();
      const f = $("kfile").files[0];
      if (f && f.size > 50 * 1048576) return toast(t("File troppo grande (massimo 50 MB)."));
      try {
        let path = null;
        if (f) {
          const ext = (f.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
          path = `${myId()}/kiosk/${crypto.randomUUID()}${ext ? "." + ext : ""}`;
          const { error } = await sb.storage.from("request-files").upload(path, f, { contentType: f.type || "application/octet-stream" });
          if (error) throw error;
        }
        const { error } = await sb.from("kiosk_requests").insert({ name: $("kn").value.trim(), contact: $("kc").value.trim(), notes: $("kt").value.trim(), file_path: path, file_name: f?.name?.slice(0, 120) || null });
        if (error) throw error;
        view().innerHTML = `<div class="narrow center"><h1>✅ ${T("Grazie!")}</h1><p>${T("Ti contattiamo presto con il preventivo.")}</p></div>`;
        setTimeout(draw, 5000);
      } catch (e) { toast(errText(e)); }
    };
  };
  draw();
}

// ================================================================ 55 · stampe di notte (#/notte)
// Fasce ARERA: F1 lun-ven 8-19; F2 lun-ven 7-8 e 19-23, sabato 7-23; F3 notte 23-7, domenica e festivi.
export function nightTip(hours, now = new Date()) {
  if (!(hours >= 3)) return "";
  const d = now.getDay(), h = now.getHours();
  const f1 = d >= 1 && d <= 5 && h >= 8 && h < 19;
  if (!f1) return "";
  const start = new Date(now); start.setHours(h < 19 ? 19 : 23, 0, 0, 0);
  const evening = new Date(now); evening.setHours(23, 0, 0, 0);
  return t("🌙 Stampa lunga: se la fai partire alle {0} paghi la corrente in fascia F2/F3 (fino al 20-30% in meno con una tariffa a fasce).", (hours <= 8 ? evening : start).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }));
}
export async function nightPage() {
  page(t("Stampe lunghe di notte"), "#/altro", `<p class="muted">${T("Con una tariffa della luce a fasce, la notte (23-7), le domeniche e i festivi (fascia F3) costano meno. Le stampe lunghe conviene farle partire la sera.")}</p>
    <div class="card"><label>${T("Durata della stampa (ore)")}<input id="h" inputmode="decimal" value="10"></label><p id="tip"></p></div>`);
  const draw = () => { const h = parseDecimal($("h").value) || 0; $("tip").textContent = nightTip(h) || (h >= 3 ? t("Adesso sei già in una fascia economica: puoi farla partire.") : t("Per le stampe brevi non fa differenza.")); };
  $("h").oninput = draw; draw();
}

// ================================================================ 59 · mercatino dell'usato (#/mercatino)
export async function usedPage() {
  if (requireAccount()) return;
  if (!state.maker) return page(t("Mercatino dell'usato tra maker"), "#/altro", empty("🙂", t("Solo per i maker")));
  const { data } = await sb.from("used_listings").select("*, makers(display_name)").eq("status", "open").order("created_at", { ascending: false }).limit(60);
  page(t("Mercatino dell'usato tra maker"), "#/altro", `<p class="muted">${T("Stampanti, piatti e ricambi usati tra maker. Vi accordate voi su pagamento e consegna: incontratevi in un luogo pubblico e controllate prima di pagare.")}</p>
    <button class="btn" id="add">${T("Vendi qualcosa")}</button>
    <div class="list">${(data || []).map((l) => `<div class="card"><h3 translate="no">${esc(l.title)} · ${euro(l.price)}</h3><p class="small">${esc(t(l.condition))}${l.city ? ` · <span translate="no">${esc(l.city)}</span>` : ""}${l.ships ? " · " + T("spedisce") : ""} · <a href="#/m/${esc(l.seller_id)}" translate="no">${esc(l.makers?.display_name || "")}</a></p>
      ${l.details ? `<p translate="no">${esc(l.details)}</p>` : ""}${l.seller_id === myId() ? `<button class="btn ghost small" data-sold="${esc(l.id)}">${T("Venduto")}</button>` : `<button class="btn small" data-int="${esc(l.id)}">${T("Mi interessa")}</button>`}</div>`).join("") || empty("♻️", t("Nessun annuncio"))}</div>`);
  $("add").onclick = async () => {
    const r = await formBox({ title: t("Vendi qualcosa"), fields: [{ id: "t", label: t("Cosa vendi"), max: 80, required: true }, { id: "p", label: t("Prezzo (€)"), required: true },
      { id: "c", label: t("Condizioni"), type: "select", options: ["nuovo", "ottimo", "buono", "da sistemare"].map((x) => [x, t(x)]), value: "buono" },
      { id: "city", label: t("Città"), max: 60, value: state.maker?.city || "" }, { id: "s", label: t("Posso spedire"), type: "checkbox" }, { id: "d", label: t("Dettagli"), type: "textarea", max: 600 }] });
    if (!r) return;
    const { error } = await sb.from("used_listings").insert({ title: r.t, price: parseDecimal(r.p) || 0, condition: r.c, city: r.city, ships: r.s, details: r.d || "" });
    if (error) toast(errText(error)); else usedPage();
  };
  view().querySelectorAll("[data-int]").forEach((b) => (b.onclick = () => rpc("used_interest55", { p_id: b.dataset.int }).then(() => toast(t("Avvisato: ti scriverà dal tuo profilo"))).catch((e) => toast(errText(e)))));
  view().querySelectorAll("[data-sold]").forEach((b) => (b.onclick = async () => { await sb.from("used_listings").update({ status: "sold" }).eq("id", b.dataset.sold); usedPage(); }));
}

// ================================================================ 60 · acquisto di gruppo del filamento (#/acquisti-gruppo)
export async function groupBuysPage() {
  if (requireAccount()) return;
  const rows = await rpcOr("group_buys55", {}, []);
  page(t("Acquisto di gruppo del filamento"), "#/altro", `<p class="muted">${T("Più maker della stessa zona ordinano insieme per avere lo sconto quantità. Chi apre il gruppo raccoglie le adesioni e poi si accorda con gli altri.")}</p>
    <button class="btn" id="add">${T("Apri un gruppo")}</button>
    <div class="list">${rows.map((g) => `<div class="card"><h3 translate="no">${esc(g.title)}</h3><p class="small">${g.city ? `<span translate="no">${esc(g.city)}</span> · ` : ""}${T("chiude il {0}", fmtDay(g.closes_on))} · ${T("aperto da")} <span translate="no">${esc(g.creator)}</span></p>
      <progress max="${g.target_kg}" value="${Math.min(g.joined_kg, g.target_kg)}" style="width:100%"></progress><p class="small">${T("{0} kg su {1} · {2} maker", g.joined_kg, g.target_kg, g.people)}</p>
      ${g.details ? `<p translate="no">${esc(g.details)}</p>` : ""}${g.status === "open" ? `<button class="btn small" data-join="${esc(g.id)}">${g.my_kg ? T("Cambia ({0} kg)", g.my_kg) : T("Partecipo")}</button>` : chip(T("Chiuso"))}</div>`).join("") || empty("📦", t("Nessun gruppo aperto"))}</div>`);
  $("add").onclick = async () => {
    const r = await formBox({ title: t("Apri un gruppo"), fields: [{ id: "t", label: t("Cosa (marca, materiale)"), max: 80, required: true }, { id: "k", label: t("Obiettivo (kg)"), type: "number", value: 50, min: 5 },
      { id: "c", label: t("Città o zona"), max: 60, value: state.maker?.city || "" }, { id: "d", label: t("Chiude il"), type: "date", value: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) }, { id: "x", label: t("Dettagli (sconto, ritiro)"), type: "textarea", max: 600 }] });
    if (!r) return;
    const { error } = await sb.from("filament_group_buys").insert({ title: r.t, target_kg: Math.round(r.k || 50), city: r.c, closes_on: r.d, details: r.x || "" });
    if (error) toast(errText(error)); else groupBuysPage();
  };
  view().querySelectorAll("[data-join]").forEach((b) => (b.onclick = async () => {
    const r = await formBox({ title: t("Quanti kg ti servono?"), text: t("0 per uscire dal gruppo."), fields: [{ id: "k", label: "kg", type: "number", value: 5, min: 0 }] });
    if (!r) return;
    const kg = Math.round(r.k || 0);
    const { error } = kg > 0 ? await sb.from("filament_group_joins").upsert({ buy_id: b.dataset.join, maker_id: myId(), kg })
      : await sb.from("filament_group_joins").delete().eq("buy_id", b.dataset.join).eq("maker_id", myId());
    if (error) toast(errText(error)); else groupBuysPage();
  }));
}

// ================================================================ 40 · "Condividi" verso il sito installato (#/condividi)
export async function sharePage55() {
  let file = null;
  try {
    const c = await caches.open("printprompt-share");
    const r = await c.match("shared-file");
    if (r) { const blob = await r.blob(); file = new File([blob], decodeURIComponent(r.headers.get("x-name") || "modello.stl"), { type: blob.type }); await c.delete("shared-file"); }
  } catch (_) { /* niente file */ }
  const p = new URLSearchParams(location.hash.split("?")[1] || "");
  const text = [p.get("title"), p.get("text"), p.get("url")].filter(Boolean).join(" ");
  if (file) state.sharedFile = file;
  page(t("Condividi su PrintPrompt"), "#/", `${file ? `<div class="card"><p>📎 <strong translate="no">${esc(file.name)}</strong> (${num(file.size / 1048576, 1)} MB)</p></div>` : text ? `<div class="card"><p translate="no">${esc(text)}</p></div>` : empty("📤", t("Niente da condividere"))}
    ${file || text ? list([["#/aperte/nuova", "📣", "Chiedi a tutti i maker vicini", "Richiesta aperta: rispondono con un prezzo"], ["#/", "🗺️", "Scegli un maker sulla mappa", "Il file ti aspetta nella richiesta"]]) : ""}`);
  if (text) sessionStorage.setItem("pp_shared_text", text);
}

// ================================================================ dentro la pagina della richiesta
export async function requestExtras55(ctx) {
  const { id, me } = ctx;
  const host = $("cards");
  if (!host) return;
  const { data: r } = await sb.from("print_requests").select("id, status, customer_id, maker_id, file_name, quantity, need_by, po_number, offer_ready_date, offer_price, size_x, size_y, size_z")
    .eq("id", id).maybeSingle();
  if (!r) return;
  const isC = r.customer_id === me, isM = r.maker_id === me;
  const live = ["sent", "offered", "accepted", "printing"].includes(r.status), payable = ["accepted", "printing", "ready", "completed"].includes(r.status);
  const [fa, calls, late, net, cust, mk, labor] = await Promise.all([
    sb.from("first_articles").select("*").eq("request_id", id).maybeSingle().then((x) => x.data),
    sb.from("video_calls").select("*").eq("request_id", id).neq("status", "cancelled").order("starts_at", { ascending: false }).limit(1).then((x) => x.data?.[0] || null),
    sb.from("late_credits").select("*").eq("request_id", id).maybeSingle().then((x) => x.data),
    isC && payable ? rpcOr("my_net30_55", {}, null) : null,
    isM ? rpcOr("customer_summary55", { p_request: id }, null) : null,
    sb.from("makers").select("consult_price, labor_rate").eq("id", r.maker_id).maybeSingle().then((x) => x.data),
    isM ? sb.from("labor_logs").select("kind, seconds").eq("request_id", id).then((x) => x.data || []) : [],
  ]);
  host.querySelector("#x55r")?.remove();
  const el = document.createElement("div");
  el.id = "x55r";
  const laborMin = Math.round(labor.reduce((a, x) => a + x.seconds, 0) / 60);
  const lateOffer = r.need_by && r.offer_ready_date && r.offer_ready_date > r.need_by;
  el.innerHTML = `
    ${r.need_by ? `<p class="small ${lateOffer ? "bad" : ""}">📅 ${T("Serve entro il {0}", fmtDay(r.need_by))}${lateOffer ? " · " + T("la data promessa è dopo") : ""}</p>` : ""}
    ${r.po_number ? `<p class="small">🏢 ${T("Numero d'ordine del cliente")}: <strong translate="no">${esc(r.po_number)}</strong></p>` : ""}
    ${late ? `<p class="small">⏱️ ${T("Consegna in ritardo di {0} giorni: {1} di credito al cliente", late.days_late, euro(late.amount))}</p>` : ""}
    ${fa ? `<div class="card"><h3>🔍 ${T("Primo pezzo")}</h3><p>${fa.status === "waiting" ? (isC ? T("Il maker ha stampato il primo pezzo: guarda la foto in chat e approvalo prima che stampi gli altri.") : T("In attesa dell'approvazione del cliente."))
      : fa.status === "approved" ? "✅ " + T("Approvato") : "↩️ " + T("Da rifare") + (fa.note ? `: <span translate="no">${esc(fa.note)}</span>` : "")}</p>
      ${isC && fa.status === "waiting" ? `<div class="row"><button class="btn small" id="faok">${T("Approva")}</button><button class="btn ghost small" id="fano">${T("Da rifare")}</button></div>` : ""}</div>` : ""}
    ${calls ? `<div class="card"><h3>🎥 ${T("Videochiamata")}</h3><p>${esc(fmtDateTime(calls.starts_at))} · ${calls.status === "confirmed" ? T("confermata") : T("da confermare")}</p>
      <div class="row">${calls.status === "confirmed" ? `<a class="btn small" href="https://meet.jit.si/${esc(calls.room)}" target="_blank" rel="noopener">${T("Entra")}</a>` : calls.proposed_by !== me ? `<button class="btn small" data-vc="1">${T("Conferma")}</button>` : ""}
        <button class="btn ghost small" data-vc="0">${T("Annulla")}</button></div></div>` : ""}
    ${cust && cust.votes >= 3 ? `<p class="small">👤 ${T("Cliente: puntuale nel {0}% dei casi, facile nel {1}% ({2} voti di altri maker)", cust.punctual_pct, cust.easy_pct, cust.votes)}</p>` : ""}
    ${isM && laborMin ? `<p class="small">⏲️ ${T("Lavoro a mano: {0} min", laborMin)}${mk?.labor_rate ? " · " + T("circa {0}", euro(laborMin / 60 * mk.labor_rate)) : ""}</p>` : ""}
    ${r.size_x && r.size_y && r.size_z ? `<details class="small"><summary>📏 ${T("Quanto è grande?")}</summary>${sizeSvg(+r.size_x, +r.size_y, +r.size_z)}</details>` : ""}
    <div class="row wrap">
      ${isC && live ? `<button class="btn ghost small" id="nb">📅 ${r.need_by ? T("Cambia la data") : T("Mi serve entro…")}</button>` : ""}
      ${isC ? `<button class="btn ghost small" id="po">🏢 ${r.po_number ? T("Cambia n. d'ordine") : T("Numero d'ordine")}</button>` : ""}
      ${isC && payable && net && +net.limit > 0 ? `<button class="btn ghost small" id="n30">🧾 ${T("Paga a 30 giorni")}</button>` : ""}
      ${isM && r.quantity > 1 && ["accepted", "printing"].includes(r.status) && fa?.status !== "waiting" ? `<button class="btn ghost small" id="faask">🔍 ${T("Primo pezzo da approvare")}</button>` : ""}
      ${!calls && live && (isM || mk?.consult_price != null) ? `<button class="btn ghost small" id="vc">🎥 ${T("Videochiamata")}${mk?.consult_price ? " · " + euro(mk.consult_price) : ""}</button>` : ""}
      ${isM && ["accepted", "printing", "ready"].includes(r.status) ? `<button class="btn ghost small" id="tm">⏲️ ${T("Timer lavoro a mano")}</button>` : ""}
      ${isM ? `<button class="btn ghost small" id="pl">🏷️ ${T("Listino riservato")}</button>` : ""}
      ${isM && ["completed", "cancelled"].includes(r.status) ? `<button class="btn ghost small" id="rate">👤 ${cust?.mine ? T("Cambia il voto al cliente") : T("Vota il cliente")}</button>` : ""}
      ${isC && r.status === "completed" ? `<button class="btn ghost small" id="rem">⏰ ${T("Ricordamelo quando va cambiato")}</button>` : ""}
    </div>`;
  host.appendChild(el);
  const again = () => requestExtras55(ctx);
  const run = (fn, ok) => fn().then(() => { if (ok) toast(ok); again(); }).catch((e) => toast(errText(e)));
  $("nb")?.addEventListener("click", async () => { const x = await formBox({ title: t("Mi serve entro…"), fields: [{ id: "d", label: t("Data"), type: "date", value: r.need_by || "" }] }); if (x) run(() => rpc("request_need_by_set55", { p_request: id, p_date: x.d || null }), t("Salvato")); });
  $("po")?.addEventListener("click", async () => { const x = await formBox({ title: t("Numero d'ordine"), text: t("Il riferimento interno della tua azienda: compare nella richiesta e nei pagamenti a 30 giorni."), fields: [{ id: "p", label: t("Numero"), value: r.po_number || "", max: 40 }] }); if (x) run(() => rpc("request_po_set55", { p_request: id, p_po: x.p }), t("Salvato")); });
  $("n30")?.addEventListener("click", async () => { if (await confirmBox({ title: t("Paga a 30 giorni"), text: t("Confermi l'ordine senza carta: riceverai la fattura da pagare entro 30 giorni.") })) run(() => pay({ action: "net30_use", request_id: id }), t("Fatto: lo trovi in Pagamenti a 30 giorni")); });
  $("faask")?.addEventListener("click", () => run(() => rpc("first_article_ask55", { p_request: id }), t("Chiesto: manda la foto del primo pezzo in chat")));
  $("faok")?.addEventListener("click", () => run(() => rpc("first_article_answer55", { p_request: id, p_ok: true })));
  $("fano")?.addEventListener("click", async () => { const x = await formBox({ title: t("Cosa va cambiato?"), fields: [{ id: "n", label: t("Nota per il maker"), type: "textarea", max: 500, required: true }] }); if (x) run(() => rpc("first_article_answer55", { p_request: id, p_ok: false, p_note: x.n })); });
  $("vc")?.addEventListener("click", async () => { const x = await formBox({ title: t("Videochiamata"), text: t("15 minuti su Jitsi, gratis e senza account. Proponi un orario."), fields: [{ id: "d", label: t("Giorno e ora"), type: "datetime-local", required: true }] }); if (x) run(() => rpc("video_call_propose55", { p_request: id, p_at: new Date(x.d).toISOString() }), t("Proposta inviata")); });
  el.querySelectorAll("[data-vc]").forEach((b) => (b.onclick = () => run(() => rpc("video_call_answer55", { p_id: calls.id, p_ok: b.dataset.vc === "1" }))));
  $("tm")?.addEventListener("click", () => laborTimer(id, again));
  $("pl")?.addEventListener("click", async () => { const x = await formBox({ title: t("Listino riservato"), text: t("Sconto fisso per questo cliente su tutti i prossimi prezzi. 0 per toglierlo."), fields: [{ id: "p", label: t("Sconto %"), type: "number", value: 10, min: 0, maxv: 60 }, { id: "n", label: t("Nota (es. nome dell'azienda)"), max: 120 }] }); if (x) run(() => rpc("price_list_set55", { p_request: id, p_pct: Math.round(x.p || 0), p_note: x.n || "" }), t("Salvato")); });
  $("rate")?.addEventListener("click", async () => { const x = await formBox({ title: t("Vota il cliente"), text: t("Gli altri maker vedono solo la media, dopo almeno 3 voti. Il cliente non vede chi ha votato."), fields: [{ id: "p", label: t("Puntuale (ritiro, pagamento, risposte)"), type: "checkbox", value: cust?.mine?.punctual ?? true }, { id: "e", label: t("Facile da accontentare"), type: "checkbox", value: cust?.mine?.easy ?? true }] }); if (x) run(() => rpc("customer_rate55", { p_request: id, p_punctual: x.p, p_easy: x.e }), t("Grazie")); });
  $("rem")?.addEventListener("click", () => addReminder(id, r.file_name.replace(/\.[a-z0-9]+$/i, "")));
}

// 50 · timer della post-produzione (resta acceso anche se chiudi la pagina: l'inizio è salvato nel browser)
function laborTimer(requestId, done) {
  const K = "pp_labor_" + requestId;
  const kinds = [["levigatura", "Levigatura"], ["verniciatura", "Verniciatura"], ["montaggio", "Montaggio"], ["supporti", "Togliere i supporti"], ["altro", "Altro"]];
  const saved = (() => { try { return JSON.parse(localStorage.getItem(K) || "null"); } catch (_) { return null; } })();
  const d = formBox({ title: t("Timer lavoro a mano"), text: saved ? t("Timer acceso dalle {0}: salva per fermarlo.", new Date(saved.at).toLocaleTimeString()) : t("Scegli il lavoro e avvia: quando hai finito torna qui e salva."),
    fields: [{ id: "k", label: t("Lavoro"), type: "select", options: kinds.map(([v, l]) => [v, t(l)]), value: saved?.kind || "levigatura" }], ok: saved ? t("Ferma e salva") : t("Avvia") });
  d.then(async (x) => {
    if (!x) return;
    if (!saved) { localStorage.setItem(K, JSON.stringify({ at: Date.now(), kind: x.k })); toast(t("Timer avviato")); return; }
    const secs = Math.max(1, Math.min(86400, Math.round((Date.now() - saved.at) / 1000)));
    localStorage.removeItem(K);
    const { error } = await sb.from("labor_logs").insert({ request_id: requestId, kind: x.k, seconds: secs });
    toast(error ? errText(error) : t("Salvati {0} minuti", Math.max(1, Math.round(secs / 60)))); done();
  });
}

// ================================================================ 28 · recensioni utili, 27 · spedizione Plus (profilo del maker)
export async function makerExtras55(v, makerId) {
  const [counts, mk] = await Promise.all([rpcOr("review_helpful_counts55", { p_maker: makerId }, []), sb.from("makers").select("plus_free_ship").eq("id", makerId).maybeSingle().then((x) => x.data)]);
  if (mk?.plus_free_ship) v.querySelector("h1")?.insertAdjacentHTML("afterend", `<p class="small">🚚 ${T("Spedizione gratis per i clienti Plus")}</p>`);
  const by = Object.fromEntries(counts.map((c) => [c.request_id, c]));
  const items = [...v.querySelectorAll(".review[data-rid]")].filter((e) => e.dataset.rid);
  if (!items.length) return;
  const parent = items[0].parentNode;
  items.sort((a, b) => (by[b.dataset.rid]?.votes || 0) - (by[a.dataset.rid]?.votes || 0)).forEach((e) => parent.appendChild(e));
  for (const e of items) {
    const c = by[e.dataset.rid];
    const b = document.createElement("button");
    b.className = "btn ghost small";
    b.textContent = `👍 ${t("Utile")}${c?.votes ? " · " + c.votes : ""}`;
    if (c?.mine) b.classList.add("on");
    b.onclick = async () => { if (isGuest()) return toast(t("Serve un account gratuito.")); try { const n = await rpc("review_helpful55", { p_request: e.dataset.rid }); b.textContent = `👍 ${t("Utile")}${n ? " · " + n : ""}`; b.classList.toggle("on"); } catch (err) { toast(errText(err)); } };
    (e.querySelector(".row") || e).appendChild(b);
  }
}

// ================================================================ 41 · suggerimenti mentre scrivi
export function searchSuggest55(input) {
  if (!input || input.dataset.s55) return;
  input.dataset.s55 = "1";
  const dl = document.createElement("datalist");
  dl.id = "dl55-" + input.id;
  input.setAttribute("list", dl.id);
  input.after(dl);
  let tm, last = "";
  input.addEventListener("input", () => {
    clearTimeout(tm);
    tm = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2 || q === last) return;
      last = q;
      const rows = await rpcOr("search_suggest55", { p_q: q }, []);
      dl.innerHTML = rows.map((r) => `<option value="${esc(r.label)}">${esc(t({ item: "oggetto", material: "materiale", city: "città" }[r.kind] || ""))}</option>`).join("");
    }, 250);
  });
}

// ================================================================ 46 · bozza della richiesta su tutti i dispositivi
export async function draftPull55(key, makerId) {
  if (isGuest()) return;
  const { data } = await sb.from("request_drafts").select("data, updated_at").eq("user_id", myId()).eq("maker_id", makerId).maybeSingle();
  if (!data) return;
  const local = (() => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (_) { return null; } })();
  if (!local || (local._at || 0) < Date.parse(data.updated_at)) localStorage.setItem(key, JSON.stringify(data.data));
}
export function draftPush55(makerId, d) {
  if (isGuest()) return;
  if (!d) { sb.from("request_drafts").delete().eq("user_id", myId()).eq("maker_id", makerId).then(() => {}); return; }
  const { street: _s, zip: _z, phone: _p, ...rest } = d;   // l'indirizzo resta solo sul dispositivo
  sb.from("request_drafts").upsert({ user_id: myId(), maker_id: makerId, data: rest, updated_at: new Date().toISOString() }).then(() => {});
}
