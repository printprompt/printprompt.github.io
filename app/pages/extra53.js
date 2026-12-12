// PrintPrompt web — migliorie 53 (le restanti del doc "terze 100 migliorie"): carrello, quote tra amici, file digitali,
// posizione in evidenza, domande e voti sugli oggetti, box in abbonamento, guida regali, buono stampabile, "La mia casa",
// reso, firma alla consegna, limite di download, strumenti del maker, pagine pubbliche e strumenti dell'admin.
import {
  sb, state, t, T, esc, num, rpc, rpcOr, toast, errText, formBox, confirmBox, dialog, view, $, backBar, loading, empty,
  setTitle, requireAccount, needAccount, myId, fmtWhen, fmtDay, euro, photo, uploadPhoto, pickFile, saveBlob,
  share, item, lang, UUID, img,
} from "../core.js";

const SITE = "https://printprompt.github.io";
const APP = SITE + "/app/";
const pay = (body) => import("./order.js").then((x) => x.payCall(body));
const qr = (text, size = 600) => `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=10&data=${encodeURIComponent(text)}`;
const PAYABLE = ["accepted", "printing", "ready", "completed"];
const LANG_NAMES = { it: "Italiano", en: "English", es: "Español", fr: "Français", de: "Deutsch", pt: "Português", ro: "Română", ar: "العربية", zh: "中文", uk: "Українська", ru: "Русский", pl: "Polski", sq: "Shqip" };
const hashParams = () => new URLSearchParams(location.hash.split("?")[1] || "");

/** Ritorno da Stripe: conferma il pagamento e pulisce l'indirizzo. */
async function stripeBack(base) {
  const p = hashParams();
  if (p.get("from") === "app") {
    view().innerHTML = `<div class="card narrow center"><p class="big">${p.get("cancelled") ? "↩️" : "✅"}</p>
      <h2>${p.get("cancelled") ? T("Pagamento non completato") : T("Pagamento riuscito")}</h2><p>${T("Puoi chiudere questa pagina e tornare all'app PrintPrompt: lì trovi tutto aggiornato.")}</p></div>`;
    return "app";
  }
  if (p.get("cancelled")) { history.replaceState(null, "", "#" + base); toast(t("Pagamento annullato: non ti è stato addebitato nulla.")); return null; }
  const s = p.get("session");
  if (!s) return null;
  history.replaceState(null, "", "#" + base);
  try {
    const r = await pay({ action: "confirm", session_id: s });
    toast(["paid", "released", "releasing"].includes(r?.status) ? t("Pagamento riuscito") : t("Pagamento non completato"));
    return r;
  } catch (e) { toast(errText(e)); return null; }
}
/** Apre la pagina di Stripe (o paga col credito). Restituisce true se è già pagato. */
async function goPay(body, btn) {
  if (needAccount(t("Per i pagamenti serve un account gratuito."))) return false;
  if (btn) btn.disabled = true;
  try {
    const r = await pay(body);
    if (r?.url) { location.href = r.url; return false; }
    if (r?.paid) { toast(t("Pagato con il tuo credito PrintPrompt")); return true; }
  } catch (e) { toast(errText(e)); }
  if (btn) btn.disabled = false;
  return false;
}
const copyText = async (text) => { try { await navigator.clipboard.writeText(text); toast(t("Copiato")); } catch (_) { prompt(t("Copia il link"), text); } };

// ================================================================ hub "Novità" (#/novita)
export async function hub53() {
  setTitle(t("Novità"));
  const maker = !!state.maker;
  const g = (title, rows) => `<h2 class="sub">${esc(title)}</h2><div class="list menu">${rows.map(([h, i, a, b]) => item(h, i, t(a), b ? t(b) : "")).join("")}</div>`;
  view().innerHTML = `${backBar(t("Novità"), "#/profilo")}<div class="narrow">
    ${g(t("Comprare"), [
      ["#/carrello", "🛒", "Carrello", "Paga più ordini insieme, anche di maker diversi"],
      ["#/file-digitali", "💾", "File digitali comprati", "I file STL con licenza per stamparli da te"],
      ["#/guida-regali", "🎁", "Guida regali", "Oggetti scelti dalle vetrine per la prossima festa"],
      ["#/buono", "🎟️", "Buono regalo da stampare", "PDF con QR da mettere sotto l'albero"],
      ["#/classifica-oggetti", "🏆", "Oggetti più stampati", "Classifica pubblica, aggiornata ogni settimana"],
      ["#/casa", "🏠", "La mia casa", "I tuoi elettrodomestici e i ricambi compatibili"],
      ["#/modellazione", "✏️", "Modellazione a ore", "Le tue richieste di disegno a un maker"],
      ["#/noleggi", "⏲️", "Noleggio di ore-macchina", "Stampanti di FabLab e laboratori a ore"],
      ["#/aperte-condividi", "🔗", "Condividi una richiesta aperta", "Un link per i maker che non sono ancora su PrintPrompt"],
    ])}
    ${g(t("Strumenti"), [
      ["#/strumenti", "🧰", "Strumenti 3D", "Sezione, misure, piatto, scatole, logo SVG, controlli"],
      ["#/cerca-disegno", "✏️", "Cerca disegnando", ""],
      ["#/quale-stampante", "🖨️", "Quale stampante comprare?", ""],
    ])}
    ${maker ? g(t("Per i maker"), [
      ["#/maker-plus", "⭐", "Strumenti del maker", "Evidenza, obiettivo, sedi, campionario, traduzione, fallimenti, bobine"],
      ["#/qr-vetrina", "🔳", "Adesivo con QR per il negozio", ""],
    ]) : ""}
    ${g(t("Account"), [
      ["#/anno", "📅", "Il tuo anno su PrintPrompt", ""],
      ["#/unisci-account", "🔗", "Unisci due account", "Se ti sei iscritto due volte (Google ed email)"],
      ["#/beta", "🧪", "Canale beta", "Prova le funzioni nuove prima degli altri"],
    ])}
    ${g(t("Per tutti"), [
      ["#/prezzi", "📊", "Quanto costa stampare in 3D", "Prezzi medi veri, città per città"],
      ["#/repair-cafe", "🔧", "Repair Café", "Laboratori di riparazione volontari con i maker"],
    ])}
    ${state.me?.is_admin ? g("Admin", [["#/admin-strumenti", "🛠️", "Admin: costi, utenti, query lente, beta", ""]]) : ""}</div>`;
}

// ================================================================ 26 · carrello
export async function cartPage() {
  setTitle(t("Carrello"));
  if (requireAccount()) return;
  if ((await stripeBack("/carrello")) === "app") return;
  const v = view();
  v.innerHTML = `${backBar(t("Carrello"), "#/richieste")}<div class="narrow" id="c">${loading()}</div>`;
  const rows = await rpcOr("my_cart", {}, []);
  if (!rows.length) { $("c").innerHTML = empty("🛒", t("Niente da pagare"), t("Qui trovi gli ordini con l'offerta accettata e ancora da pagare.")); return; }
  $("c").innerHTML = `<p class="muted">${T("Scegli gli ordini da pagare insieme: un solo pagamento, ogni maker riceve la sua parte alla consegna.")}</p>
    <div class="list">${rows.map((r) => `<label class="mrow"><input type="checkbox" data-id="${esc(r.id)}" data-due="${+r.due}" ${r.card_ok ? "checked" : "disabled"}>
      <span class="grow"><strong translate="no">${esc(r.file_name)}</strong><br><span class="small muted" translate="no">${esc(r.maker_name)}</span>
      ${r.card_ok ? "" : `<br><span class="small">${T("Questo maker non riceve pagamenti con carta: accordatevi in chat.")}</span>`}</span><strong>${euro(r.due)}</strong></label>`).join("")}</div>
    <label class="check"><input type="checkbox" id="cr"> ${T("Usa il mio credito PrintPrompt")}</label>
    <p class="big" id="tot"></p>
    <p class="small muted">${T("Se un ordine del carrello viene annullato o rimborsato, i soldi tornano come credito PrintPrompt.")}</p>
    <button class="btn wide" id="go">${T("Paga")}</button>`;
  const sel = () => [...v.querySelectorAll("input[data-id]:checked")];
  const upd = () => { const s = sel(); $("tot").textContent = t("Totale: {0}", euro(s.reduce((a, x) => a + +x.dataset.due, 0))); $("go").disabled = !s.length; };
  v.querySelectorAll("input[data-id]").forEach((x) => (x.onchange = upd));
  upd();
  $("go").onclick = async (ev) => { if (await goPay({ action: "cart", request_ids: sel().map((x) => x.dataset.id), use_credit: $("cr").checked }, ev.currentTarget)) cartPage(); };
}

// ================================================================ 27 · spesa divisa tra amici
export async function sharePage(code) {
  setTitle(t("Quota della stampa"));
  if ((await stripeBack("/quota/" + code)) === "app") return;
  const v = view();
  v.innerHTML = loading();
  const s = await rpcOr("share_info", { p_code: code }, null);
  if (!s) { v.innerHTML = empty("🔗", t("Quota non trovata"), t("Il link è sbagliato o la spesa è stata divisa di nuovo.")); return; }
  v.innerHTML = `<div class="card narrow center"><p class="big">🤝</p>
    <h1>${T("{0} ti chiede una quota", s.owner || t("Un amico"))}</h1>
    <p translate="no">${esc(s.file_name)} · ${esc(s.maker || "")}</p>${s.label ? `<p>${esc(s.label)}</p>` : ""}
    <p class="big">${euro(s.amount)}</p>
    ${s.status === "paid" ? `<p class="good">✅ ${T("Questa quota è già pagata.")}</p>`
      : `<button class="btn wide" id="go">${T("Paga la mia quota")}</button>
         <p class="small muted">${T("Paghi con carta su Stripe. I soldi vanno a chi ha diviso la spesa e pagano la stampa quando tutte le quote sono arrivate. Se la stampa viene annullata, restano come suo credito PrintPrompt: mettetevi d'accordo tra voi.")}</p>`}</div>`;
  $("go")?.addEventListener("click", (ev) => goPay({ action: "share_pay", code: s.code }, ev.currentTarget));
}
async function shareDialog(id, due) {
  const old = await rpcOr("my_shares", { p_request: id }, []);
  const link = (c) => `${APP}#/quota/${c}`;
  const list = (rows) => rows.map((x) => `<div class="mrow"><span class="grow">${esc(x.label || t("Quota"))} · <strong>${euro(x.amount)}</strong> · ${x.status === "paid" ? "✅ " + T("pagata") : T("da pagare")}</span>
    ${x.status === "open" ? `<button class="btn ghost small" data-c="${esc(x.code)}">${T("Copia link")}</button>` : ""}</div>`).join("");
  const d = dialog(`<h2>${T("Dividi la spesa")}</h2>
    ${old.length ? `<div class="list">${list(old)}</div><hr>` : ""}
    <p class="muted">${T("Da pagare: {0}. Ognuno riceve un link e paga la sua parte con la carta; quando sono pagate tutte, la stampa risulta pagata.", euro(due))}</p>
    <label>${T("In quante parti")}</label><input type="number" id="n" min="2" max="10" value="2">
    <label>${T("Nomi (facoltativi, separati da virgola)")}</label><input id="nm" maxlength="300" placeholder="${T("Es. Marco, Giulia")}">
    <div class="row end"><button class="btn ghost" id="no">${T("Chiudi")}</button><button class="btn" id="ok">${T("Crea i link")}</button></div><div id="out"></div>`);
  const wireCopy = () => d.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => (navigator.share ? share(t("La mia quota della stampa 3D"), link(b.dataset.c)) : copyText(link(b.dataset.c)))));
  wireCopy();
  d.querySelector("#no").onclick = () => d.close();
  d.querySelector("#ok").onclick = async () => {
    try {
      const rows = await rpc("share_create", { p_request: id, p_parts: +d.querySelector("#n").value, p_labels: d.querySelector("#nm").value.split(",").map((x) => x.trim()) });
      d.querySelector("#out").innerHTML = `<div class="list">${list(rows)}</div>`;
      wireCopy();
    } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ 39 · richiesta aperta condivisa
export async function openPublic(code) {
  setTitle(t("Richiesta di stampa 3D"));
  const v = view();
  v.innerHTML = loading();
  const o = await rpcOr("open_request_public", { p_code: code }, null);
  if (!o) { v.innerHTML = empty("🔗", t("Richiesta non più aperta"), t("Il cliente ha già scelto un maker o l'ha chiusa.")); return; }
  const size = (o.size || []).filter((x) => x != null);
  v.innerHTML = `<div class="card narrow"><h1>${T("Cerco qualcuno che mi stampi questo pezzo")}</h1>
    <p>📍 ${esc(o.city || t("Italia"))} · ${esc(o.material)}${o.color ? " · " + esc(o.color) : ""} · ${T("{0} pezzi", o.quantity)} · ${o.delivery === "shipping" ? T("Spedizione") : T("Ritiro di persona")}</p>
    ${size.length === 3 ? `<p>📐 ${esc(size.map((x) => num(x, 0)).join(" × "))} mm${o.volume ? " · " + esc(num(o.volume, 1)) + " cm³" : ""}</p>` : ""}
    ${o.notes ? `<p translate="no">${esc(o.notes)}</p>` : ""}
    <p class="small muted">${T("Pubblicata {0}. Il file si vede dopo l'iscrizione come maker.", fmtWhen(o.created_at))}</p>
    <div class="row wrap"><a class="btn" href="#/maker/profilo">${T("Sono un maker: iscrivimi e fai un'offerta")}</a>${state.maker ? `<a class="btn ghost" href="#/aperte">${T("Vedi le richieste aperte")}</a>` : ""}</div></div>`;
}
export async function openShareList() {
  setTitle(t("Condividi una richiesta aperta"));
  if (requireAccount()) return;
  const v = view();
  v.innerHTML = `${backBar(t("Condividi una richiesta aperta"), "#/novita")}<div class="narrow" id="l">${loading()}</div>`;
  const { data } = await sb.from("open_requests").select("id, file_name, material, city, created_at").eq("customer_id", myId()).eq("status", "open").order("created_at", { ascending: false });
  $("l").innerHTML = (data || []).length ? `<p class="muted">${T("Il link mostra solo materiale, misure e città: niente file e niente indirizzo.")}</p><div class="list">${data.map((o) =>
    `<div class="mrow"><span class="grow"><strong translate="no">${esc(o.file_name)}</strong><br><span class="small muted">${esc(o.material)} · ${esc(o.city || "")}</span></span>
      <button class="btn small" data-id="${esc(o.id)}">🔗 ${T("Link")}</button></div>`).join("")}</div>`
    : empty("📣", t("Nessuna richiesta aperta"), "", `<a class="btn" href="#/aperte/nuova">${T("Nuova richiesta aperta")}</a>`);
  $("l").querySelectorAll("[data-id]").forEach((b) => (b.onclick = async () => {
    try { const c = await rpc("open_request_share", { p_id: b.dataset.id }); const url = `${APP}#/aperta/${c}`; navigator.share ? share(t("Mi stampi questo pezzo in 3D?"), url) : copyText(url); } catch (e) { toast(errText(e)); }
  }));
}

// ================================================================ 32 · file digitali
export async function myDigital() {
  setTitle(t("File digitali"));
  if (requireAccount()) return;
  if ((await stripeBack("/file-digitali")) === "app") return;
  const v = view();
  v.innerHTML = `${backBar(t("File digitali comprati"), "#/novita")}<div class="narrow" id="l">${loading()}</div>`;
  const rows = await rpcOr("my_digital", {}, []);
  $("l").innerHTML = rows.length ? `<div class="list">${rows.map((r) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(r.title)}</strong><br>
    <span class="small muted"><span translate="no">${esc(r.maker_name)}</span> · ${r.license === "commerciale" ? T("Licenza commerciale") : T("Licenza per uso personale")} · ${esc(fmtDay(r.bought_at))}</span></span>
    <button class="btn small" data-p="${esc(r.path)}">⬇️ ${T("Scarica")}</button></div>`).join("")}</div>
    <p class="small muted">${T("Licenza personale: puoi stamparlo tu o farlo stampare per te, non rivenderlo né condividere il file.")}</p>`
    : empty("💾", t("Nessun file comprato"), t("Nelle vetrine, gli oggetti con \"File STL\" si possono comprare come file da stampare."));
  $("l").querySelectorAll("[data-p]").forEach((b) => (b.onclick = async () => {
    const { data, error } = await sb.storage.from("digital-files").createSignedUrl(b.dataset.p, 120, { download: true });
    if (error) return toast(errText(error));
    location.href = data.signedUrl;
  }));
}

// ================================================================ vetrina: 28 domande · 29 voto · 31 box · 32 file · 54 designer · 52 traduzione
export async function itemExtras53(v, it) {
  const box = document.createElement("div");
  box.id = "x53";
  v.appendChild(box);
  const mine = it.maker_id === myId();
  const [rating, qs, designer, tr] = await Promise.all([
    rpcOr("item_rating", { p_item: it.id }, null),
    rpcOr("item_questions_list", { p_item: it.id }, []),
    it.designer_id ? sb.from("makers").select("display_name, handle").eq("id", it.designer_id).maybeSingle().then((r) => r.data) : null,
    lang !== "it" ? sb.from("maker_translations").select("data").eq("maker_id", it.maker_id).eq("lang", lang).maybeSingle().then((r) => r.data?.data) : null,
  ]);
  const ti = tr?.items?.[it.id];
  box.innerHTML = `
    ${ti ? `<div class="card"><p class="small muted">🌐 ${T("Traduzione automatica")}</p><p><strong>${esc(ti.title || "")}</strong></p><p>${esc(ti.description || "")}</p></div>` : ""}
    ${rating?.count ? `<p>⭐ ${esc(num(rating.avg, 1))} · ${T("{0} voti sull'oggetto", rating.count)}</p>` : ""}
    ${designer ? `<p class="small">✏️ ${T("Modello disegnato da")} <a href="#/@${esc(designer.handle || "")}" translate="no">${esc(designer.display_name)}</a> · ${T("riceve una parte di ogni vendita")}</p>` : ""}
    <div class="row wrap">
      ${it.digital_path && +it.digital_price > 0 && !mine ? `<button class="btn ghost" id="dig">💾 ${T("Compra il file STL ({0})", euro(it.digital_price))}</button>` : ""}
      ${it.is_box && !mine ? `<button class="btn ghost" id="sub">📦 ${T("Abbonati: uno al mese")}</button>` : ""}
    </div>
    ${it.digital_path && +it.digital_price > 0 ? `<p class="small muted">${it.digital_license === "commerciale" ? T("Licenza commerciale: puoi vendere le stampe.") : T("Licenza per uso personale.")}</p>` : ""}
    ${rating?.latest?.length ? `<details><summary>${T("Commenti sull'oggetto")}</summary>${rating.latest.map((r) => `<p class="small">${"★".repeat(r.rating)} <span translate="no">${esc(r.comment)}</span> · ${esc(r.name)}</p>`).join("")}</details>` : ""}
    <h2 class="sub">${T("Domande e risposte")}</h2>
    <div id="qs">${qs.length ? qs.map((q) => `<div class="card"><p><strong>${T("D:")}</strong> <span translate="no">${esc(q.question)}</span></p>
      ${q.answer ? `<p><strong>${T("R:")}</strong> <span translate="no">${esc(q.answer)}</span></p>` : mine ? `<button class="btn small" data-a="${esc(q.id)}">${T("Rispondi")}</button>` : `<p class="small muted">${T("In attesa della risposta del maker")}</p>`}</div>`).join("")
      : `<p class="muted small">${T("Ancora nessuna domanda.")}</p>`}</div>
    ${mine ? "" : `<form id="ask" class="row"><input id="aq" class="grow" maxlength="300" minlength="3" required placeholder="${T("Fai una domanda pubblica al maker")}"><button class="btn">${T("Invia")}</button></form>`}`;
  $("dig")?.addEventListener("click", (ev) => goPay({ action: "digital", item_id: it.id }, ev.currentTarget).then((ok) => ok && (location.hash = "#/file-digitali")));
  $("sub")?.addEventListener("click", async () => {
    if (needAccount()) return;
    const variants = Array.isArray(it.variants) ? it.variants : [];
    if (!(await confirmBox({ title: t("Abbonarti a {0}?", it.title), text: t("Ogni 30 giorni parte un ordine al maker al prezzo della vetrina, che confermi e paghi come gli altri. Lo fermi quando vuoi in Ordini ricorrenti.") }))) return;
    try { await rpc("box_subscribe", { p_item: it.id, p_variant: variants[0]?.name ?? null }); toast(t("Abbonamento attivo")); } catch (e) { toast(errText(e)); }
  });
  box.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
    const r = await formBox({ title: t("Rispondi"), text: t("La risposta è pubblica."), fields: [{ id: "x", type: "textarea", max: 600, required: true }], ok: t("Pubblica") });
    if (!r) return;
    try { await rpc("item_answer", { p_id: b.dataset.a, p_answer: r.x }); itemReload(v, it); } catch (e) { toast(errText(e)); }
  }));
  $("ask")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (needAccount(t("Per fare domande serve un account gratuito."))) return;
    try { await rpc("item_ask", { p_item: it.id, p_question: $("aq").value.trim() }); toast(t("Domanda inviata: ti avvisiamo quando il maker risponde")); itemReload(v, it); } catch (e) { toast(errText(e)); }
  });
}
function itemReload(v, it) { v.querySelector("#x53")?.remove(); itemExtras53(v, it); }

// ================================================================ pagina del maker: 44 45 52 53 42 57 37 62 83
export async function makerExtras53(v, id) {
  const [x, sites, sw, tr] = await Promise.all([
    rpcOr("maker_extra53", { p_maker: id }, null),
    sb.from("maker_sites").select("name, city").eq("maker_id", id).then((r) => r.data || []),
    sb.from("maker_swatches").select("id, material, color, finish, photo_path").eq("maker_id", id).order("created_at").then((r) => r.data || []),
    lang !== "it" ? sb.from("maker_translations").select("data").eq("maker_id", id).eq("lang", lang).maybeSingle().then((r) => r.data?.data) : null,
  ]);
  if (!x) return;
  const langs = (x.languages || []).filter((l) => l !== "it");
  const badges = [
    x.featured ? `<span class="chip">⭐ ${T("In evidenza")}</span>` : "",
    x.accessible ? `<span class="chip">♿ ${T("Sede accessibile")}</span>` : "",
    langs.length ? `<span class="chip">🗣️ ${esc(langs.map((l) => LANG_NAMES[l] || l).join(", "))}</span>` : "",
    x.repair_cafe ? `<a class="chip" href="#/repair-cafe">🔧 Repair Café</a>` : "",
  ].join("");
  const box = document.createElement("div");
  box.id = "x53m";
  box.innerHTML = `${badges ? `<div class="row wrap">${badges}</div>` : ""}
    ${tr?.bio ? `<div class="card"><p class="small muted">🌐 ${T("Traduzione automatica")}</p><p>${esc(tr.bio)}</p></div>` : ""}
    ${sites.length ? `<p class="small">📍 ${T("Altre sedi")}: ${esc(sites.map((s) => s.name + (s.city ? " (" + s.city + ")" : "")).join(" · "))}</p>` : ""}
    ${x.rent_hourly ? `<div class="card"><h3>⏲️ ${T("Noleggio della stampante")}: ${euro(x.rent_hourly)}/${T("ora")}</h3>${x.rent_note ? `<p translate="no">${esc(x.rent_note)}</p>` : ""}
      <button class="btn small" id="rent">${T("Prenota")}</button></div>` : ""}
    ${x.design_hourly ? `<div class="card"><h3>✏️ ${T("Modellazione su richiesta")}: ${euro(x.design_hourly)}/${T("ora")}</h3>
      <p class="small muted">${T("Non hai il file? Descrivi il pezzo: il maker ti dice quante ore servono per disegnarlo.")}</p><button class="btn small" id="design">${T("Chiedi la modellazione")}</button></div>` : ""}
    ${sw.length ? `<h2 class="sub">${T("Campionario dei materiali")}</h2><div class="photos">${sw.map((s) =>
      `<figure style="margin:0">${img(s.photo_path, "width:140px;height:140px;object-fit:cover;border-radius:10px", "140px")}<figcaption class="small">${esc([s.material, s.color, s.finish].filter(Boolean).join(" · "))}</figcaption></figure>`).join("")}</div>` : ""}`;
  const anchor = v.querySelector(".backbar") || v.firstElementChild;
  anchor ? anchor.insertAdjacentElement("afterend", box) : v.prepend(box);
  $("rent")?.addEventListener("click", async () => {
    if (needAccount()) return;
    const r = await formBox({ title: t("Prenota la stampante"), fields: [
      { id: "day", label: t("Giorno"), type: "date", required: true },
      { id: "hours", label: t("Ore"), type: "number", value: 2, min: 0.5, maxv: 12, step: 0.5, required: true },
      { id: "note", label: t("Cosa vuoi stampare (facoltativo)"), type: "textarea", max: 300 }], ok: t("Invia la richiesta") });
    if (!r) return;
    try { await rpc("rent_request", { p_maker: id, p_day: r.day, p_hours: r.hours, p_note: r.note }); toast(t("Richiesta inviata: ti avvisiamo quando il laboratorio risponde")); } catch (e) { toast(errText(e)); }
  });
  $("design")?.addEventListener("click", async () => {
    if (needAccount()) return;
    const r = await formBox({ title: t("Chiedi la modellazione"), fields: [
      { id: "d", label: t("Descrivi il pezzo: a cosa serve e le misure che conosci"), type: "textarea", max: 1500, required: true },
      { id: "p", label: t("Aggiungo una foto o uno schizzo"), type: "checkbox" }], ok: t("Invia") });
    if (!r) return;
    try {
      let path = null;
      if (r.p) { const f = await pickFile("image/*"); if (f) path = await uploadPhoto(f, "modellazione"); }
      await rpc("design_request_create", { p_maker: id, p_description: r.d, p_photo: path });
      toast(t("Richiesta inviata"));
      location.hash = "#/modellazione";
    } catch (e) { toast(errText(e)); }
  });
}

// ================================================================ richiesta: 2 23 27 29 36 38 43 46 60 70
export async function requestExtras53(ctx) {
  const { id, me } = ctx;
  const { data: r } = await sb.from("print_requests")
    .select("id, status, customer_id, maker_id, file_name, for_small_children, design_link, own_material, queue_pct, shop_item_id, delivery, offer_price")
    .eq("id", id).maybeSingle();
  const host = $("cards");
  if (!r || !host) return;
  const isC = r.customer_id === me, isM = r.maker_id === me;
  const [dl, ret, sig, mx] = await Promise.all([
    rpcOr("file_downloads_info", { p_request: id }, null),
    sb.from("request_returns").select("*").eq("request_id", id).maybeSingle().then((x) => x.data),
    sb.from("delivery_signatures").select("signer_name, strokes, created_at").eq("request_id", id).maybeSingle().then((x) => x.data),
    r.maker_id ? rpcOr("maker_extra53", { p_maker: r.maker_id }, null) : null,
  ]);
  host.querySelector("#x53r")?.remove();
  const el = document.createElement("div");
  el.id = "x53r";
  const pre = ["sent", "offered"].includes(r.status);
  const retText = { requested: t("Reso chiesto: aspetta la risposta del maker"), accepted: t("Reso accettato: rispedisci il pezzo"), refused: t("Reso rifiutato"),
    shipped: t("Pezzo rispedito al maker"), received: t("Il maker ha ricevuto il pezzo"), refunded: t("Rimborsato") };
  el.innerHTML = `
    ${r.for_small_children ? `<div class="card warn"><p>⚠️ <strong>${T("Oggetto per bambini sotto i 3 anni")}</strong>: ${T("niente parti più piccole di 3 cm che si possono staccare (rischio soffocamento), bordi lisci, materiali sicuri (PLA o PETG senza additivi).")}</p></div>` : ""}
    ${r.queue_pct > 0 ? `<p class="small">⏳ ${T("Prezzo +{0}% perché il maker ha la coda piena in questo periodo.", r.queue_pct)}</p>` : ""}
    ${r.design_link ? `<p class="small">🔗 ${T("Progetto")}: <a href="${esc(r.design_link)}" target="_blank" rel="noopener noreferrer nofollow">${esc(r.design_link.replace(/^https:\/\//, "").slice(0, 60))}</a></p>` : ""}
    ${mx?.own_material_pct > 0 && (r.own_material || (isC && pre)) ? `<p class="small">🧵 ${r.own_material ? T("Il cliente porta il suo filamento: sconto del {0}%.", mx.own_material_pct) : ""}
      ${isC && pre ? `<label class="check"><input type="checkbox" id="own"${r.own_material ? " checked" : ""}> ${T("Porto io il filamento (sconto {0}%)", mx.own_material_pct)}</label>` : ""}</p>` : ""}
    ${dl && dl.left != null ? `<p class="small">📥 ${isM ? T("Download del file rimasti: {0}", dl.left) : T("Download del file usati dal maker: {0}", dl.used)}
      ${isM && dl.left === 0 ? `<button class="btn small" id="dlask">${T("Chiedi altri download")}</button>` : ""}
      ${isC && r.maker_id ? `<button class="btn ghost small" id="dlgrant">${dl.asked_at ? "🔔 " : ""}${T("Dai altri download")}</button>` : ""}</p>` : ""}
    ${ret ? `<div class="card"><h3>↩️ ${T("Reso")}</h3><p>${esc(retText[ret.status] || ret.status)}</p><p class="small" translate="no">${esc(ret.reason)}</p>
      ${ret.maker_note ? `<p class="small">${T("Maker")}: <span translate="no">${esc(ret.maker_note)}</span></p>` : ""}${ret.refund_note ? `<p class="small">${esc(ret.refund_note)}</p>` : ""}
      <div class="row wrap">${isM && ret.status === "requested" ? `<button class="btn small" data-ret="accept">${T("Accetta il reso")}</button><button class="btn ghost small" data-ret="refuse">${T("Rifiuta")}</button>` : ""}
      ${isC && ret.status === "accepted" ? `<button class="btn small" data-ret="shipped">${T("L'ho rispedito")}</button>` : ""}
      ${isM && ["accepted", "shipped"].includes(ret.status) ? `<button class="btn small" data-ret="received">${T("Ho ricevuto il pezzo")}</button>` : ""}</div></div>` : ""}
    ${sig ? `<div class="card"><p class="small">✍️ ${T("Consegna firmata da {0} · {1}", sig.signer_name, fmtWhen(sig.created_at))}</p>${sigSvg(sig.strokes)}</div>` : ""}
    <div class="row wrap">
      ${isC && pre ? `<label class="chip"><input type="checkbox" id="kids"${r.for_small_children ? " checked" : ""}> 👶 ${T("È per bambini sotto i 3 anni")}</label>` : ""}
      ${isC ? `<button class="btn ghost small" id="link">🔗 ${r.design_link ? T("Cambia link al progetto") : T("Link Tinkercad / Onshape")}</button>` : ""}
      ${isC && PAYABLE.includes(r.status) && +r.offer_price > 0 ? `<button class="btn ghost small" id="split">🤝 ${T("Dividi la spesa")}</button><a class="btn ghost small" href="#/carrello">🛒 ${T("Carrello")}</a>` : ""}
      ${isC && r.shop_item_id && r.status === "completed" ? `<button class="btn ghost small" id="ivote">⭐ ${T("Vota l'oggetto")}</button>` : ""}
      ${isC && !ret && ["ready", "completed"].includes(r.status) ? `<button class="btn ghost small" id="ret">↩️ ${T("Chiedi un reso")}</button>` : ""}
      ${isM && !sig && ["ready", "completed"].includes(r.status) ? `<button class="btn ghost small" id="sign">✍️ ${T("Firma alla consegna")}</button>` : ""}
      <a class="btn ghost small" href="#/strumenti/sezione?r=${esc(id)}">✂️ ${T("Sezione e note sul modello")}</a>
    </div>`;
  host.appendChild(el);
  const again = () => requestExtras53(ctx);
  $("own")?.addEventListener("change", async (e) => { try { await rpc("request_own_material", { p_id: id, p_on: e.target.checked }); } catch (er) { toast(errText(er)); e.target.checked = !e.target.checked; } });
  $("kids")?.addEventListener("change", async (e) => { try { await rpc("request_small_children", { p_id: id, p_on: e.target.checked }); again(); } catch (er) { toast(errText(er)); } });
  $("dlask")?.addEventListener("click", async () => { try { await rpc("file_downloads_ask", { p_request: id }); toast(t("Richiesta inviata al cliente")); } catch (e) { toast(errText(e)); } });
  $("dlgrant")?.addEventListener("click", async () => {
    const f = await formBox({ title: t("Dai altri download al maker"), text: t("Ogni maker può scaricare il tuo file 5 volte: è una protezione contro chi lo copia."), fields: [{ id: "n", label: t("Quanti in più"), type: "number", value: 3, min: 1, maxv: 20 }], ok: t("Dai") });
    if (!f) return;
    try { await rpc("file_downloads_grant", { p_request: id, p_extra: Math.round(f.n) }); toast(t("Fatto")); again(); } catch (e) { toast(errText(e)); }
  });
  $("link")?.addEventListener("click", async () => {
    const f = await formBox({ title: t("Link al progetto"), text: t("Incolla il link di condivisione di Tinkercad o Onshape: il maker apre il progetto ed esporta il file. Il file STL resta il modo più sicuro."),
      fields: [{ id: "u", label: "URL", value: r.design_link || "", max: 300, placeholder: "https://www.tinkercad.com/things/…" }] });
    if (!f) return;
    try { await rpc("request_design_link", { p_id: id, p_url: f.u }); again(); } catch (e) { toast(errText(e)); }
  });
  $("split")?.addEventListener("click", async () => {
    const { data: pays } = await sb.from("payments").select("kind, amount, status").eq("request_id", id);
    const paid = (pays || []).filter((p) => p.kind !== "tip" && ["paid", "releasing", "released"].includes(p.status)).reduce((a, p) => a + +p.amount, 0);
    shareDialog(id, Math.max(0, +r.offer_price - paid));
  });
  $("ivote")?.addEventListener("click", async () => {
    const f = await formBox({ title: t("Vota l'oggetto"), text: t("Il voto all'oggetto è diverso da quello al maker: aiuta chi lo compra dopo di te."),
      fields: [{ id: "s", label: t("Voto"), type: "select", value: 5, options: [5, 4, 3, 2, 1].map((n) => [n, "★".repeat(n)]) }, { id: "c", label: t("Commento (facoltativo)"), type: "textarea", max: 400 }] });
    if (!f) return;
    try { await rpc("item_review_submit", { p_request: id, p_rating: +f.s, p_comment: f.c }); toast(t("Grazie per il voto")); } catch (e) { toast(errText(e)); }
  });
  $("ret")?.addEventListener("click", async () => {
    const f = await formBox({ title: t("Chiedi un reso"), text: t("Entro 14 giorni dalla consegna. Se il maker accetta rispedisci il pezzo: quando lo riceve, il rimborso parte da solo se il pagamento è ancora trattenuto da PrintPrompt."),
      fields: [{ id: "r", label: t("Cosa non va"), type: "textarea", max: 600, required: true }, { id: "p", label: t("Aggiungo una foto"), type: "checkbox", value: true }], ok: t("Chiedi il reso") });
    if (!f) return;
    try {
      let path = null;
      if (f.p) {
        const file = await pickFile("image/*");
        if (file) {
          const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
          c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
          const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
          path = `${me}/chat/${crypto.randomUUID()}.jpg`;
          const { error } = await sb.storage.from("request-files").upload(path, blob, { contentType: "image/jpeg" });
          if (error) throw error;
          await rpc("request_message_file", { p_id: id, p_path: path, p_name: "reso.jpg", p_size: blob.size, p_mime: "image/jpeg", p_caption: t("Foto per il reso") });
        }
      }
      await rpc("return_request", { p_id: id, p_reason: f.r, p_photo: path });
      toast(t("Reso chiesto"));
      ctx.reload();
    } catch (e) { toast(errText(e)); }
  });
  el.querySelectorAll("[data-ret]").forEach((b) => (b.onclick = async () => {
    const a = b.dataset.ret;
    let text = "";
    if (a === "accept" || a === "refuse" || a === "shipped") {
      const f = await formBox({ title: a === "shipped" ? t("Codice di tracciamento (facoltativo)") : a === "refuse" ? t("Perché rifiuti il reso?") : t("Indirizzo o istruzioni per rispedire"),
        fields: [{ id: "x", type: a === "shipped" ? "text" : "textarea", max: a === "shipped" ? 80 : 400, required: a === "refuse" }] });
      if (!f) return;
      text = f.x;
    } else if (!(await confirmBox({ title: t("Hai ricevuto il pezzo?"), text: t("Se il pagamento è ancora trattenuto, il cliente viene rimborsato in automatico; altrimenti rimborsalo tu direttamente.") }))) return;
    try { await rpc("return_update", { p_id: id, p_action: a, p_text: text }); ctx.reload(); } catch (e) { toast(errText(e)); }
  }));
  $("sign")?.addEventListener("click", () => signDialog(id, ctx.reload));
}

function sigSvg(strokes) {
  if (!Array.isArray(strokes)) return "";
  const paths = strokes.map((s) => (Array.isArray(s) ? s.filter((p) => Array.isArray(p)).map((p, i) => `${i ? "L" : "M"}${+p[0] || 0} ${+p[1] || 0}`).join(" ") : "")).join(" ");
  return `<svg viewBox="0 0 1000 400" style="width:100%;max-width:360px;background:#fff;border-radius:8px"><path d="${esc(paths)}" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/></svg>`;
}
function signDialog(id, done) {
  const d = dialog(`<h2>${T("Firma del cliente")}</h2><p class="small muted">${T("Fai firmare il cliente qui sul telefono quando gli consegni il pezzo: è una prova in caso di contestazione.")}</p>
    <label>${T("Nome di chi ritira")}</label><input id="nm" maxlength="80" required>
    <canvas id="sg" width="1000" height="400" style="width:100%;background:#fff;border:1px solid #ccc;border-radius:10px;touch-action:none"></canvas>
    <div class="row end"><button class="btn ghost" id="cl">${T("Cancella")}</button><button class="btn" id="ok">${T("Salva la firma")}</button></div>`, { wide: true });
  const cv = d.querySelector("#sg"), ctx = cv.getContext("2d");
  let strokes = [], cur = null;
  const at = (ev) => { const r = cv.getBoundingClientRect(); return [Math.round((ev.clientX - r.left) * 1000 / r.width), Math.round((ev.clientY - r.top) * 400 / r.height)]; };
  cv.onpointerdown = (ev) => { cur = [at(ev)]; strokes.push(cur); cv.setPointerCapture(ev.pointerId); };
  cv.onpointermove = (ev) => {
    if (!cur) return;
    const p = at(ev), q = cur[cur.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 4) return;
    cur.push(p);
    ctx.strokeStyle = "#111"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
  };
  cv.onpointerup = () => (cur = null);
  d.querySelector("#cl").onclick = () => { strokes = []; ctx.clearRect(0, 0, 1000, 400); };
  d.querySelector("#ok").onclick = async () => {
    const name = d.querySelector("#nm").value.trim();
    if (name.length < 2) return toast(t("Scrivi il nome di chi ritira."));
    if (strokes.flat().length < 10) return toast(t("Manca la firma."));
    try { await rpc("delivery_sign", { p_id: id, p_name: name, p_strokes: strokes }); d.close(); toast(t("Firma salvata")); done?.(); } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ Esplora: 44 45 57 62
/** Dati in più per Esplora: accessibile, lingue, in evidenza e altre sedi nella zona. */
export async function exploreData53(ids, lat, lng, km) {
  const [ex, sites] = await Promise.all([
    ids.length ? rpcOr("explore_extras", { p_ids: ids.slice(0, 300) }, []) : [],
    rpcOr("maker_sites_near", { p_lat: lat, p_lng: lng, p_km: Math.min(300, km) }, []),
  ]);
  return { ex: Object.fromEntries(ex.map((x) => [x.id, x])), sites };
}

// ================================================================ 33 · guida regali
const SEASONS = [["natale", "Natale"], ["sanvalentino", "San Valentino"], ["mamma", "Festa della mamma"], ["papa", "Festa del papà"], ["compleanno", "Compleanno"]];
export async function giftGuide() {
  setTitle(t("Guida regali"));
  const s = hashParams().get("s") || "";
  const v = view();
  v.innerHTML = `${backBar(t("Guida regali"), "#/novita")}<div class="row wrap">${SEASONS.map(([k, l]) => `<a class="chip${k === s ? " on" : ""}" href="#/guida-regali?s=${k}">${T(l)}</a>`).join("")}</div><div id="g">${loading()}</div>`;
  const rows = await rpcOr("gift_guide", { p_season: s || null }, []);
  $("g").innerHTML = rows.length ? `<div class="grid">${rows.map((r) => `<a class="card" href="#/o/${esc(r.id)}">${img(r.photo_path, "width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px")}
    <strong translate="no">${esc(r.title)}</strong><br><span class="small muted" translate="no">${esc(r.maker_name)} · ${esc(r.city || "")}</span><br><strong>${euro(r.price)}</strong></a>`).join("")}</div>`
    : empty("🎁", t("Ancora nessun oggetto per questa festa"), t("I maker possono segnare i loro oggetti come idee regalo nella vetrina."));
}

// ================================================================ 34 · buono regalo stampabile
export async function voucherPage(code) {
  setTitle(t("Buono regalo da stampare"));
  if (requireAccount()) return;
  const v = view();
  const cards = await rpcOr("my_gift_cards", {}, []);
  const c = code ? cards.find((x) => x.code === code) : null;
  if (!c) {
    v.innerHTML = `${backBar(t("Buono regalo da stampare"), "#/novita")}<div class="narrow">${cards.length ? `<div class="list">${cards.map((x) =>
      item(`#/buono/${x.code}`, "🎟️", `${euro(x.amount)}${x.to_name ? " · " + x.to_name : ""}`, x.status === "active" ? t("Da usare") : t("Già usato"))).join("")}</div>`
      : empty("🎟️", t("Nessun buono comprato"), "", `<a class="btn" href="#/pagamenti">${T("Compra un buono")}</a>`)}</div>`;
    return;
  }
  const url = `${APP}#/pagamenti`;
  v.innerHTML = `<div class="noprint">${backBar(t("Buono regalo da stampare"), "#/buono")}<p class="muted">${T("Stampa questa pagina (anche in PDF) e mettila in una busta.")}</p>
    <button class="btn" id="pr">🖨️ ${T("Stampa o salva in PDF")}</button></div>
    <div class="card" style="max-width:640px;margin:16px auto;border:3px dashed #1565c0;text-align:center;padding:28px">
      <p style="font-size:1.1rem;letter-spacing:.2em">PRINTPROMPT</p><h1 style="font-size:2.2rem;margin:.2em 0">${T("Buono regalo")}</h1>
      <p style="font-size:3rem;font-weight:800;margin:.1em 0">${euro(c.amount)}</p>
      ${c.to_name ? `<p class="big">${T("Per {0}", c.to_name)}</p>` : ""}${c.message ? `<p translate="no"><em>${esc(c.message)}</em></p>` : ""}
      <p>${T("Da usare per farti stampare in 3D quello che vuoi da un maker vicino a te.")}</p>
      <img src="${esc(qr(url, 300))}" alt="" width="180" height="180">
      <p style="font-family:monospace;font-size:1.6rem;letter-spacing:.15em">${esc(c.code)}</p>
      <p class="small">${T("Apri printprompt.github.io/app → Pagamenti → Buoni e scrivi il codice.")}</p></div>`;
  $("pr").onclick = () => window.print();
}

// ================================================================ 84 · adesivo con QR per la vetrina
export async function qrSticker() {
  setTitle(t("Adesivo con QR"));
  if (requireAccount()) return;
  const m = state.maker;
  if (!m) { view().innerHTML = empty("🔳", t("Solo per i maker"), "", `<a class="btn" href="#/maker/profilo">${T("Diventa maker")}</a>`); return; }
  const url = m.handle ? `${SITE}/@${m.handle}` : `${APP}#/m/${m.id}`;
  view().innerHTML = `<div class="noprint">${backBar(t("Adesivo con QR per il negozio"), "#/novita")}<p class="muted">${T("Stampalo su carta adesiva o plastificalo: chi lo inquadra apre il tuo profilo.")}</p>
    <button class="btn" id="pr">🖨️ ${T("Stampa")}</button></div>
    <div style="display:flex;flex-wrap:wrap;gap:16px;justify-content:center">${[0, 1].map(() => `<div class="card" style="width:9cm;text-align:center;border:2px solid #1565c0;padding:14px">
      <p style="font-weight:800;font-size:1.3rem;margin:0">${T("Stampa 3D qui")}</p>
      <img src="${esc(qr(url, 400))}" alt="" style="width:6cm;height:6cm">
      <p style="margin:0" translate="no"><strong>${esc(m.display_name)}</strong></p><p class="small" style="margin:0">${T("Inquadra e chiedi un preventivo su PrintPrompt")}</p></div>`).join("")}</div>`;
  $("pr").onclick = () => window.print();
}

// ================================================================ 35 · la mia casa
export async function homePage() {
  setTitle(t("La mia casa"));
  if (requireAccount()) return;
  const v = view();
  v.innerHTML = `${backBar(t("La mia casa"), "#/novita")}<div class="narrow"><p class="muted">${T("Salva i tuoi elettrodomestici e oggetti: quando si rompe una manopola o un gancio trovi subito i ricambi stampabili.")}</p>
    <button class="btn" id="add">➕ ${T("Aggiungi")}</button><div class="list" id="l">${loading()}</div><div id="parts"></div></div>`;
  const load = async () => {
    const { data } = await sb.from("user_appliances").select("*").eq("user_id", myId()).order("created_at");
    $("l").innerHTML = (data || []).length ? data.map((a) => `<div class="mrow"><span class="grow"><strong>${esc(a.kind)}</strong><br><span class="small muted" translate="no">${esc([a.brand, a.model].filter(Boolean).join(" "))}</span></span>
      <button class="btn small" data-p="${esc(a.id)}">🔎 ${T("Ricambi")}</button><button class="btn ghost small" data-d="${esc(a.id)}" aria-label="${T("Elimina")}">✕</button></div>`).join("")
      : `<p class="muted">${T("Ancora niente: aggiungi lavatrice, forno, aspirapolvere…")}</p>`;
    $("l").querySelectorAll("[data-d]").forEach((b) => (b.onclick = async () => { await sb.from("user_appliances").delete().eq("id", b.dataset.d); load(); }));
    $("l").querySelectorAll("[data-p]").forEach((b) => (b.onclick = async () => {
      const a = data.find((x) => x.id === b.dataset.p);
      $("parts").innerHTML = loading();
      const rows = await rpcOr("appliance_parts", { p_id: a.id }, []);
      const qq = encodeURIComponent([a.kind, a.brand, a.model].filter(Boolean).join(" "));
      $("parts").innerHTML = `<h2 class="sub">${T("Ricambi per {0}", [a.kind, a.brand, a.model].filter(Boolean).join(" "))}</h2>
        ${rows.length ? `<div class="list">${rows.map((r) => item(`#/o/${r.id}`, "🧩", r.title, `${r.maker_name} · ${euro(r.price)}`)).join("")}</div>` : `<p class="muted">${T("Nessun ricambio in vetrina con questo nome.")}</p>`}
        <div class="row wrap"><a class="btn ghost" href="#/cerca?q=${qq}">${T("Cerca tra i maker")}</a><a class="btn ghost" href="#/ricambi">${T("Ricambi su misura")}</a></div>`;
    }));
  };
  $("add").onclick = async () => {
    const f = await formBox({ title: t("Aggiungi un apparecchio"), fields: [
      { id: "k", label: t("Cos'è"), required: true, max: 40, placeholder: t("Es. lavatrice, forno, aspirapolvere") },
      { id: "b", label: t("Marca"), max: 40 }, { id: "m", label: t("Modello (sull'etichetta)"), max: 60 }] });
    if (!f) return;
    try { await rpc("appliance_add", { p_kind: f.k, p_brand: f.b, p_model: f.m }); load(); } catch (e) { toast(errText(e)); }
  };
  load();
}

// ================================================================ 77 · riepilogo dell'anno
export async function yearRecap() {
  setTitle(t("Il tuo anno"));
  if (requireAccount()) return;
  const v = view();
  v.innerHTML = loading();
  const r = await rpcOr("my_year_recap", { p_year: null }, null);
  if (!r) { v.innerHTML = empty("📅", t("Riepilogo non disponibile")); return; }
  const lines = [];
  if (r.ordered) lines.push(t("{0} stampe ricevute ({1} pezzi) da {2} maker", r.ordered, r.pieces, r.makers));
  if (r.top_material) lines.push(t("Materiale preferito: {0}", r.top_material));
  if (r.printed) lines.push(t("{0} lavori consegnati, {1} pezzi, {2} clienti", r.printed, r.printed_pieces, r.customers));
  if (r.rating) lines.push(t("Voto medio ricevuto: {0} ★", num(r.rating, 1)));
  if (r.earned > 0) lines.push(t("Incassato: {0}", euro(r.earned)));
  v.innerHTML = `${backBar(t("Il tuo {0} su PrintPrompt", r.year), "#/novita")}<div class="narrow">
    <canvas id="cv" width="1080" height="1350" style="width:100%;border-radius:16px"></canvas>
    <div class="row wrap"><button class="btn" id="dl">⬇️ ${T("Scarica l'immagine")}</button><button class="btn ghost" id="sh">${T("Condividi")}</button></div></div>`;
  const c = $("cv").getContext("2d");
  const g = c.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, "#0d47a1"); g.addColorStop(1, "#1e88e5");
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = "#fff"; c.font = "bold 64px sans-serif"; c.fillText(t("Il mio {0}", r.year), 80, 200);
  c.font = "40px sans-serif"; c.fillText("PrintPrompt", 80, 270);
  c.font = "bold 46px sans-serif";
  const wrap = (text, y) => { const words = text.split(" "); let line = "", yy = y; for (const w of words) { if (c.measureText(line + w).width > 920) { c.fillText(line, 80, yy); line = ""; yy += 58; } line += w + " "; } c.fillText(line, 80, yy); return yy + 90; };
  let y = 420;
  for (const l of lines.length ? lines : [t("Quest'anno è appena iniziato: la prima stampa è dietro l'angolo!")]) y = wrap(l, y);
  c.font = "34px sans-serif"; c.fillText("printprompt.github.io", 80, 1280);
  const blob = () => new Promise((res) => $("cv").toBlob(res, "image/png"));
  $("dl").onclick = async () => saveBlob(await blob(), `printprompt-${r.year}.png`);
  $("sh").onclick = async () => {
    const f = new File([await blob()], `printprompt-${r.year}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [f] })) navigator.share({ files: [f], title: "PrintPrompt" }).catch(() => {});
    else share(t("Il mio {0} su PrintPrompt", r.year), SITE, lines.join(" · "));
  };
}

// ================================================================ 79 · canale beta
export async function betaPage() {
  setTitle(t("Canale beta"));
  if (requireAccount()) return;
  const { data } = await sb.from("profiles").select("beta").eq("id", myId()).maybeSingle();
  const on = !!data?.beta;
  view().innerHTML = `${backBar(t("Canale beta"), "#/novita")}<div class="narrow">
    <p>${T("Nel canale beta vedi prima le funzioni nuove (segnate \"Beta\") e ci dici cosa non va. Puoi uscire quando vuoi.")}</p>
    <label class="check"><input type="checkbox" id="on"${on ? " checked" : ""}> ${T("Voglio provare le funzioni nuove")}</label>
    <div id="fb"${on ? "" : " hidden"}><h2 class="sub">${T("Il tuo parere")}</h2>
      <label>${T("Su cosa")}</label><input id="sc" maxlength="60" placeholder="${T("Es. carrello, vista in sezione")}">
      <label>${T("Voto")}</label><select id="rt"><option value="">—</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${"★".repeat(n)}</option>`).join("")}</select>
      <label>${T("Cosa funziona e cosa no")}</label><textarea id="tx" maxlength="1000" rows="4"></textarea>
      <button class="btn" id="send">${T("Invia")}</button></div></div>`;
  $("on").onchange = async (e) => {
    try { await rpc("beta_set", { p_on: e.target.checked }); localStorage.setItem("pp_beta", e.target.checked ? "1" : ""); $("fb").hidden = !e.target.checked; toast(e.target.checked ? t("Sei nel canale beta") : t("Sei uscito dal canale beta")); }
    catch (er) { toast(errText(er)); }
  };
  $("send").onclick = async () => {
    try { await rpc("beta_feedback_send", { p_screen: $("sc").value, p_rating: +$("rt").value || null, p_text: $("tx").value.trim(), p_platform: "web" }); toast(t("Grazie!")); $("tx").value = ""; }
    catch (e) { toast(errText(e)); }
  };
}

// ================================================================ 86 · unione di account doppi
export async function mergePage() {
  setTitle(t("Unisci due account"));
  if (requireAccount()) return;
  view().innerHTML = `${backBar(t("Unisci due account"), "#/novita")}<div class="narrow">
    <p>${T("Ti sei iscritto due volte (per esempio con Google e con l'email)? Sposta richieste, chat, credito e recensioni in un account solo.")}</p>
    <div class="card"><h3>1. ${T("Dall'account che vuoi tenere")}</h3><button class="btn" id="start">${T("Crea il codice")}</button><p class="big" id="code"></p></div>
    <div class="card"><h3>2. ${T("Dall'altro account (quello da svuotare)")}</h3><p class="small muted">${T("Esci, entra con l'altro account e scrivi qui il codice entro 15 minuti.")}</p>
      <div class="row"><input id="c" class="grow" maxlength="8" style="text-transform:uppercase"><button class="btn danger" id="go">${T("Sposta tutto")}</button></div></div>
    <div class="card"><h3>🔗 ${T("Per non avere più due account")}</h3><p class="small">${T("Collega Google all'account che tieni: poi entri con tutti e due i modi.")}</p>
      <button class="btn ghost" id="link">${T("Collega Google")}</button></div></div>`;
  $("start").onclick = async () => { try { $("code").textContent = await rpc("merge_start"); } catch (e) { toast(errText(e)); } };
  $("go").onclick = async () => {
    if (!(await confirmBox({ title: t("Spostare tutto nell'altro account?"), text: t("Questo account resta vuoto. Non si può annullare."), danger: true, ok: t("Sposta") }))) return;
    try { const r = await rpc("merge_confirm", { p_code: $("c").value.trim() }); toast(t("Fatto: dati spostati")); console.info("unione", r); } catch (e) { toast(errText(e)); }
  };
  $("link").onclick = async () => {
    const { error } = await sb.auth.linkIdentity({ provider: "google", options: { redirectTo: APP } });
    if (error) toast(errText(error));
  };
}

// ================================================================ 81 · classifica oggetti · 83 repair café · 76 prezzi
export async function topItemsPage() {
  setTitle(t("Oggetti più stampati"));
  const v = view();
  v.innerHTML = `${backBar(t("Oggetti più stampati"), "#/novita")}<div id="l">${loading()}</div>`;
  const r = await rpcOr("top_items", {}, { items: [] });
  const items = r.items || [];
  $("l").innerHTML = items.length ? `<p class="small muted">${T("Ultimi 30 giorni · aggiornata {0}", fmtDay(r.computed_at))}</p><div class="list">${items.map((x, i) =>
    `<a class="mrow" href="#/o/${esc(x.id)}"><span class="mrow-ico">${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span><span class="grow"><strong translate="no">${esc(x.title)}</strong><br>
      <span class="small muted" translate="no">${esc(x.maker_name)} · ${esc(x.city || "")} · ${T("{0} stampe", x.n)}</span></span><strong>${euro(x.price)}</strong></a>`).join("")}</div>`
    : empty("🏆", t("La classifica si riempie con le prime consegne dalle vetrine."));
}
export async function repairPage() {
  setTitle("Repair Café");
  const v = view();
  v.innerHTML = `${backBar("Repair Café", "#/novita")}<div class="narrow" id="l">${loading()}</div>`;
  const r = await rpcOr("repair_cafes", {}, { makers: [], events: [] });
  const mine = state.maker?.repair_cafe;
  $("l").innerHTML = `<p>${T("I Repair Café sono incontri dove volontari aggiustano gratis gli oggetti rotti. Questi maker stampano i ricambi che mancano.")}</p>
    <h2 class="sub">${T("Prossimi incontri")}</h2>${(r.events || []).length ? `<div class="list">${r.events.map((e) => `<div class="mrow"><span class="mrow-ico">📅</span><span class="grow"><strong translate="no">${esc(e.title)}</strong><br>
      <span class="small muted">${esc(fmtDay(e.day))} · <span translate="no">${esc(e.place)}</span> · ${esc(e.maker)}</span>${e.note ? `<br><span class="small" translate="no">${esc(e.note)}</span>` : ""}</span></div>`).join("")}</div>` : `<p class="muted">${T("Nessun incontro in programma.")}</p>`}
    <h2 class="sub">${T("Maker che collaborano")}</h2>${(r.makers || []).length ? `<div class="list">${r.makers.map((m) => item(`#/m/${m.id}`, "🔧", m.name, m.city)).join("")}</div>` : `<p class="muted">${T("Ancora nessuno.")}</p>`}
    ${mine ? `<button class="btn" id="add">➕ ${T("Aggiungi un incontro")}</button>` : state.maker ? `<p class="small">${T("Collabori con un Repair Café? Attivalo in Strumenti del maker.")}</p>` : ""}`;
  $("add")?.addEventListener("click", async () => {
    const f = await formBox({ title: t("Nuovo incontro"), fields: [{ id: "t", label: t("Titolo"), max: 80, required: true }, { id: "d", label: t("Giorno"), type: "date", required: true },
      { id: "p", label: t("Luogo"), max: 120, required: true }, { id: "n", label: t("Note"), type: "textarea", max: 400 }] });
    if (!f) return;
    try { await rpc("repair_event_add", { p_title: f.t, p_day: f.d, p_place: f.p, p_note: f.n }); repairPage(); } catch (e) { toast(errText(e)); }
  });
}
export async function pricesPage() {
  setTitle(t("Quanto costa stampare in 3D"));
  const v = view();
  v.innerHTML = `${backBar(t("Quanto costa stampare in 3D"), "#/novita")}<div class="narrow" id="l">${loading()}</div>`;
  const rows = await rpcOr("city_price_stats", {}, []);
  $("l").innerHTML = `<p>${T("Prezzi veri delle stampe consegnate negli ultimi 12 mesi (solo città con almeno 5 lavori). Metà dei lavori costa tra il primo e il secondo numero della fascia.")}</p>
    ${rows.length ? `<table class="table"><thead><tr><th>${T("Città")}</th><th>${T("Lavori")}</th><th>${T("Prezzo tipico")}</th><th>${T("Fascia")}</th><th>${T("Al pezzo")}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td translate="no">${esc(r.city)}</td><td>${esc(r.jobs)}</td><td><strong>${euro(r.median)}</strong></td><td>${euro(r.p25)} – ${euro(r.p75)}</td><td>${euro(r.per_piece)}</td></tr>`).join("")}</tbody></table>`
      : `<p class="muted">${T("Servono ancora un po' di consegne per pubblicare numeri affidabili.")}</p>`}
    <a class="btn" href="#/calcola">${T("Calcola il prezzo del tuo pezzo")}</a>`;
}

// ================================================================ modellazione (42) e noleggi (53)
export async function designPage() {
  setTitle(t("Modellazione a ore"));
  if (requireAccount()) return;
  const v = view();
  v.innerHTML = `${backBar(t("Modellazione a ore"), "#/novita")}<div class="narrow" id="l">${loading()}</div>`;
  const rows = await rpcOr("my_design_requests", {}, []);
  const st = { requested: t("In attesa del preventivo"), quoted: t("Preventivo da accettare"), accepted: t("Accettata"), declined: t("Rifiutata"), delivered: t("Consegnata"), cancelled: t("Annullata") };
  $("l").innerHTML = rows.length ? rows.map((d) => `<div class="card"><p><strong translate="no">${esc(d.other_name)}</strong> · ${esc(st[d.status] || d.status)} · <span class="small muted">${esc(fmtWhen(d.created_at))}</span></p>
    <p translate="no">${esc(d.description)}</p>${d.photo_path ? `<img src="${esc(photo(d.photo_path))}" alt="" style="max-width:220px;border-radius:10px">` : ""}
    ${d.price ? `<p>${T("{0} ore · {1}", num(d.hours_est, 1), euro(d.price))}</p>` : ""}
    <div class="row wrap">${d.mine_as_maker && ["requested", "quoted"].includes(d.status) ? `<button class="btn small" data-a="quote" data-id="${esc(d.id)}">${T("Fai il preventivo")}</button><button class="btn ghost small" data-a="decline" data-id="${esc(d.id)}">${T("Rifiuta")}</button>` : ""}
      ${d.mine_as_maker && d.status === "accepted" ? `<button class="btn small" data-a="delivered" data-id="${esc(d.id)}">${T("Ho consegnato il file")}</button>` : ""}
      ${!d.mine_as_maker && d.status === "quoted" ? `<button class="btn small" data-a="accept" data-id="${esc(d.id)}">${T("Accetta")}</button>` : ""}
      ${!d.mine_as_maker && ["requested", "quoted"].includes(d.status) ? `<button class="btn ghost small" data-a="cancel" data-id="${esc(d.id)}">${T("Annulla")}</button>` : ""}</div>
    ${d.status === "accepted" ? `<p class="small muted">${T("Pagamento e invio del file: accordatevi in chat (o via email). Quando hai il file puoi chiedere la stampa allo stesso maker.")}</p>` : ""}</div>`).join("")
    : empty("✏️", t("Nessuna richiesta di modellazione"), t("Nella pagina di un maker che offre la modellazione trovi \"Chiedi la modellazione\"."));
  $("l").querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
    let hours = null;
    if (b.dataset.a === "quote") { const f = await formBox({ title: t("Quante ore servono?"), fields: [{ id: "h", type: "number", value: 1, min: 0.5, maxv: 200, step: 0.5 }] }); if (!f) return; hours = f.h; }
    try { await rpc("design_request_update", { p_id: b.dataset.id, p_action: b.dataset.a, p_hours: hours }); designPage(); } catch (e) { toast(errText(e)); }
  }));
}
export async function rentPage() {
  setTitle(t("Noleggi"));
  if (requireAccount()) return;
  const v = view();
  v.innerHTML = `${backBar(t("Noleggio di ore-macchina"), "#/novita")}<div class="narrow" id="l">${loading()}</div>`;
  const rows = await rpcOr("my_rent_bookings", {}, []);
  const st = { requested: t("Da confermare"), confirmed: t("Confermata"), declined: t("Non disponibile"), cancelled: t("Annullata") };
  $("l").innerHTML = rows.length ? `<div class="list">${rows.map((b) => `<div class="mrow"><span class="grow"><strong>${esc(fmtDay(b.day))} · ${T("{0} ore", num(b.hours, 1))}</strong> · ${esc(st[b.status] || b.status)}<br>
    <span class="small muted" translate="no">${esc(b.mine_as_maker ? b.user_name : b.maker_name)}${b.note ? " · " + esc(b.note) : ""}</span></span>
    ${b.mine_as_maker && b.status === "requested" ? `<button class="btn small" data-s="confirmed" data-id="${esc(b.id)}">${T("Conferma")}</button><button class="btn ghost small" data-s="declined" data-id="${esc(b.id)}">${T("No")}</button>` : ""}
    ${!b.mine_as_maker && ["requested", "confirmed"].includes(b.status) ? `<button class="btn ghost small" data-s="cancelled" data-id="${esc(b.id)}">${T("Annulla")}</button>` : ""}</div>`).join("")}</div>
    <p class="small muted">${T("Il noleggio si paga al laboratorio, come vi accordate.")}</p>`
    : empty("⏲️", t("Nessuna prenotazione"), t("I laboratori che noleggiano le stampanti lo mostrano nella loro pagina."));
  $("l").querySelectorAll("[data-s]").forEach((b) => (b.onclick = async () => { try { await rpc("rent_answer", { p_id: b.dataset.id, p_status: b.dataset.s }); rentPage(); } catch (e) { toast(errText(e)); } }));
}

// ================================================================ strumenti del maker (#/maker-plus)
export async function makerPlus() {
  setTitle(t("Strumenti del maker"));
  if (requireAccount()) return;
  if ((await stripeBack("/maker-plus")) === "app") return;
  if (!state.maker) { view().innerHTML = empty("⭐", t("Solo per i maker"), "", `<a class="btn" href="#/maker/profilo">${T("Diventa maker")}</a>`); return; }
  const v = view();
  v.innerHTML = `${backBar(t("Strumenti del maker"), "#/novita")}<div class="narrow" id="mp">${loading()}</div>`;
  const me = myId();
  const [x, goal, fail, dry, sites, spools, sw, items, demand] = await Promise.all([
    rpcOr("maker_extra53", { p_maker: me }, {}), rpcOr("month_goal_progress", {}, null), rpcOr("failures_summary", {}, null),
    rpcOr("spool_dry_warnings", {}, []), sb.from("maker_sites").select("*").eq("maker_id", me).then((r) => r.data || []),
    sb.from("filament_spools").select("id, material, color, brand, opened_at, remaining_g").eq("maker_id", me).gt("remaining_g", 0).then((r) => r.data || []),
    sb.from("maker_swatches").select("*").eq("maker_id", me).then((r) => r.data || []),
    sb.from("shop_items").select("id, title, digital_path, digital_price, digital_license, is_box, designer_id, gift_tags").eq("maker_id", me).eq("active", true).then((r) => r.data || []),
    rpcOr("demand_hours", { p_km: 30 }, []),
  ]);
  const days = [t("lun"), t("mar"), t("mer"), t("gio"), t("ven"), t("sab"), t("dom")];
  const topSlots = [...demand].sort((a, b) => b.n - a.n).slice(0, 5);
  const byDay = [1, 2, 3, 4, 5, 6, 7].map((d) => demand.filter((r) => r.dow === d).reduce((a, r) => a + r.n, 0));
  const maxDay = Math.max(1, ...byDay);
  const pct = goal?.goal ? Math.min(100, Math.round((+goal.earned / +goal.goal) * 100)) : 0;
  $("mp").innerHTML = `
    <div class="card"><h3>⭐ ${T("In evidenza sulla mappa")}</h3>
      <p>${x.featured ? T("Sei in evidenza fino al {0}.", fmtDay(x.featured_until)) : T("Per 7 o 30 giorni il tuo profilo compare per primo nella tua zona, con il segno \"In evidenza\".")}</p>
      <div class="row wrap"><button class="btn small" data-feat="7">${T("7 giorni")}</button><button class="btn small" data-feat="30">${T("30 giorni")}</button></div></div>
    <div class="card"><h3>🎯 ${T("Obiettivo del mese")}</h3>
      ${goal?.goal ? `<p>${T("{0} di {1} · mancano {2} giorni", euro(goal.earned), euro(goal.goal), goal.days_left)}</p>
        <div style="background:#e3f2fd;border-radius:8px;height:14px"><div style="width:${pct}%;background:#1565c0;height:14px;border-radius:8px"></div></div>` : `<p class="muted">${T("Scegli quanto vuoi guadagnare questo mese.")}</p>`}</div>
    <div class="card"><h3>⚙️ ${T("Impostazioni in più")}</h3>
      <p class="small">${esc([x.accessible ? t("Sede accessibile") : "", (x.languages || []).length > 1 ? t("Lingue: {0}", x.languages.join(", ")) : "",
        x.design_hourly ? t("Modellazione {0}/ora", euro(x.design_hourly)) : "", x.rent_hourly ? t("Noleggio {0}/ora", euro(x.rent_hourly)) : "",
        x.own_material_pct ? t("Sconto filamento del cliente {0}%", x.own_material_pct) : "", x.queue_surcharge_pct ? t("Coda piena +{0}% da {1} lavori", x.queue_surcharge_pct, x.queue_jobs) : "",
        x.repair_cafe ? "Repair Café" : "", x.team_domain ? t("Team solo @{0}", x.team_domain) : ""].filter(Boolean).join(" · ") || t("Niente di attivo."))}</p>
      <div class="row wrap"><button class="btn small" id="set">${T("Cambia")}</button><button class="btn ghost small" id="dom">${T("Dominio del team")}</button></div></div>
    <div class="card"><h3>🌐 ${T("Profilo tradotto")}</h3><p class="small muted">${T("Presentazione e vetrina tradotte con l'AI per i clienti stranieri. Rifallo quando cambi i testi.")}</p>
      <div class="row wrap">${["en", "es", "fr", "de"].map((l) => `<button class="btn ghost small" data-tr="${l}">${esc(LANG_NAMES[l])}</button>`).join("")}</div></div>
    <div class="card"><h3>📍 ${T("Altre sedi")}</h3>${sites.map((s) => `<div class="mrow"><span class="grow">${esc(s.name)} · ${esc(s.city)}</span><button class="btn ghost small" data-ds="${esc(s.id)}">✕</button></div>`).join("")}
      <button class="btn small" id="site">➕ ${T("Aggiungi una sede")}</button></div>
    <div class="card"><h3>🎨 ${T("Campionario dei materiali")}</h3><div class="photos">${sw.map((s) => `<figure style="margin:0"><img src="${esc(photo(s.photo_path))}" alt="" style="width:110px;height:110px;object-fit:cover;border-radius:8px">
      <figcaption class="small">${esc([s.material, s.color].filter(Boolean).join(" "))} <button class="btn ghost small" data-dw="${esc(s.id)}">✕</button></figcaption></figure>`).join("")}</div>
      <button class="btn small" id="sw">📷 ${T("Aggiungi un campione")}</button></div>
    <div class="card"><h3>🛍️ ${T("Vetrina: file, abbonamenti, designer, regali")}</h3>${items.length ? items.map((it) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(it.title)}</strong><br><span class="small muted">
      ${esc([it.digital_path ? t("File {0}", euro(it.digital_price)) : "", it.is_box ? t("Abbonamento") : "", it.designer_id ? t("Con designer") : "", (it.gift_tags || []).join(", ")].filter(Boolean).join(" · "))}</span></span>
      <button class="btn ghost small" data-it="${esc(it.id)}">${T("Opzioni")}</button></div>`).join("") : `<p class="muted">${T("Vetrina vuota.")}</p>`}</div>
    <div class="card"><h3>💥 ${T("Stampe fallite")}</h3>${fail ? `<p>${T("Questo mese: {0} fallimenti · {1} g · {2} ore · circa {3}", fail.month_count, num(fail.month_grams, 0), num(fail.month_hours, 1), euro(fail.month_cost))}</p>
      ${fail.top_reason ? `<p class="small">${T("Causa più frequente: {0}", fail.top_reason)}</p>` : ""}` : ""}<button class="btn small" id="fail">➕ ${T("Segna una stampa fallita")}</button></div>
    <div class="card"><h3>💧 ${T("Bobine da asciugare")}</h3>${dry.length ? dry.map((s) => `<div class="mrow"><span class="grow">${esc(s.material)} ${esc(s.color || "")} · ${T("aperta da {0} giorni", s.days_open)}</span>
      <button class="btn small" data-dry="${esc(s.id)}">${T("Asciugata")}</button></div>`).join("") : `<p class="small muted">${T("Nessuna bobina da asciugare.")}</p>`}
      <details><summary>${T("Segna quando apri una bobina")}</summary>${spools.map((s) => `<div class="mrow"><span class="grow">${esc(s.material)} ${esc(s.color || "")} ${esc(s.brand || "")}${s.opened_at ? " · " + T("aperta il {0}", fmtDay(s.opened_at)) : ""}</span>
        <button class="btn ghost small" data-open="${esc(s.id)}">${T("Aperta oggi")}</button></div>`).join("")}</details></div>
    <div class="card"><h3>📈 ${T("Quando arrivano più richieste nella tua zona")}</h3>
      ${demand.length ? `<div>${byDay.map((n, i) => `<div class="row"><span style="width:3em">${esc(days[i])}</span><div style="flex:1;background:#eee;border-radius:6px"><div style="width:${Math.round(n / maxDay * 100)}%;background:#1565c0;height:12px;border-radius:6px"></div></div><span class="small">${n}</span></div>`).join("")}</div>
        <p class="small">${T("Orari migliori")}: ${esc(topSlots.map((s) => `${days[s.dow - 1]} ${s.hour}:00`).join(" · "))}</p>` : `<p class="small muted">${T("Servono più richieste nella zona per mostrare i dati.")}</p>`}
      <p class="small muted">${T("Ultimi 90 giorni, richieste ai maker entro 30 km.")}</p></div>
    <div class="list menu">${item("#/qr-vetrina", "🔳", t("Adesivo con QR per il negozio"))}${item("#/noleggi", "⏲️", t("Prenotazioni del noleggio"))}${item("#/modellazione", "✏️", t("Richieste di modellazione"))}${item("#/repair-cafe", "🔧", "Repair Café")}</div>`;
  const reload = () => makerPlus();
  v.querySelectorAll("[data-feat]").forEach((b) => (b.onclick = () => goPay({ action: "featured", days: +b.dataset.feat }, b).then((ok) => ok && reload())));
  $("set").onclick = async () => {
    const f = await formBox({ title: t("Impostazioni in più"), fields: [
      { id: "accessible", label: t("Sede accessibile (ritiro senza barriere)"), type: "checkbox", value: x.accessible },
      { id: "languages", label: t("Lingue parlate (codici, es. it, en, es)"), value: (x.languages || ["it"]).join(", "), max: 60 },
      { id: "design_hourly", label: t("Modellazione su richiesta: € all'ora (vuoto = no)"), type: "number", value: x.design_hourly ?? "", step: 0.5 },
      { id: "rent_hourly", label: t("Noleggio della stampante: € all'ora (vuoto = no)"), type: "number", value: x.rent_hourly ?? "", step: 0.5 },
      { id: "rent_note", label: t("Note sul noleggio"), type: "textarea", value: x.rent_note || "", max: 300 },
      { id: "own_material_pct", label: t("Sconto se il cliente porta il filamento (%)"), type: "number", value: x.own_material_pct || 0, min: 0, maxv: 60 },
      { id: "queue_surcharge_pct", label: t("Aumento con la coda piena (%)"), type: "number", value: x.queue_surcharge_pct || 0, min: 0, maxv: 40, hint: t("Le nuove offerte salgono di questa percentuale quando hai tanti lavori in corso.") },
      { id: "queue_jobs", label: t("Coda piena da quanti lavori in corso"), type: "number", value: x.queue_jobs || 8, min: 2, maxv: 100 },
      { id: "month_goal", label: t("Obiettivo di guadagno del mese (€)"), type: "number", value: x.month_goal ?? "", step: 10 },
      { id: "repair_cafe", label: t("Collaboro con un Repair Café"), type: "checkbox", value: x.repair_cafe }] });
    if (!f) return;
    const n = (v0) => (v0 == null || Number.isNaN(v0) ? "" : String(v0));
    try {
      await rpc("maker_extra53_set", { p: { ...f, languages: f.languages.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean),
        design_hourly: n(f.design_hourly), rent_hourly: n(f.rent_hourly), month_goal: n(f.month_goal),
        own_material_pct: Math.round(f.own_material_pct || 0), queue_surcharge_pct: Math.round(f.queue_surcharge_pct || 0), queue_jobs: Math.round(f.queue_jobs || 8) } });
      reload();
    } catch (e) { toast(errText(e)); }
  };
  $("dom").onclick = async () => {
    const f = await formBox({ title: t("Dominio del team"), text: t("Se lo imposti, nel team entra solo chi ha un'email confermata di quel dominio (es. @tuaazienda.it). Deve essere il dominio della tua email."),
      fields: [{ id: "d", label: t("Dominio"), value: x.team_domain || "", max: 60, placeholder: "tuaazienda.it" }] });
    if (!f) return;
    try { await rpc("maker_team_domain_set", { p_domain: f.d }); reload(); } catch (e) { toast(errText(e)); }
  };
  v.querySelectorAll("[data-tr]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try {
      const { data: mk } = await sb.from("makers").select("bio").eq("id", me).maybeSingle();
      const { data: its } = await sb.from("shop_items").select("id, title, description").eq("maker_id", me).eq("active", true).limit(19);
      const msgs = [{ i: 0, text: mk?.bio || "" }];
      (its || []).forEach((it, k) => { msgs.push({ i: 1 + k * 2, text: it.title }); msgs.push({ i: 2 + k * 2, text: it.description || "" }); });
      const { aiAssist } = await import("../ai.js");
      const r = await aiAssist("translate", { messages: msgs.filter((m) => m.text), target_language: b.dataset.tr });
      const out = Object.fromEntries((r.messages || r.items || r.translations || []).map((m) => [m.i, m.text]));
      const data = { bio: out[0] || "", items: {} };
      (its || []).forEach((it, k) => { data.items[it.id] = { title: out[1 + k * 2] || it.title, description: out[2 + k * 2] || "" }; });
      await rpc("maker_translation_save", { p_lang: b.dataset.tr, p_data: data });
      toast(t("Profilo tradotto in {0}", LANG_NAMES[b.dataset.tr]));
    } catch (e) { toast(errText(e)); }
    b.disabled = false;
  }));
  $("site").onclick = async () => {
    const f = await formBox({ title: t("Aggiungi una sede"), text: t("Sulla mappa compare in modo approssimato (circa 100 m), come la sede principale."),
      fields: [{ id: "n", label: t("Nome (es. Laboratorio centro)"), max: 60, required: true }, { id: "a", label: t("Indirizzo"), max: 120, required: true }] });
    if (!f) return;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(f.a)}`).then((r) => r.json());
      if (!res[0]) return toast(t("Indirizzo non trovato."));
      const city = res[0].address?.city || res[0].address?.town || res[0].address?.village || "";
      await rpc("maker_site_add", { p_name: f.n, p_city: city, p_lat: +res[0].lat, p_lng: +res[0].lon });
      reload();
    } catch (e) { toast(errText(e)); }
  };
  v.querySelectorAll("[data-ds]").forEach((b) => (b.onclick = async () => { await sb.from("maker_sites").delete().eq("id", b.dataset.ds); reload(); }));
  $("sw").onclick = async () => {
    const f = await formBox({ title: t("Nuovo campione"), fields: [{ id: "m", label: t("Materiale"), max: 30, required: true }, { id: "c", label: t("Colore"), max: 40 }, { id: "fi", label: t("Finitura (opaca, lucida, seta…)"), max: 40 }], ok: t("Scegli la foto") });
    if (!f) return;
    const file = await pickFile("image/*"); if (!file) return;
    try { const p = await uploadPhoto(file, "campionario", { maxSide: 900 }); await rpc("swatch_add", { p_material: f.m, p_color: f.c, p_finish: f.fi, p_photo: p }); reload(); } catch (e) { toast(errText(e)); }
  };
  v.querySelectorAll("[data-dw]").forEach((b) => (b.onclick = async () => { await sb.from("maker_swatches").delete().eq("id", b.dataset.dw); reload(); }));
  $("fail").onclick = async () => {
    const f = await formBox({ title: t("Stampa fallita"), fields: [{ id: "m", label: t("Materiale"), max: 30 }, { id: "g", label: t("Grammi persi"), type: "number", min: 0, maxv: 20000 },
      { id: "h", label: t("Ore perse"), type: "number", min: 0, maxv: 500, step: 0.25 }, { id: "r", label: t("Causa"), type: "select", options: [["", "—"], ...["Distacco dal piatto", "Spaghetti", "Ugello intasato", "Layer shift", "Filamento finito", "Corrente saltata", "Supporti", "Altro"].map((x) => [x, t(x)])] }] });
    if (!f) return;
    const { error } = await sb.from("print_failures").insert({ maker_id: me, material: f.m, grams: f.g || 0, hours: f.h || 0, reason: f.r });
    if (error) toast(errText(error)); else reload();
  };
  v.querySelectorAll("[data-dry]").forEach((b) => (b.onclick = async () => { await rpc("spool_mark", { p_id: b.dataset.dry, p_what: "dried" }).catch((e) => toast(errText(e))); reload(); }));
  v.querySelectorAll("[data-open]").forEach((b) => (b.onclick = async () => { await rpc("spool_mark", { p_id: b.dataset.open, p_what: "opened" }).catch((e) => toast(errText(e))); toast(t("Segnata")); }));
  v.querySelectorAll("[data-it]").forEach((b) => (b.onclick = () => itemOptions(items.find((i) => i.id === b.dataset.it), reload)));
}
async function itemOptions(it, done) {
  const f = await formBox({ title: it.title, fields: [
    { id: "box", label: t("Abbonamento: il cliente lo riceve ogni mese"), type: "checkbox", value: it.is_box },
    { id: "designer", label: t("Designer del modello (@nome del suo profilo, riceve il 5% in credito)"), max: 40 },
    { id: "gift", label: t("Idea regalo per (natale, sanvalentino, mamma, papa, compleanno)"), value: (it.gift_tags || []).join(", "), max: 80 },
    { id: "dig", label: t("Vendo anche il file STL"), type: "checkbox", value: !!it.digital_path },
    { id: "price", label: t("Prezzo del file (€)"), type: "number", value: it.digital_price ?? "", step: 0.5 },
    { id: "lic", label: t("Licenza"), type: "select", value: it.digital_license || "personale", options: [["personale", t("Uso personale")], ["commerciale", t("Commerciale")]] }] });
  if (!f) return;
  try {
    await rpc("shop_item_box_set", { p_item: it.id, p_on: f.box });
    await rpc("shop_item_gift_tags_set", { p_item: it.id, p_tags: f.gift.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean) });
    if (f.designer) toast(t("Designer: {0}", await rpc("shop_item_designer_set", { p_item: it.id, p_handle: f.designer })));
    if (f.dig) {
      let path = it.digital_path;
      if (!path || await confirmBox({ title: t("Caricare un file nuovo?"), ok: t("Sì"), cancel: t("Tengo quello di prima") })) {
        const file = await pickFile(".stl,.3mf,.obj,.step,.stp,.zip");
        if (!file) return;
        if (file.size > 100 * 1024 * 1024) return toast(t("File troppo grande (massimo 100 MB)."));
        path = `${myId()}/${crypto.randomUUID()}.${file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5)}`;
        const { error } = await sb.storage.from("digital-files").upload(path, file, { contentType: "application/octet-stream" });
        if (error) throw error;
      }
      await rpc("shop_item_digital_set", { p_item: it.id, p_path: path, p_price: f.price, p_license: f.lic });
    } else if (it.digital_path) await rpc("shop_item_digital_set", { p_item: it.id, p_path: null, p_price: null, p_license: "personale" });
    toast(t("Salvato"));
    done();
  } catch (e) { toast(errText(e)); }
}

// ================================================================ 14 · accessi falliti
export function loginFailed(email) {
  if (email) rpc("login_failed", { p_email: email }).catch(() => {});
}

// ================================================================ admin: 88 · 100 · 87 · 79 · 86
export async function adminTools53() {
  setTitle("Admin");
  if (!state.me?.is_admin) { view().innerHTML = empty("🔒", t("Solo admin (con la verifica in due passaggi).")); return; }
  const tab = hashParams().get("tab") || "costi";
  const tabs = [["costi", "💶 Costi"], ["utente", "👁️ Vedi come utente"], ["lente", "🐢 Query lente"], ["beta", "🧪 Beta"], ["unisci", "🔗 Unisci account"]];
  const v = view();
  v.innerHTML = `${backBar("Admin · strumenti", "#/admin")}<div class="row wrap">${tabs.map(([k, l]) => `<a class="chip${k === tab ? " on" : ""}" href="#/admin-strumenti?tab=${k}">${esc(l)}</a>`).join("")}</div><div id="b">${loading()}</div>`;
  const b = $("b");
  try {
    if (tab === "costi") {
      const month = hashParams().get("m") || "";
      const c = await rpc("admin_costs", { p_month: month ? month + "-01" : null });
      const cost = +c.ai_eur + +c.stripe_eur + +c.stripe_connect_eur + +c.supabase_eur + +c.other_eur + +c.designer_credit_eur;
      const inc = +c.commission_eur + +c.featured_eur;
      b.innerHTML = `<form id="mf" class="row"><input type="month" id="m" value="${esc(c.month)}"><button class="btn small">Vedi</button></form>
        <table class="table"><tbody>
        <tr><td>AI (Anthropic)</td><td>${euro(c.ai_eur)} <span class="small muted">(${num(c.ai_usd, 2)} $)</span></td></tr>
        <tr><td>Stripe pagamenti (stima 1,5% + 0,25 €)</td><td>${euro(c.stripe_eur)}</td></tr>
        <tr><td>Stripe Connect (stima 2 €/maker attivo + 0,25%)</td><td>${euro(c.stripe_connect_eur)}</td></tr>
        <tr><td>Supabase</td><td>${euro(c.supabase_eur)}</td></tr><tr><td>Altro</td><td>${euro(c.other_eur)}</td></tr>
        <tr><td>Crediti ai designer</td><td>${euro(c.designer_credit_eur)}</td></tr>
        <tr><th>Totale costi</th><th>${euro(cost)}</th></tr>
        <tr><td>Commissioni incassate</td><td>${euro(c.commission_eur)}</td></tr><tr><td>Posizioni in evidenza</td><td>${euro(c.featured_eur)}</td></tr>
        <tr><td>Maker PRO attivi</td><td>${esc(c.pro_count)}</td></tr>
        <tr><th>Margine (senza PRO)</th><th>${euro(inc - cost)}</th></tr></tbody></table>
        <p class="small muted">Supabase e "Altro" si impostano in Admin → Funzioni (cost_supabase_month, cost_other_month). Le cifre Stripe sono stime: quelle vere sono nella dashboard di Stripe.</p>`;
      $("mf").onsubmit = (e) => { e.preventDefault(); location.hash = `#/admin-strumenti?tab=costi&m=${$("m").value}`; };
    } else if (tab === "utente") {
      b.innerHTML = `<form id="uf" class="row"><input id="u" class="grow" placeholder="ID utente (uuid)" value="${esc(hashParams().get("u") || "")}"><button class="btn small">Apri</button></form><div id="snap"></div>`;
      $("uf").onsubmit = async (e) => {
        e.preventDefault();
        const id = $("u").value.trim();
        if (!UUID.test(id)) return toast("ID non valido");
        $("snap").innerHTML = loading();
        try {
          const s = await rpc("admin_user_snapshot", { p_user: id });
          const sec = (title, rows, f) => `<h3>${esc(title)} (${(rows || []).length})</h3>${(rows || []).map(f).join("") || "<p class='muted small'>—</p>"}`;
          $("snap").innerHTML = `<div class="card"><p><strong translate="no">${esc(s.profile?.display_name || "")}</strong> · ${esc(s.email || "")} · ultimo accesso ${esc(fmtWhen(s.last_sign_in))}
            ${s.suspended ? " · <span class='bad'>SOSPESO</span>" : ""} · credito ${euro(s.credit)}</p>${s.maker ? `<p class="small">Maker: ${esc(s.maker.display_name)} · ${esc(s.maker.city || "")} · ${s.maker.active ? "attivo" : "non attivo"}</p>` : ""}</div>
            ${sec("Richieste", s.requests, (r) => `<p class="small"><a href="#/chat/${esc(r.id)}">${esc(r.file_name)}</a> · ${esc(r.status)} · ${euro(r.offer_price)} · ${esc(fmtWhen(r.updated_at))}</p>`)}
            ${sec("Pagamenti", s.payments, (p) => `<p class="small">${esc(p.kind)} · ${esc(p.status)} · ${euro(p.amount)}${p.on_hold ? " · bloccato" : ""}${p.last_error ? " · " + esc(p.last_error) : ""}</p>`)}
            ${sec("Avvisi ricevuti", s.notices, (n) => `<p class="small">${esc(fmtWhen(n.created_at))} · <strong>${esc(n.title)}</strong> ${esc(n.body)}</p>`)}
            ${sec("Eventi di sicurezza", s.security, (x) => `<p class="small">${esc(fmtWhen(x.created_at))} · ${esc(x.kind)} · ${esc(x.detail || "")}</p>`)}
            <details><summary>Dati grezzi</summary><pre style="white-space:pre-wrap;font-size:.75rem">${esc(JSON.stringify(s.profile, null, 1))}</pre></details>
            <p class="small muted">Sola lettura. L'apertura è registrata nel registro admin.</p>`;
        } catch (er) { $("snap").innerHTML = `<p class="bad">${esc(errText(er))}</p>`; }
      };
      if (hashParams().get("u")) $("uf").requestSubmit();
    } else if (tab === "lente") {
      const rows = await rpc("admin_slow_queries");
      b.innerHTML = rows.length ? `<table class="table"><thead><tr><th>ms medi</th><th>chiamate</th><th>min totali</th><th>query</th></tr></thead><tbody>${rows.map((r) =>
        `<tr><td>${num(r.mean_ms, 1)}</td><td>${esc(r.calls)}</td><td>${num(r.total_min, 1)}</td><td class="small" translate="no">${esc(r.query)}</td></tr>`).join("")}</tbody></table>
        <p class="small muted">Da pg_stat_statements. Ogni lunedì le 5 più lente arrivano agli admin come avviso.</p>` : `<p class="muted">Nessun dato (pg_stat_statements non attivo o poche chiamate).</p>`;
    } else if (tab === "beta") {
      const rows = await rpc("admin_beta_feedback");
      b.innerHTML = rows.length ? rows.map((f) => `<div class="card"><p class="small muted">${esc(fmtWhen(f.created_at))} · ${esc(f.user_name)} · ${esc(f.platform)} · ${esc(f.screen)} ${f.rating ? "★".repeat(f.rating) : ""}</p><p translate="no">${esc(f.text)}</p></div>`).join("")
        : `<p class="muted">Nessun parere.</p>`;
    } else if (tab === "unisci") {
      b.innerHTML = `<p>Sposta i dati dall'account da svuotare a quello che resta (richieste, chat, credito, recensioni, preferiti). L'account svuotato resta: si può cancellare dopo.</p>
        <label>Da (account da svuotare)</label><input id="f">
        <label>A (account che resta)</label><input id="i"><button class="btn danger" id="go">Unisci</button><pre id="o"></pre>`;
      $("go").onclick = async () => {
        if (!UUID.test($("f").value.trim()) || !UUID.test($("i").value.trim())) return toast("ID non validi");
        if (!(await confirmBox({ title: "Unire i due account?", text: "Non si può annullare.", danger: true }))) return;
        try { $("o").textContent = JSON.stringify(await rpc("admin_merge_users", { p_from: $("f").value.trim(), p_into: $("i").value.trim() }), null, 1); } catch (e) { toast(errText(e)); }
      };
    }
  } catch (e) { b.innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
}
