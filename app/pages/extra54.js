// PrintPrompt web — migliorie 54 (SQL 54): le migliorie di legge del doc "quarte 100 migliorie" (gruppo 1).
// DAC7, riepilogo delle commissioni, prezzo più basso dei 30 giorni (Omnibus), recensioni verificate, ordine dei risultati,
// scheda di sicurezza degli oggetti (GPSR), modulo di recesso, regole dei buoni, scelta "senza AI", accessibilità,
// conferma annuale dei dati dei professionisti.
import {
  sb, state, t, T, esc, rpc, rpcOr, toast, errText, formBox, confirmBox, view, $, backBar, loading, empty,
  setTitle, requireAccount, myId, fmtDay, euro, item, saveBlob, chip,
} from "../core.js";

const page = (title, back, body) => { setTitle(title); view().innerHTML = `${backBar(title, back)}<div class="narrow">${body}</div>`; };
const p = (s) => `<p>${T(s)}</p>`;
const MONTHS = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });

// ================================================================ hub "Legge e trasparenza" (#/legale)
export async function legalHub() {
  setTitle(t("Legge e trasparenza"));
  const maker = !!state.maker;
  const [ai, st] = await Promise.all([state.session ? rpcOr("my_ai_opt_out", {}, false) : false, maker ? rpcOr("maker_seller_status54", {}, null) : null]);
  const g = (title, rows) => `<h2 class="sub">${esc(title)}</h2><div class="list menu">${rows.map(([h, i, a, b]) => item(h, i, t(a), b ? t(b) : "")).join("")}</div>`;
  view().innerHTML = `${backBar(t("Legge e trasparenza"), "#/profilo")}<div class="narrow">
    ${st?.due ? `<div class="card"><h3>📋 ${T("Conferma i tuoi dati da professionista")}</h3>
      <p class="small">${T("Ogni anno chiediamo ai professionisti di confermare nome, P.IVA e indirizzo (regolamento UE sui servizi digitali, art. 30).")}</p>
      <div class="row wrap"><button class="btn" id="conf">${T("Sono ancora giusti")}</button><a class="btn ghost" href="#/profilo">${T("Li cambio")}</a></div></div>` : ""}
    ${state.session ? `<div class="card"><label class="check"><input type="checkbox" id="noai" ${ai ? "checked" : ""}> 🤖 ${T("Senza AI")}</label>
      <p class="small muted">${T("Se la spegni, i tuoi testi, foto e file non vengono mandati all'AI e le funzioni AI non si aprono. Il controllo automatico delle foto pubbliche resta, per la sicurezza di tutti.")}</p></div>` : ""}
    ${maker ? g(t("Per i maker"), [
      ["#/dati-fiscali", "🧾", "Dati fiscali (DAC7)", "Codice fiscale, indirizzo e IBAN che la legge ci chiede di comunicare"],
      ["#/commissioni", "📄", "Riepiloghi delle commissioni", "Ogni mese, il 12% trattenuto da PrintPrompt"],
    ]) : ""}
    ${g(t("Per tutti"), [
      ["#/recensioni-verificate", "⭐", "Come verifichiamo le recensioni", ""],
      ["#/come-ordiniamo", "↕️", "Perché vedo questi maker per primi?", ""],
      ["#/regole-buoni", "🎟️", "Buoni regalo e credito: quando scadono", ""],
      ["#/recesso", "↩️", "Modulo di recesso", "14 giorni per gli oggetti di vetrina dei professionisti"],
      ["#/accessibilita", "♿", "Dichiarazione di accessibilità", ""],
    ])}
    ${state.me?.is_admin ? g("Admin", [["#/admin/legge", "🏛️", "Admin: DAC7 e commissioni", ""]]) : ""}</div>`;
  if ($("noai")) $("noai").onchange = async (e) => {
    try { await rpc("ai_opt_out_set", { p_on: e.target.checked }); toast(e.target.checked ? t("AI spenta per il tuo account") : t("AI riaccesa")); }
    catch (err) { e.target.checked = !e.target.checked; toast(errText(err)); }
  };
  if ($("conf")) $("conf").onclick = async () => {
    try { await rpc("maker_seller_confirm"); toast(t("Grazie, dati confermati")); legalHub(); } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ 1 · DAC7 (#/dati-fiscali)
export async function taxPage() {
  setTitle(t("Dati fiscali (DAC7)"));
  if (requireAccount()) return;
  view().innerHTML = `${backBar(t("Dati fiscali (DAC7)"), "#/legale")}<div class="narrow" id="tx">${loading()}</div>`;
  const year = new Date().getFullYear();
  const [x, now, last] = await Promise.all([rpcOr("maker_tax_get", {}, {}), rpcOr("my_dac7", { p_year: year }, null), rpcOr("my_dac7", { p_year: year - 1 }, null)]);
  const sum = (d, y) => d ? `<div class="card"><h3>${esc(y)}</h3><p>${T("{0} vendite · incassato {1} · commissioni {2}", d.sales || 0, euro(d.total || 0), euro(d.fees || 0))}</p>
    <p class="small muted">${d.reportable ? T("Superi le soglie: questi dati vengono comunicati all'Agenzia delle Entrate entro il 31 gennaio dell'anno dopo.")
      : T("Sotto le soglie (meno di 30 vendite e meno di 2.000 €): per ora non vengono comunicati.")}</p></div>` : "";
  $("tx").innerHTML = `<p class="muted">${T("Per legge (direttiva UE DAC7) le piattaforme comunicano ogni anno all'Agenzia delle Entrate i dati di chi vende, se supera 30 vendite o 2.000 € in un anno. Li usiamo solo per questo e li vede solo l'amministratore.")}</p>
    <div class="card">${x.tax_code ? `<p translate="no"><strong>${esc(x.full_name)}</strong><br>${esc(x.tax_code)}${x.birth_date ? " · " + esc(fmtDay(x.birth_date)) : ""}<br>${esc(x.address)} (${esc(x.country)})<br>IBAN ${esc(String(x.iban || "").replace(/^(.{4}).*(.{4})$/, "$1 •••• $2"))}</p>`
      : `<p>${T("Non hai ancora scritto i tuoi dati fiscali.")}</p>`}
      <button class="btn" id="ed">${x.tax_code ? T("Cambia") : T("Scrivi i dati")}</button></div>
    ${sum(now, year)}${sum(last, year - 1)}`;
  $("ed").onclick = async () => {
    const r = await formBox({
      title: t("Dati fiscali (DAC7)"),
      fields: [
        { id: "name", label: t("Nome e cognome (o nome dell'attività)"), value: x.full_name || "", max: 120, required: true },
        { id: "tax", label: t("Codice fiscale"), value: x.tax_code || "", max: 20, required: true },
        { id: "birth", label: t("Data di nascita"), type: "date", value: x.birth_date || "", hint: t("Non serve per le società.") },
        { id: "addr", label: t("Indirizzo di residenza o della sede"), value: x.address || "", max: 200, required: true },
        { id: "country", label: t("Paese (2 lettere)"), value: x.country || "IT", max: 2 },
        { id: "iban", label: "IBAN", value: x.iban || "", max: 40, required: true, hint: t("Quello dove ricevi i soldi delle vendite.") },
      ],
    });
    if (!r) return;
    try {
      await rpc("maker_tax_set", { p_name: r.name, p_tax_code: r.tax, p_birth: r.birth || null, p_address: r.addr, p_country: r.country, p_iban: r.iban });
      toast(t("Salvato")); taxPage();
    } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ 2 · riepiloghi delle commissioni (#/commissioni)
export async function commissionsPage(id) {
  if (requireAccount()) return;
  if (id) return commissionDoc(id);
  setTitle(t("Riepiloghi delle commissioni"));
  view().innerHTML = `${backBar(t("Riepiloghi delle commissioni"), "#/legale")}<div class="narrow" id="cd">${loading()}</div>`;
  const { data: rows } = await sb.from("commission_docs").select("id, number, period, sales, total, fees").eq("maker_id", myId()).order("period", { ascending: false });
  $("cd").innerHTML = rows?.length ? `<p class="muted">${T("Ogni mese, il 2, prepariamo il riepilogo delle commissioni trattenute il mese prima. Ti serve per la contabilità.")}</p>
    <div class="list">${rows.map((r) => item(`#/commissioni/${esc(r.id)}`, "📄", `${esc(r.number)} · ${esc(MONTHS(r.period))}`, t("{0} vendite · commissioni {1}", r.sales, euro(r.fees)))).join("")}</div>`
    : empty("📄", t("Ancora nessun riepilogo"), t("Il primo arriva il mese dopo la tua prima vendita pagata con carta."));
}

async function commissionDoc(id) {
  setTitle(t("Riepilogo commissioni"));
  const { data: d } = await sb.from("commission_docs").select("*").eq("id", id).maybeSingle();
  if (!d) { view().innerHTML = empty("📄", t("Documento non trovato")); return; }
  const b = d.buyer || {};
  view().innerHTML = `<div class="noprint">${backBar(t("Riepilogo commissioni"), "#/commissioni")}<button class="btn" id="pr">🖨️ ${T("Stampa o salva in PDF")}</button></div>
    <div class="card narrow" style="margin-top:12px">
      <h2>${T("Riepilogo commissioni")} <span translate="no">${esc(d.number)}</span></h2>
      <p class="small">${T("Periodo: {0}", MONTHS(d.period))} · ${T("Data: {0}", fmtDay(d.created_at))}</p>
      <p><strong>${T("Da")}:</strong> <span translate="no">${esc(d.issuer || "PrintPrompt")}</span></p>
      <p><strong>${T("A")}:</strong> <span translate="no">${esc(b.name || "")}${b.vat_number ? " · P.IVA " + esc(b.vat_number) : ""}${b.tax_code ? " · CF " + esc(b.tax_code) : ""}<br>${esc(b.address || "")}</span></p>
      <table style="width:100%"><tr><td>${T("Vendite del mese")}</td><td style="text-align:right">${esc(d.sales)}</td></tr>
        <tr><td>${T("Incassato dai clienti")}</td><td style="text-align:right">${euro(d.total)}</td></tr>
        <tr><td><strong>${T("Commissioni del servizio PrintPrompt")}</strong></td><td style="text-align:right"><strong>${euro(d.fees)}</strong></td></tr></table>
      ${d.vat_note ? `<p class="small">${esc(d.vat_note)}</p>` : ""}
      <p class="small muted">${T("Documento riepilogativo. Se ricevi la fattura elettronica, vale quella inviata al Sistema di Interscambio.")}</p></div>`;
  $("pr").onclick = () => print();
}

// ================================================================ 3 + 6 · prezzo dei 30 giorni e scheda di sicurezza nella pagina dell'oggetto
export async function itemExtras54(v, it) {
  const [pi, s] = await Promise.all([rpcOr("shop_item_price_info", { p_item: it.id }, null), rpcOr("shop_item_safety", { p_item: it.id }, null)]);
  const mine = it.maker_id === myId();
  const box = document.createElement("div");
  box.id = "x54";
  box.innerHTML = `${pi?.discounted ? `<p>${chip("−" + esc(pi.pct) + "%", "ok")} <span class="small">${T("Prezzo più basso degli ultimi 30 giorni prima dello sconto: {0}", euro(pi.lowest30))}</span></p>` : ""}
    ${s ? `<details class="card"><summary>🛡️ ${T("Sicurezza del prodotto")}</summary>
      <p class="small"><strong>${T("Produttore")}:</strong> <span translate="no">${esc(s.producer)}${s.address ? "<br>" + esc(s.address) : s.city ? " · " + esc(s.city) : ""}${s.email ? "<br>" + esc(s.email) : ""}</span></p>
      ${s.business ? "" : `<p class="small muted">${T("Venduto da un privato: per domande e problemi scrivi al maker nella chat di PrintPrompt.")}</p>`}
      ${s.material ? `<p class="small"><strong>${T("Materiale")}:</strong> ${esc(s.material)}</p>` : ""}
      <p class="small"><strong>${T("Avvertenze")}:</strong> ${s.warnings ? `<span translate="no">${esc(s.warnings)}</span>` : T("Nessuna avvertenza particolare indicata dal maker.")}</p>
      ${s.instructions ? `<p class="small"><strong>${T("Istruzioni")}:</strong> <span translate="no">${esc(s.instructions)}</span></p>` : ""}
      <p class="small"><a href="#/segnala">${T("Segnala un prodotto pericoloso")}</a></p>
      ${mine ? `<button class="btn small" id="saf">${T("Modifica avvertenze e istruzioni")}</button>` : ""}</details>` : ""}`;
  (v.querySelector("#x53") || v).insertAdjacentElement(v.querySelector("#x53") ? "beforebegin" : "beforeend", box);
  if ($("saf")) $("saf").onclick = async () => {
    const r = await formBox({
      title: t("Sicurezza del prodotto"),
      text: t("Il regolamento UE 2023/988 chiede avvertenze e istruzioni chiare. Esempi: non adatto ai bambini sotto i 3 anni, non resiste al calore, non per alimenti."),
      fields: [
        { id: "w", label: t("Avvertenze"), type: "textarea", value: s.warnings || "", max: 600 },
        { id: "i", label: t("Istruzioni d'uso e di pulizia"), type: "textarea", value: s.instructions || "", max: 1200 },
      ],
    });
    if (!r) return;
    try { await rpc("shop_item_safety_set", { p_item: it.id, p_warnings: r.w, p_instructions: r.i }); toast(t("Salvato")); box.remove(); itemExtras54(v, it); }
    catch (e) { toast(errText(e)); }
  };
}

// ================================================================ 4 · come verifichiamo le recensioni
export function reviewsInfo() {
  page(t("Come verifichiamo le recensioni"), "#/legale", `${p("Su PrintPrompt può lasciare una recensione solo chi ha davvero ordinato al maker: una per richiesta, solo dopo la consegna, legata all'ordine.")}
    ${p("Non paghiamo e non premiamo le recensioni, e il maker non può cancellarle: può solo rispondere.")}
    ${p("Le recensioni vengono mostrate tutte, dalla più recente. Nascondiamo solo quelle che violano le regole (insulti, dati personali, pubblicità) o che i nostri controlli segnalano come sospette; chi le ha scritte può fare ricorso.")}
    ${p("Il voto medio è la media semplice di tutte le recensioni visibili.")}`);
}

// ================================================================ 5 · perché vedo questi maker per primi
export function rankingInfo() {
  page(t("Perché vedo questi maker per primi?"), "#/legale", `${p("Nella ricerca l'ordine lo scegli tu: più vicini (di partenza), prezzo, voto, chi risponde prima, qualità/prezzo. I filtri tolgono i maker che non corrispondono.")}
    ${p("I maker \"In evidenza\" hanno pagato per comparire in cima per qualche giorno: sono sempre segnati con l'etichetta \"In evidenza\" e dopo di loro l'ordine resta quello che hai scelto.")}
    ${p("Non compaiono i maker sospesi o in pausa. Il segno \"Verificato\" dipende dai controlli sui dati, non da un pagamento.")}
    ${p("Nella classifica degli oggetti l'ordine dipende da quante volte sono stati ordinati nelle ultime settimane.")}`);
}

// ================================================================ 8 · regole dei buoni e del credito
export async function giftRulesPage() {
  const r = await rpcOr("gift_rules", {}, { months: 0 });
  page(t("Buoni regalo e credito: quando scadono"), "#/legale", `${r.months > 0
    ? `<p>${T("I buoni regalo comprati da adesso valgono {0} mesi dal giorno dell'acquisto. La data è scritta sul buono.", r.months)}</p>`
    : p("I buoni regalo non scadono.")}
    ${p("30 giorni prima della scadenza mandiamo un avviso a chi ha comprato il buono, così può ricordarlo a chi l'ha ricevuto.")}
    ${p("I buoni comprati prima di questa regola restano senza scadenza.")}
    ${p("Il credito PrintPrompt già caricato sul tuo account (buoni riscattati, rimborsi) non scade.")}`);
}

// ================================================================ 7 · modulo di recesso (#/recesso)
const FORM = "Con la presente notifico il recesso dal mio contratto di vendita del seguente bene: {0}, ordinato il {1}. Nome del consumatore: {2}.";
export async function withdrawalPage() {
  setTitle(t("Modulo di recesso"));
  if (requireAccount()) return;
  view().innerHTML = `${backBar(t("Modulo di recesso"), "#/legale")}<div class="narrow" id="wd">${loading()}</div>`;
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: rows } = await sb.from("print_requests").select("id, file_name, created_at, status, completed_at, updated_at, maker_id, shop_item_id")
    .eq("customer_id", myId()).not("shop_item_id", "is", null).in("status", ["ready", "completed"]).gte("updated_at", since).order("updated_at", { ascending: false });
  const ids = [...new Set((rows || []).map((r) => r.maker_id).filter(Boolean))];
  const { data: mk } = ids.length ? await sb.from("makers").select("id, seller_type, display_name").in("id", ids) : { data: [] };
  const biz = new Map((mk || []).filter((m) => m.seller_type === "business").map((m) => [m.id, m.display_name]));
  const ok = (rows || []).filter((r) => biz.has(r.maker_id));
  $("wd").innerHTML = `${p("Se compri un oggetto della vetrina da un maker professionista hai 14 giorni dalla consegna per ripensarci, senza dire il motivo (Codice del consumo, art. 52).")}
    ${p("Il recesso non vale per i pezzi fatti su misura o personalizzati per te, per le stampe da un tuo file e per gli acquisti da maker privati.")}
    <div class="card"><h3>${T("Modulo tipo")}</h3><p class="small">${T(FORM, "…", "…", "…")}</p></div>
    <h2 class="sub">${T("I tuoi ordini che puoi restituire")}</h2>
    ${ok.length ? `<div class="list">${ok.map((r) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(r.file_name)}</strong><br><span class="small muted">${esc(biz.get(r.maker_id))} · ${esc(fmtDay(r.created_at))}</span></span>
      <button class="btn small" data-w="${esc(r.id)}">${T("Invia il recesso")}</button></div>`).join("")}</div>`
      : `<p class="muted small">${T("Nessun ordine di vetrina da un professionista negli ultimi 14 giorni.")}</p>`}`;
  $("wd").querySelectorAll("[data-w]").forEach((b) => (b.onclick = async () => {
    const r = ok.find((x) => x.id === b.dataset.w);
    const text = t(FORM, r.file_name, fmtDay(r.created_at), state.me?.display_name || "");
    if (!(await confirmBox({ title: t("Inviare il recesso?"), text, ok: t("Invia") }))) return;
    try {
      await rpc("return_request", { p_id: r.id, p_reason: ("RECESSO (art. 52 Codice del consumo). " + text).slice(0, 600) });
      toast(t("Recesso inviato: il maker ti dirà come rispedire il pezzo. Ti rimborsa entro 14 giorni."));
      location.hash = "#/chat/" + r.id;
    } catch (e) { toast(errText(e)); }
  }));
}

// ================================================================ 10 · dichiarazione di accessibilità
export function accessibilityPage() {
  page(t("Dichiarazione di accessibilità"), "#/legale", `${p("Vogliamo che PrintPrompt si possa usare da tutti, anche con lettori di schermo, ingrandimento del testo e tastiera.")}
    <h3>${T("Cosa funziona")}</h3>${p("Testi ridimensionabili, contrasto alto, tema scuro, descrizioni delle immagini, navigazione con la tastiera nel sito e con TalkBack nell'app.")}
    <h3>${T("Cosa non funziona ancora bene")}</h3>${p("Il visore 3D, gli strumenti di disegno e la mappa non sono utilizzabili con un lettore di schermo: in tutti i casi puoi chiedere aiuto al maker in chat o scriverci.")}
    <h3>${T("Segnala un problema")}</h3>${p("Se qualcosa non riesci a usarlo, scrivici dalla pagina Aiuto o dalla pagina Segnala: rispondiamo entro 30 giorni e, se serve, ti diamo l'informazione in un altro modo.")}
    <p class="small muted">${T("Riferimento: direttiva UE 2019/882 (European Accessibility Act). Ultimo aggiornamento: dicembre 2026.")}</p>
    <div class="row wrap"><a class="btn ghost" href="#/aiuto">${T("Aiuto")}</a><a class="btn ghost" href="#/segnala">${T("Segnala")}</a></div>`);
}

// ================================================================ admin: DAC7 e commissioni (#/admin/legge)
const csvCell = (x) => { const s = String(x ?? ""); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export async function adminLaw() {
  setTitle("Admin: DAC7");
  if (!state.me?.is_admin) { view().innerHTML = empty("🔒", t("Solo admin.")); return; }
  const y = new Date().getFullYear();
  view().innerHTML = `${backBar("Admin: DAC7 e commissioni", "#/legale")}<div class="narrow">
    <div class="card"><h3>DAC7</h3><p class="small muted">Vendite girate ai maker nell'anno, divise per trimestre. Il file CSV si carica nel servizio dell'Agenzia delle Entrate (o lo usa il commercialista) entro il 31 gennaio.</p>
      <div class="row wrap"><select id="yr">${[y, y - 1].map((v) => `<option>${v}</option>`).join("")}</select><button class="btn" id="go">Mostra</button><button class="btn ghost" id="csv">Scarica CSV</button></div><div id="out"></div></div>
    <div class="card"><h3>Riepiloghi commissioni</h3><p class="small muted">Si creano da soli il 2 di ogni mese. Prima scrivi i tuoi dati in Admin → Impostazioni tecniche (invoice_issuer, invoice_vat_note).</p>
      <div class="row wrap"><input type="month" id="mo"><button class="btn" id="mk">Crea per quel mese</button></div></div></div>`;
  let rows = [];
  const load = async () => {
    rows = await rpcOr("admin_dac7", { p_year: +$("yr").value }, []);
    const rep = rows.filter((r) => r.reportable);
    $("out").innerHTML = `<p>${rows.length} maker con vendite · <strong>${rep.length} da comunicare</strong> · ${rep.filter((r) => !r.has_tax_info).length} senza dati fiscali</p>
      ${rows.map((r) => `<div class="small">${r.reportable ? "🔴" : "⚪"} <span translate="no">${esc(r.full_name || r.display_name)}</span> · ${esc(r.sales)} vendite · ${euro(r.total)}${r.has_tax_info ? "" : " · ⚠️ mancano i dati"}</div>`).join("")}`;
  };
  $("go").onclick = load;
  $("csv").onclick = async () => {
    if (!rows.length) await load();
    const head = ["nome", "tipo", "ragione_sociale", "partita_iva", "codice_fiscale", "data_nascita", "indirizzo", "paese", "iban", "vendite", "incassato", "commissioni",
      "q1_importo", "q1_commissioni", "q1_vendite", "q2_importo", "q2_commissioni", "q2_vendite", "q3_importo", "q3_commissioni", "q3_vendite", "q4_importo", "q4_commissioni", "q4_vendite", "da_comunicare"];
    const lines = rows.map((r) => [r.full_name || r.display_name, r.seller_type, r.business_name, r.vat_number, r.tax_code, r.birth_date, r.address || r.business_address, r.country, r.iban,
      r.sales, r.total, r.fees, ...(r.quarters || []).flatMap((q) => [q.amount, q.fees, q.sales]), r.reportable ? "si" : "no"].map(csvCell).join(";"));
    saveBlob(new Blob(["﻿" + [head.join(";"), ...lines].join("\n")], { type: "text/csv" }), `dac7-${$("yr").value}.csv`);
  };
  $("mk").onclick = async () => {
    if (!$("mo").value) return toast("Scegli il mese");
    try { const n = await rpc("admin_commission_docs_make", { p_month: $("mo").value + "-01" }); toast(`Creati ${n} riepiloghi`); } catch (e) { toast(errText(e)); }
  };
}
