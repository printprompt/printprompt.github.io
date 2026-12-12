// PrintPrompt web — 115 · Lato maker, seconda parte: lavagna dei lavori, agenda, guadagni, statistiche, contabilità,
// subappalti, team, API per negozi, Maker PRO, guide e tutorial, profilo del cliente.
import {
  sb, state, t, T, esc, view, $, rpc, rpcOr, q, toast, errText, myId, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, act, avatar, fmtDay, fmtWhen, euro, num, stars, requireAccount, needAccount, statusPill, statusText,
  saveBlob, refreshMe, locale, parseDecimal, notify, hasRoute,
} from "../core.js";
import { quote } from "../estimate.js";
import { lang } from "../i18n.js";
import { SUPABASE_URL } from "../config.js";
import { payoutCard, payoutCardWire, appReturn, payCall } from "./order.js";
import { isIOS, openExternal } from "../native.js";

const back = "#/profilo";
async function needMaker(title) {
  if (requireAccount(t("Per diventare maker serve un account gratuito."))) return true;
  if (!state.maker) await refreshMe().catch(() => {});
  if (state.maker) return false;
  view().innerHTML = backBar(title, back) + empty("🖨️", t("Hai una stampante 3D?"), t("Diventa maker: compari sulla mappa e ricevi richieste di stampa dalle persone vicine. Decidi tu prezzi e disponibilità."), `<a class="btn" href="#/maker/profilo">${T("Diventa maker")}</a>`);
  return true;
}
const printerName = (p) => p.nickname || (p.model ? `${p.model.brand} ${p.model.model}` : t("Stampante"));
const monthKey = (d) => { const x = new Date(d); return x.getFullYear() * 12 + x.getMonth(); };
const monthLabel = (k, opts = { month: "long", year: "numeric" }) => { const s = new Date(Math.floor(k / 12), k % 12, 1).toLocaleDateString(locale(), opts); return s[0].toUpperCase() + s.slice(1); };
const nowKey = () => monthKey(new Date());
const csvNum = (v) => (v == null ? "" : v.toFixed(2).replace(".", ","));
const csvCell = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;

// ---------------------------------------------------------------- costi reali (JobCost nell'app)
const DEFAULT_KG = { PLA: 20, PETG: 22, ABS: 22, ASA: 26, TPU: 30, NYLON: 45, PA: 45, PC: 40, "PLA-CF": 35, "PETG-CF": 38, RESIN: 35, RESINA: 35 };
const costSettings = (m) => ({ kwh_price: 0.3, wear_per_hour: 0.1, power_w: 150, filament_kg: {}, ...(m?.cost_settings || {}) });
function kgPrice(material, s, spools) {
  const hit = Object.entries(s.filament_kg || {}).find(([k]) => k.toLowerCase() === String(material).toLowerCase());
  if (hit) return +hit[1];
  const mine = spools.filter((x) => x.material.toLowerCase() === String(material).toLowerCase() && x.total_g > 0);
  if (mine.length) return mine.reduce((a, x) => a + x.price_eur * 1000 / x.total_g, 0) / mine.length;
  const m = String(material).toUpperCase();
  return DEFAULT_KG[m] ?? Object.entries(DEFAULT_KG).find(([k]) => m.startsWith(k))?.[1] ?? 25;
}
function jobCost(printer, material, volume, height, quantity, s, spools, knownGrams) {
  if (!printer?.model || !(volume > 0)) return null;
  const qd = quote({ model: printer.model, hourlyRate: +printer.hourly_rate, gramRate: +printer.gram_rate, material, volumeCm3: +volume, heightMm: +height || 20, quantity: quantity || 1 });
  if (!qd) return null;
  const grams = knownGrams > 0 ? knownGrams : qd.grams, hours = qd.minutes / 60;
  const r = { minutes: qd.minutes, grams, material: grams / 1000 * kgPrice(material, s, spools), energy: hours * s.power_w / 1000 * s.kwh_price, wear: hours * s.wear_per_hour };
  r.total = r.material + r.energy + r.wear;
  return r;
}
async function bizData() {
  const [printers, spools, m] = await Promise.all([
    q(sb.from("maker_printers").select("*,model:printer_models(*)").eq("maker_id", myId())).catch(() => []),
    q(sb.from("filament_spools").select("*")).catch(() => []),
    sb.from("makers").select("display_name,cost_settings").eq("id", myId()).maybeSingle().then((r) => r.data).catch(() => null),
  ]);
  return { printers, spools, costs: costSettings(m), makerName: m?.display_name || "" };
}

// ================================================================ Lavagna dei lavori
const COLUMNS = [["accepted", "Da fare"], ["printing", "In stampa"], ["ready", "Pronti"]];
export async function board() {
  if (await needMaker(t("Lavagna dei lavori"))) return;
  setTitle(t("Lavagna dei lavori"));
  const v = view();
  v.innerHTML = backBar(t("Lavagna dei lavori"), back) + loading();
  const [jobs, biz] = await Promise.all([rpcOr("maker_board", {}, []), bizData()]);
  let filter = null;
  const draw = () => {
    const shown = jobs.filter((j) => !filter || j.printer_id === filter);
    v.innerHTML = `${backBar(t("Lavagna dei lavori"), back)}
      <div class="row quick"><button class="chip${filter ? "" : " dark"}" data-f="">${T("Tutte ({0})", jobs.length)}</button>${biz.printers.filter((p) => p.active).map((p) => `<button class="chip${filter === p.id ? " dark" : ""}" data-f="${esc(p.id)}">🖨 ${esc(printerName(p))} (${jobs.filter((j) => j.printer_id === p.id && j.status !== "ready").length})</button>`).join("")}</div>
      <p class="small muted">${T("Trascina un lavoro nella colonna dopo, o sopra e sotto per cambiare l'ordine. Toccalo per stampante e bobina.")}</p>
      ${jobs.length ? `<div class="board">${COLUMNS.map(([st, l]) => { const col = shown.filter((j) => j.status === st).sort((a, b) => a.queue_pos - b.queue_pos);
        return `<section class="board-col" data-col="${st}"><h3>${T(l)} · ${col.length}</h3>${col.map((j) => jobCard(j, biz)).join("")}</section>`; }).join("")}</div>`
        : empty("🗂️", t("Nessun lavoro in corso"), t("Qui compaiono le richieste accettate: da fare, in stampa e pronte."))}`;
    v.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filter = b.dataset.f || null; draw(); }));
    v.querySelectorAll(".job").forEach((el) => {
      const j = jobs.find((x) => x.id === el.dataset.job);
      el.onclick = (ev) => { if (!ev.target.closest("[data-mv]")) jobDialog(j, biz); };
      el.ondragstart = (e) => { e.dataTransfer.setData("text/plain", j.id); el.classList.add("dragging"); };
      el.ondragend = () => el.classList.remove("dragging");
    });
    v.querySelectorAll("[data-mv]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const [id, dir] = b.dataset.mv.split("|"); move(jobs.find((x) => x.id === id), dir); }));
    v.querySelectorAll(".board-col").forEach((col) => {
      col.ondragover = (e) => { e.preventDefault(); col.classList.add("over"); };
      col.ondragleave = () => col.classList.remove("over");
      col.ondrop = (e) => {
        e.preventDefault(); col.classList.remove("over");
        const j = jobs.find((x) => x.id === e.dataTransfer.getData("text/plain"));
        if (!j) return;
        const target = col.dataset.col;
        if (target === j.status) {
          const cards = [...col.querySelectorAll(".job")].filter((c) => c.dataset.job !== j.id);
          const idx = cards.filter((c) => c.getBoundingClientRect().top + c.offsetHeight / 2 < e.clientY).length;
          reorder(j, idx);
        } else advance(j, target);
      };
    });
  };
  const reload = async () => { jobs.splice(0, jobs.length, ...(await rpcOr("maker_board", {}, []))); draw(); };
  const setJob = (j, o = {}) => rpc("maker_job_set", { p_request: j.id, p_printer: o.printer !== undefined ? o.printer : j.printer_id, p_position: o.pos ?? j.queue_pos, p_spool: o.spool !== undefined ? o.spool : j.spool_id, p_grams: o.grams !== undefined ? o.grams : j.grams });
  async function reorder(j, idx) {
    const col = jobs.filter((x) => x.status === j.status && x.id !== j.id).sort((a, b) => a.queue_pos - b.queue_pos);
    col.splice(idx, 0, j);
    try { for (let i = 0; i < col.length; i++) if (col[i].queue_pos !== i) await setJob(col[i], { pos: i }); } catch (e) { toast(errText(e)); }
    reload();
  }
  async function advance(j, target) {
    const ok = (j.status === "accepted" && target === "printing") || (j.status === "printing" && target === "ready");
    if (!ok) return toast(t("Da qui si può solo andare avanti di una colonna. Per consegnare apri il lavoro."));
    try {
      await rpc("request_advance", { p_id: j.id, p_status: target, p_note: "" }); notify(j.id);
      toast(target === "printing" ? t("Stampa iniziata") : j.delivery === "shipping" ? t("Segnato come spedito") : t("Pronto da ritirare: il cliente è avvisato"));
    } catch (e) { toast(errText(e)); }
    reload();
  }
  function move(j, dir) {
    if (dir === "next") return advance(j, j.status === "accepted" ? "printing" : "ready");
    const col = jobs.filter((x) => x.status === j.status).sort((a, b) => a.queue_pos - b.queue_pos), i = col.indexOf(j);
    reorder(j, Math.max(0, Math.min(col.length - 1, i + (dir === "up" ? -1 : 1))));
  }
  function jobDialog(j, b) {
    const dl = dialog(`<h2 translate="no">${esc(j.file_name)}</h2><p class="small muted">${esc([j.customer_name, t(j.material) + (j.color ? " " + j.color : ""), "× " + j.quantity].join(" · "))}</p>
      <label>${T("Su quale stampante")}</label><select id="jp"><option value="">—</option>${b.printers.map((p) => `<option value="${esc(p.id)}" ${p.id === j.printer_id ? "selected" : ""}>${esc(printerName(p))}</option>`).join("")}</select>
      <label>${T("Con quale bobina")}</label>${b.spools.length ? `<select id="js"><option value="">${T("Nessuna")}</option>${b.spools.map((s) => `<option value="${esc(s.id)}" ${s.id === j.spool_id ? "selected" : ""}>${esc([s.material, s.color, s.brand].filter(Boolean).join(" "))} · ${s.remaining_g} g</option>`).join("")}</select>`
        : `<p class="small muted">${T("Aggiungi le tue bobine in Magazzino filamenti: i grammi si scalano da soli quando il lavoro è pronto.")}</p>`}
      <label for="jg">${T("Grammi da scalare")}</label><input id="jg" type="number" min="0" value="${j.grams ?? ""}"><div id="jc"></div>
      <div class="row end"><a class="btn ghost" href="#/chat/${esc(j.id)}">${T("Apri la richiesta")}</a><span class="grow"></span><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
    const cost = () => {
      const p = b.printers.find((x) => x.id === dl.querySelector("#jp").value);
      const c = jobCost(p, j.material, j.est_volume_cm3, j.size_z, j.quantity, b.costs, b.spools, +dl.querySelector("#jg").value || null);
      dl.querySelector("#jc").innerHTML = c ? `<div class="card"><strong>${T("Costo reale stimato")}: ${euro(c.total)}</strong><p class="small">${T("Materiale {0} € · corrente {1} € · usura {2} €", num(c.material), num(c.energy), num(c.wear))}</p>
        <p class="small">${T("Tempo stimato {0} h · totale {1} €", num(c.minutes / 60, 1), num(c.total))}</p>${j.price != null ? `<p><strong>${T("Margine ~{0} €", num(j.price - c.total))}</strong></p>` : ""}</div>` : "";
    };
    cost();
    dl.querySelector("#jp").onchange = cost; dl.querySelector("#jg").oninput = cost;
    dl.querySelector("[data-no]").onclick = () => dl.close();
    dl.querySelector("[data-ok]").onclick = async () => {
      const g = dl.querySelector("#jg").value;
      try { await setJob(j, { printer: dl.querySelector("#jp").value || null, spool: dl.querySelector("#js")?.value || null, grams: g === "" ? null : Math.max(0, Math.round(+g)) }); dl.close(); reload(); } catch (e) { toast(errText(e)); }
    };
  }
  draw();
}
function jobCard(j, b) {
  const p = b.printers.find((x) => x.id === j.printer_id), spool = b.spools.find((s) => s.id === j.spool_id);
  const c = jobCost(p, j.material, j.est_volume_cm3, j.size_z, j.quantity, b.costs, b.spools, j.grams);
  const late = j.ready_date && j.status !== "ready" && j.ready_date < new Date().toISOString().slice(0, 10);
  return `<div class="card job" draggable="true" data-job="${esc(j.id)}" tabindex="0">${j.urgent ? `<span class="chip bad">${T("URGENTE")}</span>` : ""}
    <strong translate="no">${esc(j.file_name)}</strong><div class="small muted">${esc(`${j.customer_name} · ${t(j.material)}${j.color ? " " + j.color : ""} × ${j.quantity}`)}</div>
    ${j.ready_date ? `<div class="small${late ? " bad" : ""}">🗓 ${esc(new Date(j.ready_date + "T12:00").toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" }))}</div>` : ""}
    ${p ? `<div class="small">🖨 ${esc(printerName(p))}</div>` : ""}${spool ? `<div class="small">🧵 ${esc([spool.material, spool.color].filter(Boolean).join(" "))}</div>` : ""}
    ${j.price != null ? `<div class="small"><strong>${euro(j.price)}</strong>${c ? " · " + T("margine ~{0} €", num(j.price - c.total)) : ""}</div>` : ""}
    <div class="row job-move"><button class="btn ghost small" data-mv="${esc(j.id)}|up" aria-label="↑">↑</button><button class="btn ghost small" data-mv="${esc(j.id)}|down" aria-label="↓">↓</button>
      ${j.status !== "ready" ? `<button class="btn ghost small" data-mv="${esc(j.id)}|next">${j.status === "accepted" ? T("Inizia la stampa") : j.delivery === "shipping" ? T("Segna come spedita") : T("Segna come pronta")} →</button>` : ""}</div></div>`;
}

// ================================================================ Agenda delle consegne
export async function agenda() {
  if (await needMaker(t("Agenda delle consegne"))) return;
  setTitle(t("Agenda delle consegne"));
  const v = view();
  v.innerHTML = backBar(t("Agenda delle consegne"), back) + loading();
  const list = (await rpcOr("my_requests", {}, [])).filter((r) => r.role === "maker");
  const open = list.filter((r) => ["accepted", "printing", "ready"].includes(r.status)).sort((a, b) => (a.offer_ready_date || "9999").localeCompare(b.offer_ready_date || "9999"));
  const done = list.filter((r) => r.status === "completed" && monthKey(r.updated_at) === nowKey());
  const today = new Date().toISOString().slice(0, 10);
  let last = null;
  v.innerHTML = `${backBar(t("Agenda delle consegne"), back)}<div class="narrow">
    <div class="card"><h2>${esc(monthLabel(nowKey()))}</h2><p>${T("{0} consegne · {1} €", done.length, num(done.reduce((a, r) => a + (+r.offer_price || 0), 0)))}</p>
      <button class="btn ghost small" id="rep">🧾 ${T("Scarica il report del mese (PDF)")}</button></div>
    <h2>${T("Da consegnare")}</h2>
    ${open.length ? open.map((r) => { const day = r.offer_ready_date || ""; let head = "";
      if (day !== last) { last = day; head = `<h3>${day ? esc(cap(new Date(day + "T12:00").toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" }))) + (day < today ? ` <span class="bad">⚠️ ${T("in ritardo")}</span>` : "") : T("Senza data")}</h3>`; }
      return head + `<a class="mrow" href="#/chat/${esc(r.id)}"><span class="grow"><strong translate="no">${esc(r.file_name)}</strong><br><span class="small muted">${esc(`${r.other_name} · ${t(r.material)} × ${r.quantity} · ${statusText(r.status)}`)}</span></span>${r.offer_price != null ? `<strong>${euro(r.offer_price)}</strong>` : ""}</a>`; }).join("")
      : `<p class="muted">${T("Nessun lavoro in corso.")}</p>`}</div>`;
  $("rep").onclick = () => printReport(t("Report del mese"), monthLabel(nowKey()), [[t("Data"), t("Cliente"), t("Oggetto"), t("Materiale"), t("Quantità"), t("Importo €")],
    ...done.map((r) => [fmtDay(r.updated_at), r.other_name, r.file_name, t(r.material), r.quantity, r.offer_price != null ? num(r.offer_price) : ""])],
    [[t("Consegne"), done.length], [t("Totale"), euro(done.reduce((a, r) => a + (+r.offer_price || 0), 0))]]);
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** Report stampabile (dal browser si salva come PDF). */
function printReport(title, subtitle, rows, totals) {
  const w = window.open("", "_blank");
  if (!w) return toast(t("Consenti le finestre a comparsa per scaricare la ricevuta."));
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>PrintPrompt · ${esc(title)}</title><style>body{font-family:system-ui,sans-serif;margin:32px;color:#111}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left}td:last-child,th:last-child{text-align:right}.tot td{font-weight:700}</style></head>
    <body><h1>PrintPrompt</h1><h2>${esc(title)} · ${esc(subtitle)}</h2><table><tr>${rows[0].map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>
    <table style="margin-top:16px;width:auto">${totals.map(([a, b]) => `<tr class="tot"><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table></body></html>`);
  w.document.close(); w.focus(); w.print();
}

// ================================================================ Guadagni
export async function earnings() {
  if (appReturn("Guadagni", back)) return;
  if (await needMaker(t("Guadagni"))) return;
  setTitle(t("Guadagni"));
  const v = view();
  v.innerHTML = backBar(t("Guadagni"), back) + loading();
  let list, stats;
  try { [list, stats] = await Promise.all([rpc("my_requests").then((l) => l.filter((r) => r.role === "maker")), rpcOr("maker_public_stats", { p_maker: myId() }, null)]); }
  catch (e) { v.innerHTML = backBar(t("Guadagni"), back) + empty("⚠️", t("Non riesco a caricare"), errText(e)); return; }
  const amount = (r) => +r.offer_price || 0;
  const completed = list.filter((r) => r.status === "completed"), now = nowKey();
  const monthTotal = completed.filter((r) => monthKey(r.updated_at) === now).reduce((a, r) => a + amount(r), 0);
  const allTotal = completed.reduce((a, r) => a + amount(r), 0);
  const ongoing = list.filter((r) => ["accepted", "printing", "ready"].includes(r.status));
  const months = [5, 4, 3, 2, 1, 0].map((i) => now - i), per = months.map((m) => completed.filter((r) => monthKey(r.updated_at) === m).reduce((a, r) => a + amount(r), 0));
  const max = Math.max(1, ...per);
  const payout = await payoutCard().catch(() => "");
  const year = new Date().getFullYear();
  const tax = await rpcOr("maker_tax_summary", { p_year: year }, null);
  const taxCard = tax ? `<div class="card"><h3>🧾 ${T("Riepilogo fiscale {0}", year)}</h3>
    <p class="small">${T("Incassato nell'app: {0} · commissioni {1} · mance {2}", euro(+tax.app_net), euro(+tax.fees), euro(+tax.tips))}<br>${T("Accordato fuori dall'app: {0}", euro(+tax.offapp_total))}<br><strong>${T("Totale dell'anno: {0}", euro(+tax.income))}</strong></p>
    ${tax.over_threshold ? `<p class="bad small">⚠️ ${T("Hai superato 5.000 € nell'anno: oltre questa cifra la prestazione occasionale non basta più. Parlane con un commercialista per aprire la partita IVA.")}</p>` : tax.near_threshold ? `<p class="small">⚠️ ${T("Ti stai avvicinando a 5.000 € nell'anno, il limite della prestazione occasionale.")}</p>` : ""}
    <button class="btn ghost small" id="tax-print">${T("Stampa il riepilogo")}</button><p class="small muted">${T("Riepilogo indicativo per uso personale: per tasse e fatture rivolgiti al tuo commercialista.")}</p></div>` : "";
  v.innerHTML = `${backBar(t("Guadagni"), back)}<div class="narrow">${payout}
    ${taxCard}<div class="card"><span class="small muted">${T("Questo mese")}</span><p class="big">${euro(monthTotal)}</p><p class="small">${T("Netto stimato dopo la commissione: {0} €", num(monthTotal * (1 - 0.12)))}</p></div>
    <div class="card"><h3>${T("Ultimi 6 mesi")}</h3><div class="bars">${months.map((m, i) => `<div class="bar${m === now ? " on" : ""}"><span style="height:${per[i] > 0 ? 4 + 96 * per[i] / max : 0}%" title="${esc(euro(per[i]))}"></span><small>${esc(new Date(Math.floor(m / 12), m % 12, 1).toLocaleDateString(locale(), { month: "short" }))}</small></div>`).join("")}</div></div>
    <div class="tiles">${[[t("Totale"), euro(allTotal)], [t("In corso"), `${ongoing.length} · ${euro(ongoing.reduce((a, r) => a + amount(r), 0))}`], [t("Stampe consegnate"), completed.length],
      [t("Valutazione"), stats?.rating_avg ? num(stats.rating_avg, 1) + " ★" : "—"], [t("Prezzo medio"), completed.length ? euro(allTotal / completed.length) : "—"],
      [t("Risposta media"), stats?.response_hours != null ? (stats.response_hours < 1 ? t("< 1 h") : num(stats.response_hours, 0) + " h") : "—"]].map(([l, x]) => `<div class="tile"><span class="small muted">${esc(l)}</span><strong>${esc(x)}</strong></div>`).join("")}</div>
    ${completed.length ? `<h2>${T("Ultime stampe consegnate")}</h2><div class="list">${completed.slice(0, 10).map((r) => `<a class="mrow" href="#/chat/${esc(r.id)}"><span class="grow"><strong translate="no">${esc(r.file_name)}</strong><br><span class="small muted">${esc(r.other_name)} · ${esc(fmtDay(r.updated_at))}</span></span><strong>${euro(amount(r))}</strong></a>`).join("")}</div>` : ""}
    <p class="small muted">${T("Gli importi sono i prezzi delle tue offerte, pagati con carta o accordati in chat.")}</p></div>`;
  payoutCardWire();
  import("./extra52.js").then((x) => x.forfettarioCard(v, tax)).catch(() => {});
  $("tax-print")?.addEventListener("click", () => printReport(t("Riepilogo fiscale {0}", year), t("Per uso personale"),
    [[t("Incassato nell'app (netto)"), euro(+tax.app_net)], [t("Commissioni PrintPrompt"), euro(+tax.fees)], [t("Mance"), euro(+tax.tips)], [t("Ordini pagati nell'app"), tax.app_orders],
     [t("Accordato fuori dall'app"), euro(+tax.offapp_total)], [t("Ordini fuori dall'app"), tax.offapp_orders]], [[t("Totale dell'anno"), euro(+tax.income)]]));
}

// ================================================================ Statistiche
export async function makerStats() {
  if (await needMaker(t("Le tue statistiche"))) return;
  setTitle(t("Le tue statistiche"));
  const v = view();
  v.innerHTML = backBar(t("Le tue statistiche"), back) + loading();
  let x;
  const conv = await rpcOr("maker_conversion_stats", { p_days: 90 }, null);
  try { x = await rpc("maker_advanced_stats"); } catch (e) { v.innerHTML = backBar(t("Le tue statistiche"), back) + `<p class="bad">${esc(errText(e))}</p>`; return; }
  const acc = x.offers > 0 ? Math.floor(x.offers_accepted * 100 / x.offers) : 0, rep = x.customers > 0 ? Math.floor(x.repeat_customers * 100 / x.customers) : 0;
  const by = Object.entries(x.by_material || {}).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...by.map((e) => e[1]));
  v.innerHTML = `${backBar(t("Le tue statistiche"), back)}<div class="narrow"><div class="list">${[
    [t("Richieste ricevute"), x.requests], [t("Offerte accettate"), t("{0}% ({1} su {2})", acc, x.offers_accepted, x.offers)], [t("Consegne"), x.completed],
    [t("Clienti che tornano"), t("{0}% ({1} su {2})", rep, x.repeat_customers, x.customers)], [t("Prezzo medio"), x.avg_price != null ? euro(x.avg_price) : "—"],
    [t("Mese migliore"), x.best_month || "—"], [t("Rifiutate o annullate"), x.declined_or_cancelled]].map(([k, val]) => `<div class="mrow"><span class="grow">${esc(k)}</span><strong>${esc(val)}</strong></div>`).join("")}</div>
    ${by.length ? `<h2>${T("Consegne per materiale")}</h2>${by.map(([m, n]) => `<div class="hbar"><span>${esc(t(m))}</span><span class="hbar-fill" style="width:${Math.max(4, n / mx * 100)}%"></span><strong>${n}</strong></div>`).join("")}` : ""}
    ${conv?.zone_avg_price != null && conv?.my_avg_price != null ? `<div class="card"><h3>📍 ${T("Tu e la tua zona")}</h3><p class="small">${T("Ultimi 90 giorni: {0} offerte fatte, {1} accettate.", conv.offered, conv.won)}<br>${T("Il tuo prezzo medio: {0} · media dei maker di {1}: {2}", euro(+conv.my_avg_price), esc(conv.city), euro(+conv.zone_avg_price))}</p></div>` : ""}
    ${acc > 0 && acc < 30 ? `<p>💡 ${T("Poche offerte accettate: prova il preventivo istantaneo o tariffe un po' più basse.")}</p>` : ""}</div>`;  import("./extra51.js").then((x) => x.topMaterialsCard(v)).catch(() => {});
}

// ================================================================ Contabilità
export async function books() {
  if (await needMaker(t("Contabilità"))) return;
  setTitle(t("Contabilità"));
  const v = view();
  v.innerHTML = backBar(t("Contabilità"), back) + loading();
  const biz = await bizData();
  let month = nowKey();
  const range = (k) => { const y = Math.floor(k / 12), m = k % 12; return [new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10), new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10)]; };
  const costOf = (r) => jobCost(biz.printers.find((p) => p.id === r.printer_id), r.material, r.est_volume_cm3, r.size_z, r.quantity, biz.costs, biz.spools, r.grams)?.total ?? null;
  const csv = (rows) => "﻿" + [["Data", "Cliente", "Oggetto", "Materiale", "Colore", "Quantità", "Consegna", "Importo €", "Costo stimato €", "Margine €"].join(";"),
    ...rows.map((r) => { const c = costOf(r); return [new Date(r.completed_at).toLocaleDateString("it-IT"), csvCell(r.customer_name), csvCell(r.file_name), csvCell(r.material), csvCell(r.color), r.quantity,
      r.delivery === "shipping" ? "Spedizione" : "Ritiro", csvNum(r.price), csvNum(c), csvNum(r.price != null && c != null ? r.price - c : null)].join(";"); }),
    ["TOTALE", "", "", "", "", rows.reduce((a, r) => a + r.quantity, 0), "", csvNum(rows.reduce((a, r) => a + (+r.price || 0), 0)), "", ""].join(";")].join("\r\n") + "\r\n";
  const draw = async () => {
    v.innerHTML = `${backBar(t("Contabilità"), back)}<div class="narrow"><div class="row"><button class="btn ghost" id="prev">‹</button><h2 class="grow" style="text-align:center">${esc(monthLabel(month))}</h2><button class="btn ghost" id="next" ${month >= nowKey() ? "disabled" : ""}>›</button></div><div id="bk">${loading()}</div></div>`;
    $("prev").onclick = () => { month--; draw(); }; $("next").onclick = () => { month++; draw(); };
    const rows = await rpcOr("maker_books", { p_from: range(month)[0], p_to: range(month)[1] }, []);
    const income = rows.reduce((a, r) => a + (+r.price || 0), 0), costs = rows.map(costOf), cost = costs.reduce((a, c) => a + (c || 0), 0), missing = costs.filter((c) => c == null).length;
    const group = (key) => Object.entries(rows.reduce((o, r) => ((o[r[key]] = (o[r[key]] || 0) + (+r.price || 0)), o), {})).sort((a, b) => b[1] - a[1]);
    const line = (a, b, bold) => `<div class="mrow"><span class="grow">${bold ? `<strong>${esc(a)}</strong>` : esc(a)}</span>${bold ? `<strong>${esc(b)}</strong>` : esc(b)}</div>`;
    $("bk").innerHTML = `<div class="card">${line(t("Incassi"), euro(income), true)}${line(t("Costi stimati"), "− " + euro(cost))}${line(t("Margine"), euro(income - cost), true)}${line(t("Lavori consegnati"), rows.length)}${line(t("Clienti"), new Set(rows.map((r) => r.customer_name)).size)}
      ${missing ? `<p class="small muted">${T("{0} lavori senza stima dei costi (manca il volume o la stampante).", missing)}</p>` : ""}</div>
      ${rows.length ? `<h3>${T("Clienti migliori")}</h3>${group("customer_name").slice(0, 3).map(([n, x]) => line(n || "—", euro(x))).join("")}<h3>${T("Per materiale")}</h3>${group("material").map(([n, x]) => line(t(n), euro(x))).join("")}` : ""}
      <div class="actions"><button class="btn wide" id="pdf" ${rows.length ? "" : "disabled"}>🧾 ${T("Report del mese (PDF)")}</button><button class="btn ghost wide" id="csvm">📊 ${T("Incassi del mese (CSV per il commercialista)")}</button>
      <button class="btn ghost wide" id="csvy">📊 ${T("Tutto l'anno {0} (CSV)", Math.floor(month / 12))}</button></div>
      <p class="small muted">${T("I costi sono stime (materiale, corrente e usura dalle tue impostazioni). Il CSV si apre con Excel o Fogli Google. Per tasse e fatture rivolgiti al tuo commercialista.")}</p>`;
    const ym = `${Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, "0")}`;
    $("pdf").onclick = () => printReport(t("Contabilità"), `${biz.makerName} · ${monthLabel(month)}`, [[t("Data"), t("Cliente"), t("Oggetto"), t("Materiale"), t("Quantità"), t("Importo €"), t("Costi stimati")],
      ...rows.map((r, i) => [fmtDay(r.completed_at), r.customer_name, r.file_name, t(r.material), r.quantity, r.price != null ? num(r.price) : "", costs[i] != null ? num(costs[i]) : ""])],
      [[t("Incassi"), euro(income)], [t("Costi stimati"), euro(cost)], [t("Margine"), euro(income - cost)]]);
    $("csvm").onclick = () => { saveBlob(new Blob([csv(rows)], { type: "text/csv" }), `PrintPrompt-incassi-${ym}.csv`); toast(t("File salvato: aprilo con Excel o mandalo al commercialista")); };
    $("csvy").onclick = async () => { const y = Math.floor(month / 12); const all = await rpcOr("maker_books", { p_from: `${y}-01-01`, p_to: `${y}-12-31` }, []); saveBlob(new Blob([csv(all)], { type: "text/csv" }), `PrintPrompt-incassi-${y}.csv`); toast(t("File salvato: aprilo con Excel o mandalo al commercialista")); };
  };
  draw();
}

// ================================================================ Subappalti
export async function subcontracts() {
  if (await needMaker(t("Subappalti"))) return;
  setTitle(t("Subappalti"));
  const v = view();
  let tab = "in";
  const draw = async () => {
    const all = await rpcOr("subcontract_inbox", {}, []);
    const pending = all.filter((r) => r.direction === "in" && r.status === "pending").length, shown = all.filter((r) => r.direction === tab);
    const st = { pending: "In attesa", accepted: "Accettato", declined: "Rifiutato", done: "Pronto" };
    v.innerHTML = `${backBar(t("Subappalti"), back)}<div class="narrow"><div class="segs"><a class="seg${tab === "in" ? " on" : ""}" data-t="in" href="#/maker/subappalti">${T("Ricevuti")}${pending ? ` (${pending})` : ""}</a><a class="seg${tab === "out" ? " on" : ""}" data-t="out" href="#/maker/subappalti">${T("Inviati")}</a></div>
      <p class="small muted">${T("Un collega ti passa un lavoro troppo grande o urgente, o tu lo passi a lui. Si apre dalla richiesta, con il pulsante «Subappalta».")}</p>
      ${shown.length ? shown.map((r) => `<div class="card"><div class="row"><strong class="grow" translate="no">${esc(r.file_name)}</strong>${chip(T(st[r.status] || "Ritirato"))}</div>
        <p>${esc((r.direction === "in" ? t("Da {0}", r.other_name) : t("A {0}", r.other_name)) + " · " + t("compenso {0} €", num(r.price)))}</p>
        <p class="small muted">${esc([t(r.material), r.color, "× " + r.quantity, r.size_x != null ? `${num(r.size_x, 0)} × ${num(r.size_y, 0)} × ${num(r.size_z, 0)} mm` : ""].filter(Boolean).join(" · "))}</p>
        ${r.note ? `<p class="small" translate="no">💬 ${esc(r.note)}</p>` : ""}
        ${r.direction === "in" && r.status === "pending" ? `<div class="row"><button class="btn small" data-a="${esc(r.id)}|1">${T("Accetta")}</button><button class="btn ghost small" data-a="${esc(r.id)}|0">${T("Rifiuta")}</button></div>` : ""}
        ${r.direction === "in" && r.status === "accepted" ? `<div class="row">${r.file_path ? `<button class="btn ghost small" data-dl="${esc(r.file_path)}|${esc(r.file_name || "pezzo.stl")}">${T("Scarica il file")}</button>` : ""}<button class="btn small" data-f="${esc(r.id)}|done">${T("Pezzo pronto")}</button></div>` : ""}
        ${r.direction === "out" && r.status === "pending" ? `<button class="btn ghost small" data-f="${esc(r.id)}|cancel">${T("Ritira la proposta")}</button>` : ""}
        ${r.direction === "out" ? `<a class="small" href="#/chat/${esc(r.request_id)}">${T("Apri la richiesta")}</a>` : ""}</div>`).join("")
        : empty("🤝", tab === "in" ? t("Nessuna proposta ricevuta") : t("Nessun subappalto inviato"), t("Qui compaiono i lavori passati tra maker."))}</div>`;
    v.querySelectorAll("[data-t]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); tab = a.dataset.t; draw(); }));
    v.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => { const [id, ok] = b.dataset.a.split("|"); if ((await act(b, () => rpc("subcontract_respond", { p_id: id, p_accept: ok === "1" }))) !== undefined) draw(); }));
    v.querySelectorAll("[data-f]").forEach((b) => (b.onclick = async () => { const [id, a] = b.dataset.f.split("|"); if ((await act(b, () => rpc("subcontract_finish", { p_id: id, p_action: a }))) !== undefined) draw(); }));
    v.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = async () => { const [path, name] = b.dataset.dl.split("|"); try { const { data, error } = await sb.storage.from("request-files").download(path); if (error) throw error; saveBlob(data, name); rpc("file_opened", { p_path: path }).catch(() => {}); toast(t("File STL salvato")); } catch (e) { toast(errText(e)); } }));
  };
  v.innerHTML = backBar(t("Subappalti"), back) + loading();
  draw();
}

// ================================================================ Team (chi aiuta un maker)
export async function team() {
  if (requireAccount(t("Per entrare in un team serve un account gratuito."))) return;
  setTitle(t("Team"));
  const v = view();
  const sp = new URLSearchParams(location.hash.split("?")[1] || ""), mk = sp.get("m"), rq = sp.get("r");
  const list = await rpcOr("team_my_makers", {}, []);
  if (mk) {
    const name = list.find((m) => m.maker_id === mk)?.name || t("Team");
    const reqs = await rpcOr("team_requests", { p_maker: mk }, []);
    const r = rq && reqs.find((x) => x.id === rq);
    if (r) return teamChat(r, mk);
    v.innerHTML = `${backBar(name, "#/maker/team")}<div class="narrow list">${reqs.length ? reqs.map((x) => `<a class="mrow" href="#/maker/team?m=${esc(mk)}&r=${esc(x.id)}"><span class="grow"><strong translate="no">${esc(x.file_name || t("Richiesta"))}</strong><br>
      <span class="small muted">${esc(x.customer_name)} · ${esc(statusText(x.status))}</span>${x.last_message ? `<br><span class="small" translate="no">${esc(String(x.last_message).slice(0, 120))}</span>` : ""}</span></a>`).join("") : `<p class="muted">${T("Nessuna richiesta aperta.")}</p>`}</div>`;
    return;
  }
  v.innerHTML = `${backBar(t("Team"), back)}<div class="narrow"><p class="muted">${T("Qui trovi i maker che aiuti. Per entrare in un team chiedi il codice al titolare.")}</p>
    <div class="row"><input id="tc" class="grow" maxlength="8" placeholder="${T("Codice del team")}" style="text-transform:uppercase"><button class="btn" id="tj">${T("Entra")}</button></div>
    <div class="list" style="margin-top:12px">${list.map((m) => `<div class="mrow"><a class="grow" href="#/maker/team?m=${esc(m.maker_id)}">🖨 <strong translate="no">${esc(m.name)}</strong></a><button class="btn ghost small" data-x="${esc(m.maker_id)}">${T("Esci")}</button></div>`).join("")}</div></div>`;
  $("tc").oninput = (e) => (e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8));
  $("tj").onclick = async (e) => { const c = $("tc").value; if (c.length !== 8) return; const n = await act(e.currentTarget, () => rpc("team_join", { p_code: c })); if (n !== undefined) { toast(t("Ora fai parte del team di {0}", n)); team(); } };
  v.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => { if ((await act(b, () => rpc("team_remove", { p_maker: b.dataset.x, p_user: myId() }))) !== undefined) team(); }));
}
async function teamChat(r, makerId) {
  const v = view();
  v.innerHTML = `${backBar(r.file_name || t("Richiesta"), "#/maker/team?m=" + makerId)}<div class="narrow"><p class="small muted">${T("Scrivi a nome del maker: in fondo al messaggio compare il tuo nome.")}</p>
    <div class="chat" style="height:60vh"><div class="msgs" id="msgs"></div><form class="composer" id="tf"><input id="t" maxlength="900" placeholder="${T("Messaggio")}"><button class="btn">${T("Invia")}</button></form></div></div>`;
  const load = async () => {
    const msgs = await rpcOr("team_messages", { p_request: r.id }, []);
    if (!$("msgs")) return;
    $("msgs").innerHTML = msgs.map((m) => m.kind === "event" ? `<div class="event">${esc(m.body)}</div>` : `<div class="bubble ${m.from_maker ? "me" : "other"}"><span translate="no">${esc(m.body)}</span><span class="time">${esc(fmtWhen(m.created_at))}</span></div>`).join("");
    $("msgs").scrollTop = $("msgs").scrollHeight;
  };
  $("tf").onsubmit = async (e) => { e.preventDefault(); const body = $("t").value.trim(); if (!body) return; try { await rpc("team_send", { p_request: r.id, p_body: body }); $("t").value = ""; load(); } catch (er) { toast(errText(er)); } };
  load();
}

// ================================================================ API per negozi
export async function apiKeys() {
  if (requireAccount()) return;
  setTitle(t("API per negozi"));
  const v = view();
  const list = await rpcOr("api_keys_list", {}, null);
  v.innerHTML = `${backBar(t("API per negozi"), back)}<div class="narrow"><p class="muted">${T("Se hai un negozio online o un gestionale, può mandare le richieste di stampa ai maker da solo, con una chiave segreta. Le richieste arrivano a tuo nome e le vedi anche qui nell'app.")}</p>
    <div class="row"><button class="btn" id="new">+ ${T("Nuova chiave")}</button><a class="btn ghost" href="../api/" target="_blank" rel="noopener">${T("Istruzioni")}</a></div>
    ${list == null ? loading() : list.length ? `<div class="list" style="margin-top:12px">${list.map((k) => `<div class="mrow"><span class="grow"><strong translate="no">${esc(k.name)}</strong><br><span class="small muted"><code>${esc(k.prefix)}…</code> · ${k.last_used_at ? T("ultimo uso {0}", fmtWhen(k.last_used_at)) : T("mai usata")}</span></span>
      ${k.revoked ? chip(T("Revocata"), "bad") : `<button class="btn ghost small" data-rv="${esc(k.id)}">${T("Revoca")}</button>`}</div>`).join("")}</div>`
      : empty("🔐", t("Nessuna chiave"), t("Crea una chiave e incollala nel tuo negozio o gestionale."))}
    <div class="card" style="margin-top:14px"><h3>🏠 ${T("Home Assistant")}</h3>
      <p class="small">${T("Vedi le tue richieste, le nuove richieste da maker, le manutenzioni e le bobine come sensori di Home Assistant. Crea una chiave in questa pagina, poi in secrets.yaml scrivi: printprompt_key: \"Bearer LA_TUA_CHIAVE\" e incolla questo in configuration.yaml:")}</p>
      <pre class="code" translate="no">${esc(haYaml())}</pre><button class="btn ghost small" id="ha-copy">${T("Copia la configurazione")}</button></div></div>`;
  $("ha-copy").onclick = async () => { await navigator.clipboard?.writeText(haYaml()).catch(() => {}); toast(t("Copiato")); };
  $("new").onclick = async () => {
    const r = await formBox({ title: t("Nuova chiave API"), fields: [{ id: "n", label: t("Nome (es. il tuo negozio)"), required: true, max: 60 }], ok: t("Crea"), validate: (x) => (x.n.trim().length >= 2 ? null : t("Nome (es. il tuo negozio)")) });
    if (!r) return;
    try {
      const key = await rpc("api_key_create", { p_name: r.n.trim() });
      const dl = dialog(`<h2>${T("Copia la chiave adesso")}</h2><p>${T("Per sicurezza non la vedrai più. Tienila segreta: chi la ha può mandare richieste a tuo nome.")}</p><pre class="src" translate="no">${esc(key)}</pre>
        <div class="row end"><button class="btn" data-ok>${T("Copia e chiudi")}</button></div>`);
      dl.querySelector("[data-ok]").onclick = async () => { await navigator.clipboard?.writeText(key).catch(() => {}); toast(t("Chiave copiata")); dl.close(); apiKeys(); };
    } catch (e) { toast(errText(e)); }
  };
  v.querySelectorAll("[data-rv]").forEach((b) => (b.onclick = async () => { if ((await act(b, () => rpc("api_key_revoke", { p_id: b.dataset.rv }))) !== undefined) apiKeys(); }));
}

// ================================================================ Maker PRO
export async function makerPro() {
  if (appReturn("Maker PRO", back)) return;
  if (requireAccount(t("Per diventare maker serve un account gratuito."))) return;
  setTitle("Maker PRO");
  const v = view();
  v.innerHTML = backBar("Maker PRO", back) + loading();
  // ritorno dalla pagina di Stripe
  const hp = new URLSearchParams(location.hash.split("?")[1] || "");
  if (hp.get("session")) {
    history.replaceState(null, "", "#/maker/pro");
    await payCall({ action: "pro_confirm", session_id: hp.get("session") }).then(() => toast(t("Maker Pro attivato. Grazie!"))).catch((e) => toast(errText(e)));
  } else if (hp.get("cancelled")) { history.replaceState(null, "", "#/maker/pro"); toast(t("Pagamento annullato: non ti è stato addebitato nulla.")); }
  const [i, isMaker, sub] = await Promise.all([rpcOr("pro_info", {}, null), refreshMe().then(() => !!state.maker).catch(() => !!state.maker), rpcOr("my_pro_subscription", {}, null)]);
  if (!i) { v.innerHTML = backBar("Maker PRO", back) + `<p class="muted">${T("Maker Pro al momento non è disponibile.")}</p>`; return; }
  const active = i.pro_until && new Date(i.pro_until) > new Date();
  const subOn = sub && ["active", "trialing", "past_due"].includes(sub.status);
  const saving = i.price_month > 0 ? Math.round((1 - i.price_year / (i.price_month * 12)) * 100) : 0;
  const subBox = !subOn ? "" : `<div class="card"><h3>${T("Il tuo abbonamento")}</h3>
    <p>${sub.plan === "year" ? T("Annuale") : T("Mensile")} · ${sub.status === "trialing" ? T("in prova gratuita") : sub.status === "past_due" ? T("pagamento non riuscito: aggiorna la carta") : T("attivo")}</p>
    <p class="small muted">${sub.cancel_at_period_end ? T("Disdetto: resta attivo fino al {0}, poi non si rinnova.", fmtDay(sub.period_end)) : T("Si rinnova da solo il {0}.", fmtDay(sub.period_end))}</p>
    <button class="btn ghost small" id="subToggle">${sub.cancel_at_period_end ? T("Riattiva il rinnovo") : T("Disdici il rinnovo")}</button></div>`;
  v.innerHTML = `${backBar("Maker PRO", back)}<div class="narrow"><div class="pro-hero"><h2>Maker <span class="pro-badge">PRO</span></h2><p>${T("Fatti trovare prima e mostra di più.")}</p></div>
    ${[["⭐", "Badge PRO accanto al tuo nome, sulla mappa, nell'elenco e nel profilo"], ["🔝", "In evidenza: in cima all'elenco dei maker della zona"], ["🛍", "Vetrina fino a 100 oggetti (invece di 20)"], ["🖼", "Galleria fino a 40 foto (invece di 12)"]].map(([e, x]) => `<p class="row" style="flex-wrap:nowrap"><span style="font-size:20px">${e}</span> ${T(x)}</p>`).join("")}
    <hr>${!i.enabled ? `<p class="muted">${T("Maker Pro al momento non è disponibile.")}</p>` : !isMaker ? `<p class="muted">${T("Maker Pro è per chi stampa: attiva prima il tuo profilo maker.")}</p>`
      : `${active ? `<div class="notice">✅ ${T("Maker Pro attivo fino al {0}", fmtDay(i.pro_until))}</div>` : ""}${subBox}
      ${subOn || isIOS ? "" : `<button class="plan card" data-plan="month"><strong>${T("Mensile")}</strong><span class="big">${T("{0} € al mese", num(i.price_month))}</span></button>
      <button class="plan card" data-plan="year"><strong>${T("Annuale")}</strong><span class="big">${T("{0} € all'anno", num(i.price_year))}</span>${saving > 0 ? chip(T("risparmi il {0}%", saving), "green") : ""}</button>
      <p class="small muted">${!i.trial_used && i.trial_days > 0 ? T("I primi {0} giorni sono gratis: paghi solo dopo, e puoi disdire quando vuoi.", i.trial_days) : T("Paghi con carta su una pagina sicura di Stripe. Puoi disdire quando vuoi.")}</p>`}
      ${i.note ? `<p class="small">${esc(i.note)}</p>` : ""}`}</div>`;
  v.querySelectorAll("[data-plan]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { const r = await payCall({ action: "pro_subscribe", plan: b.dataset.plan }); openExternal(r.url); } catch (e) { toast(errText(e)); b.disabled = false; }
  }));
  $("subToggle")?.addEventListener("click", async (e) => {
    if ((await act(e.currentTarget, () => payCall({ action: sub.cancel_at_period_end ? "pro_resume" : "pro_cancel" }))) !== undefined) makerPro();
  });
}

// ================================================================ Guide e tutorial
let guidesCache = null;
export async function makerGuides() {
  setTitle(t("Guide per maker"));
  const v = view();
  guidesCache ??= await fetch(new URL("../guides.json", import.meta.url)).then((r) => r.json()).catch(() => ({}));
  const list = guidesCache.makerGuides || [];
  const pick = (g) => g[lang] || g.en || g.it;
  v.innerHTML = `${backBar(t("Guide per maker"), back)}<div class="narrow"><p class="muted">${T("Brevi guide pratiche per stampare meglio e lavorare con i clienti. I valori sono indicativi: ogni macchina e ogni bobina sono un po' diverse.")}</p>
    ${list.map((g) => `<details class="card"><summary><strong>${esc(g.emoji)} ${esc(pick(g)[0])}</strong></summary><p style="white-space:pre-wrap">${esc(pick(g)[1])}</p></details>`).join("")}</div>`;
}
export function makerTutorial() {
  setTitle(t("Tutorial per nuovi maker"));
  const steps = [["👤", "1. Il tuo profilo", "Nome, città, foto e una frase su cosa stampi meglio. I clienti scelgono chi sembra affidabile.", "Modifica profilo", "#/maker/profilo"],
    ["🖨", "2. La tua stampante", "Aggiungi la stampante con una foto vera, materiali e colori che hai.", "Aggiungi stampante", "#/maker/stampante/nuova"],
    ["💶", "3. I prezzi", "Calcola tariffe giuste partendo da filamento, corrente e usura: le applichi a tutte le stampanti.", "Calcola tariffe", "#/maker/tariffe"],
    ["💬", "4. La prima offerta", "Rispondi presto (anche solo \"ci guardo stasera\"), proponi prezzo e data in chat. Chi risponde entro un'ora vince più lavori.", "Vai alle chat", "#/chat"],
    ["🛍", "5. La vetrina", "Metti in vetrina gli oggetti che stampi spesso: i clienti li ordinano con un tocco.", "Apri la vetrina", "#/maker/vetrina"],
    ["⭐", "6. Le recensioni", "Manda una foto del pezzo finito e chiedi una recensione: le prime 5 fanno la differenza.", "Ho capito", back]];
  view().innerHTML = `${backBar(t("Tutorial per nuovi maker"), back)}<div class="narrow">${steps.map(([e, title, text, btn, href]) => `<div class="card"><h3>${e} ${T(title)}</h3><p>${T(text)}</p><a class="btn ghost small" href="${href}">${T(btn)}</a></div>`).join("")}</div>`;
}

// ================================================================ Profilo del cliente (visto dal maker)
export async function customerProfile(rid) {
  if (requireAccount()) return;
  setTitle(t("Profilo del cliente"));
  const v = view();
  v.innerHTML = backBar(t("Profilo del cliente"), "#/chat/" + rid) + loading();
  const [p, d, bill] = await Promise.all([rpcOr("customer_profile", { p_request: rid }, null), rpcOr("request_detail", { p_id: rid }, null), rpcOr("billing_get", { p_request: rid }, null)]);
  if (!p) { v.innerHTML = backBar(t("Profilo del cliente"), "#/chat/" + rid) + empty("🙈", t("Richiesta non disponibile")); return; }
  const since = p.member_since ? new Date(p.member_since).getFullYear() : null;
  let rating = p.my_rating || 0;
  v.innerHTML = `${backBar(t("Profilo del cliente"), "#/chat/" + rid)}<div class="narrow">
    <div class="row">${avatar(p.name, null, true)}<div><h1 translate="no">${esc(p.name)}</h1><div>${p.rating_count ? `<span class="stars">${stars(Math.round(p.rating_avg))}</span> ${num(p.rating_avg, 1)} (${p.rating_count})` : `<span class="muted">${T("Ancora nessuna valutazione")}</span>`}</div></div></div>
    <p>${esc([p.completed === 1 ? t("1 stampa ricevuta") : t("{0} stampe ricevute", p.completed), p.cancelled > 0 ? t("{0} annullate", p.cancelled) : "", since ? t("su PrintPrompt dal {0}", since) : ""].filter(Boolean).join(" · "))}</p>
    ${bill && (bill.company || bill.vat_number) ? `<div class="card"><h3>${T("Dati di fatturazione")}</h3>${[bill.company, bill.vat_number ? t("P.IVA {0}", bill.vat_number) : "", bill.address, bill.sdi_pec].filter(Boolean).map((x) => `<p translate="no">${esc(x)}</p>`).join("")}</div>` : ""}
    ${d && d.role === "maker" && d.status === "completed" ? `<div class="card"><h3>${T("Com'è andata con questo cliente?")}</h3><p class="small muted">${T("Aiuta gli altri maker: puntualità al ritiro, chiarezza, cortesia.")}</p>
      <div class="starpick" id="sp">${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" class="${rating >= n ? "on" : ""}" aria-label="${n}">★</button>`).join("")}</div>
      <label for="cc">${T("Commento (facoltativo)")}</label><textarea id="cc" maxlength="500" rows="2">${esc(p.my_comment || "")}</textarea><button class="btn" id="save">${T("Salva valutazione")}</button></div>` : ""}
    ${p.reviews?.length ? `<h2>${T("Cosa dicono i maker")}</h2>${p.reviews.map((r) => `<div class="review"><span class="stars">${stars(r.rating)}</span> <strong translate="no">${esc(r.maker)}</strong>${r.comment ? `<p translate="no">${esc(r.comment)}</p>` : ""}</div>`).join("")}` : ""}</div>`;
  $("sp")?.querySelectorAll("button").forEach((b) => (b.onclick = () => { rating = +b.dataset.n; $("sp").querySelectorAll("button").forEach((x) => x.classList.toggle("on", +x.dataset.n <= rating)); }));
  $("save")?.addEventListener("click", async (e) => {
    if (!rating) return toast(t("Scegli da 1 a 5 stelle."));
    if ((await act(e.currentTarget, () => rpc("customer_review_submit", { p_request: rid, p_rating: rating, p_comment: $("cc").value.trim() }), t("Valutazione salvata"))) !== undefined) customerProfile(rid);
  });
}

// 130 · 58: collegamento con Home Assistant (come HomeAssistantUi.kt dell'app)
const haYaml = () => `rest:
  - resource: ${SUPABASE_URL}/functions/v1/api/v1/status
    scan_interval: 300
    headers:
      Authorization: !secret printprompt_key
    sensor:
      - name: "PrintPrompt richieste attive"
        value_template: "{{ value_json.customer.active }}"
      - name: "PrintPrompt pronte da ritirare"
        value_template: "{{ value_json.customer.ready }}"
      - name: "PrintPrompt offerte da guardare"
        value_template: "{{ value_json.customer.offers_to_answer }}"
      - name: "PrintPrompt nuove richieste (maker)"
        value_template: "{{ value_json.maker.new_requests if value_json.maker else 0 }}"
      - name: "PrintPrompt manutenzioni da fare"
        value_template: "{{ value_json.maker.maintenance_due if value_json.maker else 0 }}"
      - name: "PrintPrompt bobine in esaurimento"
        value_template: "{{ value_json.maker.low_spools if value_json.maker else 0 }}"
`;
