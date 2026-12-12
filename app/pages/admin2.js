// PrintPrompt web — 118 · Amministrazione, seconda parte (AdminCommunity e AdminOps nell'app):
// community (contenuti, foto, persone), crescita, contestazioni, messaggi mirati, funzioni e test A/B, registro.
import { t, T, tServer, esc, $, rpc, rpcOr, toast, errText, empty, loading, chip, confirmBox, dialog, act, photo, fmtWhen, euro, num, parseDecimal, onLeave } from "../core.js";
import { hint, segs, bars, wireBars, errorBox } from "./admin.js";

const param = (k) => new URLSearchParams(location.hash.split("?")[1] || "").get(k);
const kindLabel = (k) => ({ comment: t("Commento"), forum_q: t("Domanda del forum"), forum_a: t("Risposta del forum"), event: t("Evento"), city_post: t("Messaggio di gruppo"), design: t("Modello in libreria") })[k] || k;
const sourceLabel = (s) => ({ gallery: t("Galleria"), shop: t("Vetrina"), printer: t("Stampante"), review: t("Recensione"), challenge: t("Sfida"), avatar: t("Foto profilo") })[s] || s;
const disputeKind = (k) => ({ defect: t("Pezzo difettoso"), not_delivered: t("Non consegnato"), not_as_described: t("Diverso da quanto concordato"), late: t("In ritardo"),
  no_show: t("Non si è presentato al ritiro"), payment: t("Pagamento") })[k] || t("Altro");
const resolutionLabel = (r) => ({ refund_full: t("Rimborso completo"), refund_partial: t("Rimborso parziale"), reprint: t("Ristampa"), agreement: t("Accordo tra le parti"), none: t("Nessun rimborso") })[r] || "";
/** Esegue e ricarica; gli errori diventano un avviso (safeAdm nell'app). */
async function run(btn, fn, after, done) { if ((await act(btn, fn, done)) !== undefined) after(); }

// ================================================================ Community: contenuti, foto, persone
export async function community(body) {
  const part = param("p") || "flags";
  body.innerHTML = `<div class="row quick">${[["flags", "Contenuti"], ["photos", "Foto"], ["people", "Persone"]].map(([k, l]) => `<a class="chip${k === part ? " dark" : ""}" href="#/admin/community?p=${k}">${T(l)}</a>`).join("")}</div><div id="cp">${loading()}</div>`;
  const el = $("cp");
  if (part === "photos") return photosPart(el);
  if (part === "people") return peoplePart(el);
  return flagsPart(el);
}
async function flagsPart(el, open = true) {
  const list = await rpcOr("admin_community_flags", { p_open: open }, []);
  el.innerHTML = `${segs([["1", t("Da controllare")], ["0", t("Già gestiti")]], open ? "1" : "0", "data-o")}
    ${!list.length ? empty("💬", t("Niente da controllare"), t("Qui arrivano commenti, domande, eventi e modelli segnalati."))
    : list.map((f) => `<div class="card"><div class="row"><strong class="grow">${esc(kindLabel(f.kind))} · <span translate="no">${esc(f.owner_name)}</span></strong>${f.hidden ? chip(T("Nascosto"), "bad") : ""}</div>
      <p translate="no" class="pre clamp">${esc(f.content)}</p><p class="small muted">${T("{0} segnalazioni: {1}", f.flags, f.reasons)} · ${esc(fmtWhen(f.last_at))}</p>
      ${open ? `<div class="row"><button class="btn ghost small" data-a="restore" data-k="${esc(f.kind)}" data-id="${esc(f.target_id)}">${T("Va bene, rimetti")}</button>
        <button class="btn ghost small" data-a="hide" data-k="${esc(f.kind)}" data-id="${esc(f.target_id)}">${T("Tieni nascosto")}</button>
        <button class="btn ghost small danger-text" data-a="delete" data-k="${esc(f.kind)}" data-id="${esc(f.target_id)}">${T("Elimina")}</button></div>` : ""}</div>`).join("")}`;
  el.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => flagsPart(el, b.dataset.o === "1")));
  el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
    if (b.dataset.a === "delete" && !await confirmBox({ title: t("Eliminare?"), text: t("Non si può annullare."), ok: t("Elimina"), danger: true })) return;
    run(b, () => rpc("admin_community_action", { p_kind: b.dataset.k, p_id: b.dataset.id, p_action: b.dataset.a }), () => flagsPart(el, open), t("Fatto"));
  }));
}
async function photosPart(el, status = "blocked") {
  const [c, list] = await Promise.all([rpcOr("admin_photo_counts", {}, null), rpcOr("admin_photo_checks", { p_status: status }, [])]);
  el.innerHTML = `${c ? `<p class="small">${T("In coda {0} · nascoste da controllare {1} · controllate in 7 giorni {2}", c.pending, c.blocked, c.checked_week)}</p>
      ${c.pending > 0 && c.checked_week === 0 ? `<div class="notice bad">${T("Le foto restano in coda: controlla che la funzione «moderate» sia pubblicata su Supabase.")}</div>` : ""}` : ""}
    ${segs([["blocked", t("Nascoste")], ["confirmed", t("Confermate")], ["restored", t("Rimesse")]], status, "data-st")}
    ${!list.length ? empty("🖼️", t("Nessuna foto qui"), t("Le foto nascoste dal controllo automatico compaiono qui."))
    : `<div class="list">${list.map((p) => `<div class="card adm-row"><img class="thumb big" src="${esc(photo(p.photo_path))}" alt="${esc(p.reason || "")}" loading="lazy">
      <div class="grow"><strong>${esc(sourceLabel(p.source))} · <span translate="no">${esc(p.owner_name)}</span></strong>${p.category ? `<br><span class="small">${esc(p.category)}</span>` : ""}
        <p class="small">${esc(p.reason || "")}</p><p class="small muted">${esc(fmtWhen(p.checked_at || p.created_at))}</p>
        ${["blocked", "confirmed"].includes(p.status) ? `<div class="row"><button class="btn ghost small" data-d="restore" data-id="${esc(p.id)}">${T("Rimetti")}</button>
          ${p.status === "blocked" ? `<button class="btn ghost small" data-d="confirm" data-id="${esc(p.id)}">${T("Giusto così")}</button>` : ""}</div>` : ""}</div></div>`).join("")}</div>`}`;
  el.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => photosPart(el, b.dataset.st)));
  el.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => run(b, () => rpc("admin_photo_decide", { p_id: b.dataset.id, p_action: b.dataset.d }), () => photosPart(el, status), t("Fatto"))));
}
async function peoplePart(el) {
  const list = await rpcOr("admin_people_reported", {}, []);
  el.innerHTML = `${hint(t("Chi ha ricevuto segnalazioni negli ultimi 6 mesi. Con 5 persone diverse in 30 giorni l'account si sospende da solo in attesa che tu controlli."))}
    ${!list.length ? empty("👤", t("Nessuno"), t("Nessuna persona ha ricevuto segnalazioni."))
    : `<div class="list">${list.map((p) => `<button class="card adm-row" data-u="${esc(p.user_id)}"><div class="grow" style="text-align:left"><strong translate="no">${esc(p.name)}</strong>${p.email ? `<br><span class="small muted">${esc(p.email)}</span>` : ""}
      <br><span class="small">${T("{0} segnalazioni aperte su {1} · {2} sui contenuti", p.reports_open, p.reports_total, p.flags)}</span></div>
      ${p.suspended ? chip(p.auto ? T("Sospeso in automatico") : T("Sospeso"), "bad") : ""}</button>`).join("")}</div>`}`;
  el.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => personHistory(list.find((x) => x.user_id === b.dataset.u), () => peoplePart(el))));
}
/** La storia di una persona segnalata, con sospendi / riattiva (HistoryDialog). */
async function personHistory(p, onChanged) {
  const dl = dialog(`<h2 translate="no">${esc(p.name)}</h2><div id="hx">${loading()}</div>
    <div class="row end"><button class="btn ghost" data-x>${T("Chiudi")}</button><button class="btn${p.suspended ? "" : " danger"}" data-s>${p.suspended ? T("Riattiva l'account") : T("Sospendi")}</button></div>`, { wide: true });
  dl.querySelector("[data-x]").onclick = () => dl.close();
  dl.querySelector("[data-s]").onclick = (e) => run(e.currentTarget, () => rpc("admin_set_suspended", { p_user: p.user_id, p_suspended: !p.suspended, p_reason: p.suspended ? "" : t("Sospeso dall'amministratore dopo le segnalazioni.") }),
    () => { dl.close(); onChanged(); }, p.suspended ? t("Account riattivato") : t("Account sospeso"));
  const x = await rpcOr("admin_user_history", { p_user: p.user_id }, null);
  if (!dl.isConnected) return;
  if (!x) { dl.querySelector("#hx").innerHTML = `<p class="muted">${T("Non caricato")}</p>`; return; }
  const reps = x.reports || [], flags = x.flags || [], photos = x.photos || [];
  dl.querySelector("#hx").innerHTML = `<p class="small muted">${esc([x.email, x.is_maker ? t("Maker") : t("Cliente"), x.joined ? t("iscritto {0}", fmtWhen(x.joined)) : ""].filter(Boolean).join(" · "))}</p>
    ${x.suspended ? `<p class="small bad">${esc(x.reason || t("Sospeso"))}</p>` : ""}
    <h3>${T("Segnalazioni ({0})", reps.length)}</h3>${reps.slice(0, 30).map((r) => `<div class="quote"><strong class="small">${esc([r.type, r.reason, r.status].join(" · "))}${r.action ? " → " + esc(r.action) : ""}</strong>
      ${r.details ? `<p class="small" translate="no">${esc(r.details)}</p>` : ""}${r.snapshot ? `<p class="small clamp" translate="no">${esc(r.snapshot)}</p>` : ""}<p class="small muted">${esc(fmtWhen(r.created_at))}</p></div>`).join("")}
    ${flags.length ? `<h3>${T("Contenuti della community segnalati ({0})", flags.length)}</h3>${flags.slice(0, 30).map((f) => `<p class="small clamp">• ${esc(kindLabel(f.kind))} · ${esc(f.reason)} · ${esc(f.status)}: <span translate="no">${esc(f.content)}</span></p>`).join("")}` : ""}
    ${photos.length ? `<h3>${T("Foto nascoste ({0})", photos.length)}</h3>${photos.slice(0, 20).map((f) => `<p class="small">• ${esc(sourceLabel(f.source))} · ${esc(f.status)} · ${esc(f.reason)}</p>`).join("")}` : ""}`;
}

// ================================================================ Crescita
export async function growth(body, _r, weeks = +(param("w") || 12)) {
  body.innerHTML = `${segs([8, 12, 26, 52].map((w) => [w, t("{0} settimane", w)]), weeks, "data-w")}<div id="gr">${loading()}</div>`;
  body.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { location.hash = "#/admin/crescita?w=" + b.dataset.w; }));
  let d;
  try { d = await rpc("admin_growth", { p_weeks: weeks }); } catch (e) { errorBox($("gr"), e, () => growth(body, _r, weeks)); return; }
  const lab = (w) => { const p = String(w.week).split("-"); return p.length === 3 ? `${p[2]}/${p[1]}` : String(w.week); };
  const g = (k) => d.map((w) => ({ label: lab(w), v: Number(w[k]) || 0 }));
  const sum = (k) => d.reduce((a, w) => a + (Number(w[k]) || 0), 0);
  const req = sum("requests"), acc = sum("accepted"), done = sum("completed");
  $("gr").innerHTML = `<div class="adm-grid">${bars(t("Iscritti"), g("signups"))}${bars(t("Persone che hanno aperto l'app"), g("active_users"))}${bars(t("Richieste inviate"), g("requests"))}
      ${bars(t("Stampe consegnate"), g("completed"))}${bars(t("Valore consegnato (€)"), g("value_eur"), euro)}</div>
    <div class="card"><h3>${T("Conversione nel periodo")}</h3><p>${T("{0} richieste → {1} accettate ({2}%) → {3} consegnate ({4}%)", req, acc, req ? Math.floor((acc * 100) / req) : 0, done, req ? Math.floor((done * 100) / req) : 0)}</p>
      <p>${T("{0} nuovi maker · {1} creazioni con l'AI", sum("new_makers"), sum("ai_creations"))}</p>${hint(t("Il valore è la somma dei prezzi delle offerte consegnate: i pagamenti non passano ancora dall'app."))}</div>
    <details class="card"><summary>${T("Tabella settimana per settimana")}</summary><div class="scroll"><table class="adm-table"><thead><tr><th>${T("Settimana")}</th><th class="num">${T("Iscritti")}</th><th class="num">${T("Attivi")}</th>
      <th class="num">${T("Richieste")}</th><th class="num">${T("Accettate")}</th><th class="num">${T("Consegnate")}</th><th class="num">${T("Valore")}</th><th class="num">${T("Nuovi maker")}</th><th class="num">${T("Creazioni AI")}</th></tr></thead>
      <tbody>${d.map((w) => `<tr><td>${esc(w.week)}</td><td class="num">${w.signups}</td><td class="num">${w.active_users}</td><td class="num">${w.requests}</td><td class="num">${w.accepted}</td>
        <td class="num">${w.completed}</td><td class="num">${esc(euro(w.value_eur))}</td><td class="num">${w.new_makers}</td><td class="num">${w.ai_creations}</td></tr>`).join("")}</tbody></table></div></details>`;
  wireBars($("gr"));
}

// ================================================================ Contestazioni
export async function disputes(body, _r, open = param("v") !== "chiuse") {
  body.innerHTML = `<div class="row quick"><a class="chip${open ? " dark" : ""}" href="#/admin/contestazioni">${T("Aperte")}</a><a class="chip${open ? "" : " dark"}" href="#/admin/contestazioni?v=chiuse">${T("Chiuse")}</a></div>
    ${hint(t("Qui arrivano le contestazioni e i difetti segnalati dopo la consegna. Leggi la chat della richiesta, poi decidi."))}<div id="dl">${loading()}</div>`;
  const list = await rpcOr("admin_disputes", { p_open: open }, []);
  const st = (s) => ({ open: t("Aperta"), waiting: t("In attesa"), resolved: t("Chiusa") })[s] || t("Respinta");
  $("dl").innerHTML = !list.length ? `<p class="muted">${T("Nessuna contestazione.")}</p>` : list.map((x) => `<div class="card"><div class="row"><strong class="grow">${esc(disputeKind(x.kind))} · <span translate="no">${esc(x.file_name)}</span></strong>${chip(esc(st(x.status)))}</div>
    <p translate="no" class="pre clamp">${esc(x.description)}</p>
    <p class="small muted">${T("Aperta da {0} ({1}) · {2}", x.opened_by_name, x.opened_by_role, fmtWhen(x.created_at))}<br>${T("Cliente: {0} {1}", x.customer_name, x.customer_email || "")}<br>${T("Maker: {0} {1}", x.maker_name, x.maker_email || "")}<br>
      ${esc([x.offer_price != null ? t("Offerta {0} €", num(x.offer_price)) : "", t("stato della richiesta: {0}", x.request_status)].filter(Boolean).join(" · "))}</p>
    ${x.resolution ? `<p><strong>${esc(resolutionLabel(x.resolution))}${x.refund_amount != null ? " · " + esc(euro(x.refund_amount)) : ""}</strong></p>` : ""}${x.admin_note ? `<p class="small">📝 ${esc(x.admin_note)}</p>` : ""}
    <div class="row end"><button class="btn small" data-id="${esc(x.id)}">${open ? T("Decidi") : T("Modifica")}</button></div></div>`).join("");
  $("dl").querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => decide(list.find((x) => x.id === b.dataset.id), () => disputes(body, _r, open))));
}
function decide(x, onDone) {
  const f = { status: x.status === "open" ? "resolved" : x.status, res: x.resolution || "agreement" };
  const dl = dialog(`<h2>${T("Decisione")}</h2><h3>${T("Stato")}</h3><div id="ds"></div><div id="dr"></div>
    <label for="dn">${T("Nota per cliente e maker")}</label><textarea id="dn" rows="3" maxlength="1000">${esc(x.admin_note || "")}</textarea>
    ${hint(t("Cliente e maker ricevono un avviso e la decisione compare nella chat. Se il cliente ha pagato nell'app, il rimborso parte da solo e al maker va il resto. Altrimenti il rimborso lo fa chi ha ricevuto il pagamento."))}
    <div class="row end"><button class="btn ghost" data-x>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
  const draw = () => {
    const amount = dl.querySelector("#da")?.value ?? (x.refund_amount != null ? num(x.refund_amount) : "");
    dl.querySelector("#ds").innerHTML = segs([["waiting", t("Chiedi altre informazioni")], ["resolved", t("Chiudi con una decisione")], ["rejected", t("Respingi")]], f.status, "data-st");
    dl.querySelector("#dr").innerHTML = f.status !== "resolved" ? "" : `<h3>${T("Esito")}</h3>${segs(["refund_full", "refund_partial", "reprint", "agreement", "none"].map((k) => [k, resolutionLabel(k)]), f.res, "data-r")}
      ${["refund_full", "refund_partial"].includes(f.res) ? `<label for="da">${T("Importo rimborsato (€)")}</label><input id="da" inputmode="decimal" maxlength="8" value="${esc(amount)}">` : ""}`;
    dl.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { f.status = b.dataset.st; draw(); }));
    dl.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { f.res = b.dataset.r; draw(); }));
  };
  draw();
  dl.querySelector("[data-x]").onclick = () => dl.close();
  dl.querySelector("[data-ok]").onclick = (e) => run(e.currentTarget, () => rpc("admin_dispute_update", { p_id: x.id, p_status: f.status, p_resolution: f.status === "resolved" ? f.res : "",
    p_amount: f.status === "resolved" && ["refund_full", "refund_partial"].includes(f.res) ? parseDecimal(dl.querySelector("#da")?.value) : null, p_note: dl.querySelector("#dn").value.trim() }),
    () => { dl.close(); onDone(); }, t("Salvato"));
}

// ================================================================ Messaggi mirati
export async function messages(body) {
  const f = { audience: "all", city: "", count: null };
  let timer = null;
  body.innerHTML = `<div class="narrow">${hint(t("Un avviso nell'app (e sul telefono entro 15 minuti) solo alle persone che scegli."))}<div id="au"></div>
    <label for="mcity">${T("Città (facoltativa)")}</label><input id="mcity" maxlength="60">${hint(t("Maker di quella città e iscritti al suo gruppo"))}
    <p><strong id="cnt">${T("Conto i destinatari…")}</strong></p>
    <label for="mt">${T("Titolo")}</label><input id="mt" maxlength="120"><label for="mb">${T("Messaggio")}</label><textarea id="mb" rows="4" maxlength="1000"></textarea>
    <button class="btn wide" id="send" disabled>${T("Invia")}</button></div>`;
  const canSend = () => { $("send").disabled = $("mt").value.trim().length < 3 || !(f.count > 0); };
  const count = () => {
    clearTimeout(timer); f.count = null; $("cnt").textContent = t("Conto i destinatari…"); canSend();
    timer = setTimeout(async () => {
      f.count = await rpcOr("admin_broadcast_target", { p_title: "", p_body: "", p_audience: f.audience, p_city: f.city || null, p_dry: true }, null);
      if (!$("cnt")) return;
      $("cnt").textContent = f.count == null ? t("Non caricato") : f.count === 1 ? t("1 destinatario") : t("{0} destinatari", f.count);
      canSend();
    }, 400);
  };
  const drawAud = () => {
    $("au").innerHTML = segs([["all", t("Tutti")], ["makers", t("Solo maker")], ["customers", t("Solo clienti")], ["makers_inactive", t("Maker fermi da 30 giorni")]], f.audience, "data-a");
    $("au").querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => { f.audience = b.dataset.a; drawAud(); count(); }));
  };
  drawAud(); count();
  onLeave(() => clearTimeout(timer));
  $("mcity").oninput = (e) => { f.city = e.target.value.trim(); count(); };
  $("mt").oninput = canSend;
  $("send").onclick = async (e) => {
    const title = $("mt").value.trim();
    if (!await confirmBox({ title: t("Inviare a {0} persone?", f.count || 0), text: title, ok: t("Invia") })) return;
    const n = await act(e.target, () => rpc("admin_broadcast_target", { p_title: title, p_body: $("mb").value.trim(), p_audience: f.audience, p_city: f.city || null, p_dry: false }));
    if (n !== undefined) { toast(t("Inviato a {0} persone", n)); $("mt").value = ""; $("mb").value = ""; canSend(); }
  };
}

// ================================================================ Funzioni e test A/B
export async function flags(body) {
  const [list, tests] = await Promise.all([rpc("admin_flags"), rpcOr("admin_ab_list", {}, [])]);
  body.innerHTML = `${hint(t("Accendi o spegni parti dell'app per tutti, senza pubblicare un aggiornamento. I telefoni le leggono all'apertura dell'app."))}
    <div class="card">${list.map((f) => `<div class="flag"><div class="grow"><strong class="mono">${esc(f.key)}</strong>${f.note ? `<br><span class="small muted">${esc(tServer(f.note))}</span>` : ""}
      ${f.value ? `<br><span class="small mono">= ${esc(String(f.value).slice(0, 200))}</span>` : ""}${["min_version", "app_notice"].includes(f.key) ? `<br><button class="linkish small" data-val="${esc(f.key)}">${T("Cambia il valore")}</button>` : ""}</div>
      <label class="switch"><input type="checkbox" data-k="${esc(f.key)}" ${f.enabled ? "checked" : ""} aria-label="${esc(f.key)}"><span></span></label></div>`).join("")}</div>
    <h2>${T("Test A/B")}</h2>${hint(t("Metà delle persone vede un testo, metà un altro: qui vedi quale funziona meglio. Il titolo di «Invita amici» è già collegato."))}
    ${(tests || []).map((x) => `<div class="card"><div class="row"><strong class="grow mono">${esc(x.key)}</strong>${chip(x.active ? T("Attivo") : T("Fermo"))}</div>${x.description ? hint(x.description) : ""}
      ${(x.variants || []).map((va) => { const r = (x.results || []).find((y) => y.variant === va.name); return `<p>${esc(va.name)}: <span translate="no">${esc(va.value)}</span><br><span class="small muted">${r ? T("{0} persone · {1} conversioni · {2}%", r.people, r.converted, r.rate) : T("ancora nessuno")}</span></p>`; }).join("")}
      <button class="btn ghost small" data-ab="${esc(x.key)}">${T("Modifica")}</button></div>`).join("")}
    <button class="btn ghost" id="newab">+ ${T("Nuovo test")}</button>`;
  const reload = () => flags(body);
  body.querySelectorAll("[data-k]").forEach((c) => (c.onchange = async () => {
    try { await rpc("admin_flag_set", { p_key: c.dataset.k, p_enabled: c.checked, p_value: null }); toast(t("Salvato")); reload(); } catch (e) { c.checked = !c.checked; toast(errText(e)); }
  }));
  body.querySelectorAll("[data-val]").forEach((b) => (b.onclick = () => {
    const f = list.find((x) => x.key === b.dataset.val);
    const dl = dialog(`<h2 class="mono">${esc(f.key)}</h2><label for="fv">${f.key === "min_version" ? T("Numero di build minimo (versionCode)") : T("Testo dell'avviso")}</label>
      <textarea id="fv" rows="3" maxlength="500">${esc(f.value || "")}</textarea><div class="row end"><button class="btn ghost" data-x>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
    dl.querySelector("[data-x]").onclick = () => dl.close();
    dl.querySelector("[data-ok]").onclick = (e) => { const v = dl.querySelector("#fv").value.trim(); run(e.currentTarget, () => rpc("admin_flag_set", { p_key: f.key, p_enabled: !!v, p_value: v }), () => { dl.close(); reload(); }, t("Valore salvato")); };
  }));
  const editTest = (x) => {
    const isNew = !x;
    x = x || { key: "", description: "", active: true, variants: [{ name: "A", value: "" }, { name: "B", value: "" }] };
    const dl = dialog(`<h2>${T("Test A/B")}</h2><label for="ak">${T("Codice (lo usa l'app)")}</label><input id="ak" maxlength="40" value="${esc(x.key)}" ${isNew ? "" : "disabled"}>
      <label for="ad">${T("Cosa misura")}</label><input id="ad" maxlength="300" value="${esc(x.description || "")}">
      <label for="aa">${T("Variante A")}</label><input id="aa" maxlength="200" value="${esc(x.variants?.[0]?.value || "")}"><label for="ab">${T("Variante B")}</label><input id="ab" maxlength="200" value="${esc(x.variants?.[1]?.value || "")}">
      <label class="check"><input type="checkbox" id="ac" ${x.active ? "checked" : ""}> ${T("Attivo")}</label>${hint(t("Un test nuovo funziona solo dove l'app usa quel codice: per ora «invite_title»."))}
      <div class="row end"><button class="btn ghost" data-x>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
    const key = dl.querySelector("#ak");
    key.oninput = () => { key.value = key.value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 40); };
    dl.querySelector("[data-x]").onclick = () => dl.close();
    dl.querySelector("[data-ok]").onclick = (e) => {
      const k = key.value, a = dl.querySelector("#aa").value.trim(), b = dl.querySelector("#ab").value.trim();
      if (k.length < 2 || !a || !b) return toast(t("Scrivi il codice e le due varianti."));
      run(e.currentTarget, () => rpc("admin_ab_save", { p_key: k, p_description: dl.querySelector("#ad").value.trim(), p_active: dl.querySelector("#ac").checked, p_variants: [{ name: "A", value: a }, { name: "B", value: b }] }),
        () => { dl.close(); reload(); }, t("Salvato"));
    };
  };
  body.querySelectorAll("[data-ab]").forEach((b) => (b.onclick = () => editTest(tests.find((x) => x.key === b.dataset.ab))));
  $("newab").onclick = () => editTest(null);
}

// ================================================================ Registro
export async function log(body) {
  const list = await rpcOr("admin_log_list", { p_limit: 300 }, []);
  body.innerHTML = `${hint(t("Ogni modifica fatta da un admin: sospensioni, segnalazioni, foto, catalogo, funzioni, messaggi. Non si può cancellare dall'app."))}
    ${!list.length ? `<p class="muted">${T("Ancora nessuna azione registrata.")}</p>` : `<div class="list">${list.map((r) => { const det = r.details && JSON.stringify(r.details) !== "{}" ? JSON.stringify(r.details) : "";
      return `<div class="logrow"><strong class="small mono">${esc(r.action)} · ${esc(r.target)}</strong><br><span class="small muted">${esc(r.admin_name)} · ${esc(fmtWhen(r.created_at))}</span>
      ${det ? `<br><code class="small">${esc(det.slice(0, 400))}</code>` : ""}</div>`; }).join("")}</div>`}`;
}
