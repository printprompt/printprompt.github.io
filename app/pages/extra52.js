// PrintPrompt: "terze 100 migliorie" (SQL 52). Venditori professionisti, chi apre i file, segnalazioni
// senza account, ricorsi, trasparenza, richieste privacy, stima forfettario, file STL aperti dal computer.
import {
  sb, state, t, T, esc, rpc, rpcOr, toast, errText, formBox, confirmBox, wire, act, view, backBar, loading,
  setTitle, requireAccount, fmtWhen, fmtDay, euro, chip,
} from "../core.js";

const SITE = "https://printprompt.github.io";

// ---------------------------------------------------------------- 10 + 11 · chi apre i file
/** Da chiamare dopo ogni download di un file di una richiesta o di un allegato della chat. */
export function logFile(path) {
  if (path) rpc("file_opened", { p_path: path }).catch(() => {});
}

export async function fileAccessBox(id) {
  const rows = await rpcOr("my_file_access", { p_request: id }, []);
  const v = view();
  const anchor = v.querySelector("#pp-pause") || v.querySelector(".backbar");
  if (!anchor || !rows?.length) return;
  v.querySelector("#pp-files52")?.remove();
  const who = { customer: t("Cliente"), maker: t("Maker"), admin: t("Amministratore PrintPrompt") };
  anchor.insertAdjacentHTML("afterend", `<details class="card" id="pp-files52"><summary>🔐 ${T("Chi ha aperto il file ({0})", rows.length)}</summary>
    <p class="small muted">${T("Ogni download del file e degli allegati viene registrato. Solo tu e l'altra persona della richiesta vedete questo elenco.")}</p>
    ${rows.map((r) => `<div class="small">${esc(fmtWhen(r.at))} · <strong>${esc(who[r.role] || r.role)}</strong> · <span translate="no">${esc(r.file_name || "")}</span></div>`).join("")}</details>`);
}

// ---------------------------------------------------------------- 3 + 9 · fumetti della chat
/** Pezzi da aggiungere a un messaggio della chat: badge staff e nota sui contatti nascosti. */
export function bubbleExtras(x, mine) {
  let h = "";
  if (x.staff) h += `<div class="small" style="margin-top:4px">${chip("🛡️ " + T("Staff PrintPrompt"), "ok")}</div>`;
  if (x.contacts_hidden) {
    h += `<div class="small muted" style="margin-top:4px">📵 ${mine
      ? T("Telefono ed email sono stati nascosti: si possono scambiare dopo che l'offerta è accettata.")
      : T("Contatti nascosti finché l'offerta non è accettata: così restate protetti dai pagamenti fuori app.")}</div>`;
  }
  return h;
}

// ---------------------------------------------------------------- 6 + 7 + 19 + 20 · fiducia nella pagina del maker
export async function makerTrust52(v, id) {
  const x = await rpcOr("maker_trust52", { p_maker: id }, null);
  if (!x) return;
  const h2 = [...v.querySelectorAll("h2")].find((h) => h.textContent.trim() === t("Recensioni"));
  const old = (x.old_names || []);
  const biz = x.seller_type === "business";
  const html = `<div class="card" id="pp-trust52"><h3>${biz ? "🏢 " + T("Professionista") : "🙂 " + T("Privato")}${biz && x.verified ? " " + chip("✓ " + T("Dati verificati"), "ok") : ""}</h3>
    ${biz && x.verified ? `<p class="small" translate="no">${esc(x.business_name || "")}<br>${T("P.IVA")} ${esc(x.vat_number || "")}<br>${esc(x.business_address || "")}<br>${esc(x.business_email || "")}</p>
      <p class="small muted">${T("Comprando da un professionista hai la garanzia legale di 2 anni e, se compri a distanza, 14 giorni per ripensarci sui pezzi non personalizzati.")}</p>`
      : biz ? `<p class="small muted">${T("Ha dichiarato di essere un professionista: i dati sono in verifica.")}</p>`
      : `<p class="small muted">${T("Stampa come privato: le regole a tutela del consumatore (garanzia, recesso) non si applicano come con un negozio.")}</p>`}
    ${old.length ? `<p class="small">🔁 ${T("Prima si chiamava: {0}", old.map((o) => `<span translate="no">${esc(o.name)}</span>`).join(", "))}</p>` : ""}</div>`;
  if (h2) h2.insertAdjacentHTML("beforebegin", html);
  else (v.querySelector(".narrow") || v).insertAdjacentHTML("beforeend", html);
}

// ---------------------------------------------------------------- pagina Sicurezza
const PRIVACY_KINDS = [["access", "Sapere quali dati avete su di me"], ["rectify", "Correggere i miei dati"], ["erase", "Cancellare i miei dati"],
  ["object", "Oppormi a un uso dei miei dati"], ["portability", "Avere i miei dati in un file"], ["other", "Altro"]];
const APPEAL_SUBJECTS = [["suspension", "Il mio account è stato sospeso"], ["content", "Un mio contenuto è stato tolto"],
  ["payments", "I miei pagamenti sono bloccati"], ["other", "Altra decisione"]];
const ST = { open: "In attesa", done: "Fatta", rejected: "Respinta", accepted: "Accolto", resolved: "Risolta", dismissed: "Archiviata" };

export async function security52(v) {
  const [seller, privacy, appeals] = await Promise.all([
    state.maker ? rpcOr("my_seller", {}, null) : null, rpcOr("my_privacy_requests", {}, null), rpcOr("my_appeals", {}, null),
  ]);
  if (privacy === null && appeals === null) return;   // database non ancora aggiornato
  const list = (rows, label) => (rows || []).map((r) => `<div class="small" style="margin-top:6px">${esc(fmtDay(r.created_at))} · <strong>${esc(t(label(r)))}</strong> · ${esc(t(ST[r.status] || r.status))}
    ${r.status === "open" && r.due_at ? ` · ${T("risposta entro il {0}", fmtDay(r.due_at))}` : ""}${r.answer || r.decision ? `<br><span class="muted" translate="no">${esc(r.answer || r.decision)}</span>` : ""}</div>`).join("");
  v.insertAdjacentHTML("beforeend", `
    ${seller ? `<div class="card" id="pp-seller52"><h2>${T("Privato o professionista")}</h2>
      <p class="small muted">${T("La legge europea chiede di dire ai clienti se vendi come privato o come attività con partita IVA.")}</p>
      <p>${seller.seller_type === "business" ? "🏢 " + T("Professionista") + (seller.verified ? " " + chip("✓ " + T("Verificato"), "ok") : " " + chip(T("In verifica"), "warn")) : "🙂 " + T("Privato")}</p>
      ${seller.note ? `<p class="bad small" translate="no">${esc(seller.note)}</p>` : ""}
      <button class="btn ghost small" data-act="seller">${T("Cambia")}</button></div>` : ""}
    <div class="card"><h2>${T("I tuoi diritti sulla privacy")}</h2>
      <p class="small muted">${T("Chiedi di vedere, correggere o cancellare i tuoi dati. Rispondiamo entro 30 giorni.")}</p>
      ${list(privacy, (r) => (PRIVACY_KINDS.find((k) => k[0] === r.kind) || [, r.kind])[1])}
      <button class="btn ghost small" data-act="privacy" style="margin-top:8px">${T("Nuova richiesta")}</button></div>
    <div class="card"><h2>${T("Non sei d'accordo con una nostra decisione?")}</h2>
      <p class="small muted">${T("Se abbiamo sospeso il tuo account, tolto un contenuto o bloccato i pagamenti, puoi chiedere che una persona riesamini la decisione.")}</p>
      ${list(appeals, (r) => (APPEAL_SUBJECTS.find((k) => k[0] === r.subject) || [, r.subject])[1])}
      <button class="btn ghost small" data-act="appeal" style="margin-top:8px">${T("Chiedi un riesame")}</button></div>
    <div class="card"><h2>${T("Sicurezza e regole")}</h2>
      <a class="btn ghost small" href="../messaggi-falsi.html" target="_blank" rel="noopener">🎣 ${T("Come riconoscere i messaggi falsi")}</a>
      <a class="btn ghost small" href="#/segnala">🚩 ${T("Segnala un contenuto illegale")}</a>
      <a class="btn ghost small" href="#/trasparenza">📊 ${T("Report di trasparenza")}</a>
      ${state.me?.is_admin ? `<a class="btn ghost small" href="#/admin/conformita">⚖️ ${T("Admin: conformità")}</a>` : ""}</div>`);
  wire(v, {
    seller: async () => {
      const r = await formBox({
        title: t("Privato o professionista"),
        text: t("Se hai la partita IVA scegli Professionista: i dati compaiono sul tuo profilo dopo la verifica."),
        fields: [
          { id: "k", type: "select", label: t("Vendo come"), value: seller.seller_type || "private", options: [["private", t("Privato (prestazione occasionale)")], ["business", t("Professionista con partita IVA")]] },
          { id: "n", label: t("Nome dell'attività (solo professionisti)"), value: seller.business_name || "", max: 120 },
          { id: "i", label: t("Partita IVA"), value: seller.vat_number || "", max: 20 },
          { id: "a", label: t("Indirizzo della sede"), value: seller.business_address || "", max: 200 },
          { id: "e", type: "email", label: t("Email per i clienti"), value: seller.business_email || "", max: 200 },
        ],
        ok: t("Salva"),
      });
      if (!r) return;
      try { await rpc("maker_seller_set", { p_type: r.k, p_name: r.n, p_vat: r.i, p_address: r.a, p_email: r.e }); toast(r.k === "business" ? t("Salvato: lo controlliamo a breve") : t("Salvato")); location.reload(); }
      catch (e) { toast(errText(e)); }
    },
    privacy: async () => {
      const r = await formBox({
        title: t("Richiesta sulla privacy"),
        text: t("Per avere subito una copia dei tuoi dati usa \"Scarica i miei dati\" qui sopra."),
        fields: [{ id: "k", type: "select", label: t("Cosa chiedi"), value: "access", options: PRIVACY_KINDS.map(([k, l]) => [k, t(l)]) },
          { id: "d", type: "textarea", label: t("Dettagli (facoltativo)"), max: 2000 }],
        ok: t("Invia"),
      });
      if (!r) return;
      try { await rpc("privacy_request_submit", { p_kind: r.k, p_details: r.d }); toast(t("Richiesta inviata: rispondiamo entro 30 giorni")); location.reload(); }
      catch (e) { toast(errText(e)); }
    },
    appeal: async () => {
      const r = await formBox({
        title: t("Chiedi un riesame"),
        text: t("Spiega perché pensi che la decisione sia sbagliata. Risponde una persona, non l'AI."),
        fields: [{ id: "s", type: "select", label: t("Cosa contesti"), value: "suspension", options: APPEAL_SUBJECTS.map(([k, l]) => [k, t(l)]) },
          { id: "m", type: "textarea", label: t("Il tuo messaggio"), max: 2000, required: true, rows: 5 }],
        ok: t("Invia"),
      });
      if (!r) return;
      try { await rpc("appeal_submit", { p_subject: r.s, p_message: r.m }); toast(t("Richiesta inviata")); location.reload(); }
      catch (e) { toast(errText(e)); }
    },
  });
}

// ---------------------------------------------------------------- 16 · segnalazione senza account
const REASONS = [["illegal", "Contenuto illegale"], ["weapons", "Armi o parti di armi"], ["ip", "Copia un marchio o un'opera protetta"],
  ["fraud", "Truffa"], ["privacy", "Usa i miei dati o le mie foto"], ["minors", "Mette in pericolo dei minori"], ["other", "Altro"]];

export async function reportPage() {
  setTitle(t("Segnala un contenuto illegale"));
  const v = view();
  const pre = new URLSearchParams((location.hash.split("?")[1]) || "").get("url") || "";
  v.innerHTML = `${backBar(t("Segnala un contenuto illegale"), "#/")}<div class="narrow">
    <div class="card"><p class="small muted">${T("Chiunque può segnalare, anche senza account. Ogni segnalazione la guarda una persona e ti diamo un codice per seguire la risposta.")}</p>
    <form id="rf52">
      <label for="ru">${T("Link o descrizione di dove si trova")}</label><input id="ru" required maxlength="500" value="${esc(pre)}" placeholder="${SITE}/m/…">
      <label for="rr">${T("Motivo")}</label><select id="rr">${REASONS.map(([k, l]) => `<option value="${k}">${T(l)}</option>`).join("")}</select>
      <label for="rd">${T("Perché è illegale")}</label><textarea id="rd" required maxlength="2000" rows="4"></textarea>
      <label for="re">${T("La tua email per la risposta (facoltativa)")}</label><input id="re" type="email" maxlength="200">
      <label class="check"><input type="checkbox" id="rok" required> ${T("Dichiaro in buona fede che le informazioni sono corrette e complete.")}</label>
      <div class="row end"><button class="btn">${T("Invia la segnalazione")}</button></div></form></div>
    <div class="card"><h3>${T("Hai già un codice?")}</h3><form id="rs52" class="row"><input id="rc" class="grow" maxlength="12" placeholder="AB12CD34"><button class="btn ghost">${T("Controlla")}</button></form><div id="rsout"></div></div></div>`;
  v.querySelector("#rf52").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter;
    const out = await act(b, () => rpc("report_public", { p_url: v.querySelector("#ru").value, p_reason: v.querySelector("#rr").value,
      p_details: v.querySelector("#rd").value, p_email: v.querySelector("#re").value }));
    if (out?.code) {
      v.querySelector("#rf52").outerHTML = `<p>✓ ${T("Segnalazione ricevuta. Il tuo codice è {0}: conservalo per vedere la risposta.", `<strong translate="no">${esc(out.code)}</strong>`)}</p>`;
    }
  };
  v.querySelector("#rs52").onsubmit = async (e) => {
    e.preventDefault();
    const x = await rpcOr("report_public_status", { p_code: v.querySelector("#rc").value }, null);
    v.querySelector("#rsout").innerHTML = !x ? `<p class="muted">${T("Codice non trovato.")}</p>`
      : `<p>${esc(t(ST[x.status] || x.status))} · ${esc(fmtDay(x.created_at))}</p>${x.decision ? `<p class="small" translate="no">${esc(x.decision)}</p>` : ""}`;
  };
}

// ---------------------------------------------------------------- 18 · report di trasparenza
export async function transparencyPage() {
  setTitle(t("Report di trasparenza"));
  const v = view();
  v.innerHTML = backBar(t("Report di trasparenza"), "#/") + loading();
  const x = await rpcOr("transparency_report", { p_months: 6 }, null);
  if (!x) { v.innerHTML = backBar(t("Report di trasparenza"), "#/") + `<p class="muted center">${T("Non disponibile al momento.")}</p>`; return; }
  const row = (l, n) => `<div class="tile"><span class="small muted">${esc(l)}</span><strong>${esc(String(n ?? 0))}</strong></div>`;
  v.innerHTML = `${backBar(t("Report di trasparenza"), "#/")}<div class="narrow">
    <p class="small muted">${T("Come moderiamo PrintPrompt, dal {0} al {1}. Lo chiede il regolamento europeo sui servizi digitali (DSA).", fmtDay(x.from), fmtDay(x.to))}</p>
    <div class="tiles">${row(t("Segnalazioni dagli utenti"), x.reports)}${row(t("Segnalazioni gestite"), x.reports_resolved)}
      ${row(t("Ore medie per decidere"), x.reports_hours ?? "—")}${row(t("Segnalazioni senza account"), x.public_reports)}
      ${row(t("Account sospesi"), x.suspensions)}${row(t("Richieste di riesame"), x.appeals)}${row(t("Riesami accolti"), x.appeals_accepted)}
      ${row(t("File bloccati dai controlli"), x.files_blocked)}${row(t("Contestazioni sugli ordini"), x.disputes)}</div>
    ${Object.keys(x.reports_by_reason || {}).length ? `<div class="card"><h3>${T("Segnalazioni per motivo")}</h3>${Object.entries(x.reports_by_reason).map(([k, n]) => `<div class="small">${esc(t(k))}: <strong>${n}</strong></div>`).join("")}</div>` : ""}
    <p class="small muted">${T("Usiamo controlli automatici (anche AI) per i file che sembrano armi e per lo spam: ogni blocco può essere contestato e lo riguarda una persona.")}</p>
    <p><a class="btn ghost small" href="#/segnala">🚩 ${T("Segnala un contenuto illegale")}</a></p></div>`;
}

// ---------------------------------------------------------------- 48 · stima regime forfettario
export function forfettarioCard(v, tax) {
  const anchor = v.querySelector("#tax-print")?.closest(".card");
  if (!anchor || !tax) return;
  const income = +tax.income || 0;
  anchor.insertAdjacentHTML("afterend", `<div class="card" id="pp-forf52"><h3>🧮 ${T("Se avessi la partita IVA forfettaria")}</h3>
    <p class="small muted">${T("Stima indicativa su {0} incassati quest'anno. Cambia i numeri come ti dice il commercialista.", euro(income))}</p>
    <div class="row wrap">
      <label class="small">${T("Coefficiente")} <input id="ff-c" type="number" value="67" min="1" max="100" step="1" style="width:70px">%</label>
      <label class="small">${T("Imposta")} <select id="ff-r"><option value="5">5% (${T("primi 5 anni")})</option><option value="15">15%</option></select></label>
      <label class="small">${T("Contributi INPS")} <input id="ff-i" type="number" value="26.07" min="0" max="40" step="0.01" style="width:80px">%</label></div>
    <div id="ff-out" style="margin-top:8px"></div>
    <p class="small muted">${T("67% è il coefficiente delle \"altre attività\" (es. ATECO 32.99). 26,07% è la gestione separata INPS; se sei iscritto come artigiano i contributi sono fissi e diversi. Limite del forfettario: 85.000 € l'anno.")}</p></div>`);
  const $ = (id) => v.querySelector("#" + id);
  const calc = () => {
    const coef = Math.min(100, Math.max(0, +$("ff-c").value || 0)) / 100;
    const imponibile = income * coef;
    const contributi = imponibile * (Math.max(0, +$("ff-i").value || 0) / 100);
    const imposta = Math.max(0, imponibile - contributi) * (+$("ff-r").value / 100);
    $("ff-out").innerHTML = `<p class="small">${T("Reddito imponibile: {0}", euro(imponibile))}<br>${T("Contributi: {0}", euro(contributi))}<br>${T("Imposta sostitutiva: {0}", euro(imposta))}<br>
      <strong>${T("Ti resterebbero circa {0}", euro(income - contributi - imposta))}</strong></p>`;
  };
  ["ff-c", "ff-r", "ff-i"].forEach((id) => $(id).addEventListener("input", calc));
  calc();
}

// ---------------------------------------------------------------- 40 · file STL/3MF aperti dal computer
/** Quando la web app è installata, "Apri con PrintPrompt" su un file .stl/.3mf lo carica subito. */
export function fileLaunch() {
  if (!("launchQueue" in window)) return;
  window.launchQueue.setConsumer(async (params) => {
    const h = params?.files?.[0];
    if (!h) return;
    try {
      const f = await h.getFile();
      const { loadStlFile } = await import("../stl.js");
      const s = await loadStlFile(f);
      state.stl = { name: s.name, file: s.file || f, original: s.original || null, from: s.from || "", parts: s.parts || 1, pos: s.pos, modified: false, unit: "mm", scale: 100, tiny: Math.max(s.info.x, s.info.y, s.info.z) < 5 };
      location.hash = "#/";
      toast(t("Modello pronto: scegli un maker per vedere prezzo e tempi"));
    } catch (e) { toast(errText(e)); }
  });
}

// ---------------------------------------------------------------- admin: conformità
const TABS = [["sellers", "Professionisti"], ["reports", "Segnalazioni pubbliche"], ["appeals", "Riesami"], ["privacy", "Privacy"],
  ["sql", "File SQL"], ["plan", "Limiti del piano"]];

export async function adminCompliance(tab = "sellers") {
  if (requireAccount()) return;
  setTitle(t("Conformità"));
  const v = view();
  const head = `${backBar(t("Conformità"), "#/admin")}<div class="row wrap">${TABS.map(([k, l]) => `<button class="chip${k === tab ? " on" : ""}" data-act="tab" data-id="${k}">${T(l)}</button>`).join("")}</div>`;
  v.innerHTML = head + loading();
  let body = "";
  try {
    if (tab === "sellers") {
      const rows = await rpc("admin_sellers", { p_pending: true });
      body = `<p class="small muted">${T("Maker che dicono di avere la partita IVA. Controlla la P.IVA sul sito VIES dell'Unione europea prima di verificare.")}</p>` +
        table(rows, (r) => [r.display_name, r.business_name, { html: `<a href="https://ec.europa.eu/taxation_customs/vies/" target="_blank" rel="noopener">${esc(r.vat_number)}</a> ${r.vat_ok ? "✓" : "⚠️"}` },
          r.business_address, r.business_email,
          { html: `<button class="btn small" data-act="sOk" data-id="${esc(r.id)}">${T("Verifica")}</button> <button class="btn ghost small" data-act="sNo" data-id="${esc(r.id)}">${T("Da correggere")}</button>` }]);
    } else if (tab === "reports") {
      const rows = await rpc("admin_public_reports", { p_status: "open" });
      body = table(rows, (r) => [fmtWhen(r.created_at), r.code, r.reason, { html: `<a href="${esc(/^https?:/.test(r.url) ? r.url : "#")}" target="_blank" rel="noopener noreferrer">${esc(r.url.slice(0, 80))}</a>` },
        String(r.details).slice(0, 300), r.email,
        { html: `<button class="btn small" data-act="rOk" data-id="${esc(r.id)}">${T("Rimosso")}</button> <button class="btn ghost small" data-act="rNo" data-id="${esc(r.id)}">${T("Archivia")}</button>` }]);
    } else if (tab === "appeals") {
      const rows = await rpc("admin_appeals", { p_status: "open" });
      body = table(rows, (r) => [fmtWhen(r.created_at), r.display_name || String(r.user_id).slice(0, 8), r.subject,
        r.suspended ? t("Sospeso: {0}", r.suspension_reason || "") : "", String(r.message).slice(0, 400),
        { html: `<button class="btn small" data-act="aOk" data-id="${esc(r.id)}">${T("Accogli")}</button> <button class="btn ghost small" data-act="aNo" data-id="${esc(r.id)}">${T("Respingi")}</button>` }]);
    } else if (tab === "privacy") {
      const rows = await rpc("admin_privacy_requests", { p_status: "open" });
      body = `<p class="small muted">${T("Per legge (GDPR) si risponde entro 30 giorni. Per la cancellazione usa Admin → Utenti; per l'accesso manda il file di \"Scarica i miei dati\".")}</p>` +
        table(rows, (r) => [fmtDay(r.created_at), r.display_name || String(r.user_id).slice(0, 8), r.kind, String(r.details).slice(0, 300),
          { html: `<span class="${r.days_left < 7 ? "bad" : ""}">${T("{0} giorni", r.days_left)}</span>` },
          { html: `<button class="btn small" data-act="pOk" data-id="${esc(r.id)}">${T("Fatta")}</button> <button class="btn ghost small" data-act="pNo" data-id="${esc(r.id)}">${T("Respingi")}</button>` }]);
    } else if (tab === "sql") {
      const rows = await rpc("pp_schema_check");
      const miss = (rows || []).filter((r) => !r.ok);
      body = `<p>${miss.length ? `⚠️ ${T("Mancano {0} file: eseguili in ordine nel SQL Editor di Supabase.", miss.length)}` : "✓ " + T("Tutti i file SQL risultano eseguiti.")}</p>` +
        table(rows, (r) => [r.file, r.ok ? "✓" : "✗"]);
    } else if (tab === "plan") {
      const x = await rpc("admin_plan_usage");
      const bar = (l, n, max, pct) => `<p>${esc(l)}: <strong>${n ?? "?"} / ${max} MB</strong> (${pct ?? "?"}%)</p><div class="hbar"><span class="hbar-fill" style="width:${Math.min(100, pct || 0)}%;${pct >= 80 ? "background:#d32f2f" : ""}"></span></div>`;
      body = bar(t("Database"), x.db_mb, x.db_max_mb, x.db_pct) + bar(t("File"), x.storage_mb, x.storage_max_mb, x.storage_pct) +
        `<p class="small muted">${T("Sopra l'80% ricevi un avviso. Se passi al piano Pro cambia i limiti in Admin → Funzioni (plan_db_mb e plan_storage_mb).")}</p>`;
    }
  } catch (e) {
    body = `<p class="bad">${esc(errText(e))}</p><p class="small muted">${T("Serve il codice a due fattori e il file 52_migliorie_terze.sql eseguito su Supabase.")}</p>`;
  }
  v.innerHTML = head + `<div class="card">${body}</div>`;
  const why = async (title, required = true) => (await formBox({ title, fields: [{ id: "w", type: "textarea", label: t("Motivazione (la riceve la persona)"), max: 1000, required }], ok: t("Conferma") }))?.w;
  const run = async (b, fn, k) => { if ((await act(b, fn, t("Fatto"))) !== undefined) adminCompliance(k); };
  wire(v, {
    tab: (k) => adminCompliance(k),
    sOk: async (id, b) => run(b, () => rpc("admin_seller_verify", { p_maker: id, p_ok: true, p_note: "" }), "sellers"),
    sNo: async (id, b) => { const w = await why(t("Cosa va corretto?")); if (w) run(b, () => rpc("admin_seller_verify", { p_maker: id, p_ok: false, p_note: w }), "sellers"); },
    rOk: async (id, b) => { const w = await why(t("Contenuto rimosso: perché?")); if (w) run(b, () => rpc("admin_public_report_close", { p_id: id, p_status: "resolved", p_decision: w }), "reports"); },
    rNo: async (id, b) => { const w = await why(t("Perché archivi la segnalazione?")); if (w) run(b, () => rpc("admin_public_report_close", { p_id: id, p_status: "dismissed", p_decision: w }), "reports"); },
    aOk: async (id, b) => { const w = await why(t("Riesame accolto")); if (w) run(b, () => rpc("admin_appeal_decide", { p_id: id, p_accept: true, p_decision: w }), "appeals"); },
    aNo: async (id, b) => { const w = await why(t("Riesame respinto")); if (w) run(b, () => rpc("admin_appeal_decide", { p_id: id, p_accept: false, p_decision: w }), "appeals"); },
    pOk: async (id, b) => { const w = await why(t("Risposta alla richiesta")); if (w) run(b, () => rpc("admin_privacy_close", { p_id: id, p_status: "done", p_answer: w }), "privacy"); },
    pNo: async (id, b) => { const w = await why(t("Perché la respingi?")); if (w) run(b, () => rpc("admin_privacy_close", { p_id: id, p_status: "rejected", p_answer: w }), "privacy"); },
  });
}
function table(rows, cells) {
  if (!rows?.length) return `<p class="muted">${T("Niente da mostrare.")}</p>`;
  return `<div style="overflow-x:auto"><table class="small"><tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${c && typeof c === "object" ? c.html : esc(c ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
