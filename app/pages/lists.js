// PrintPrompt web — 112 · Le liste e le guide del Profilo: preferiti, bloccati, invita amici, desideri,
// collezioni, ricerche salvate, le mie stampe, oggetti salvati, guida, info, materiali, tutorial, calcola prezzo.
import {
  sb, state, t, T, esc, u, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, setTitle, backBar, empty, loading,
  confirmBox, formBox, wire, act, avatar, photo, fmtDay, euro, num, requireAccount, share, fmtMinutes, parseDecimal, chip, PLAY_URL, hasRoute,
  edge,
} from "../core.js";
import { lang } from "../i18n.js";
import { quote, MATERIALS, PRICING } from "../estimate.js";

// ---------------------------------------------------------------- Maker preferiti
export async function favorites() {
  if (requireAccount(t("Accedi per salvare i maker preferiti."))) return;
  setTitle(t("Maker preferiti"));
  const v = view();
  v.innerHTML = backBar(t("Maker preferiti")) + loading(t("Carico i preferiti…"));
  let list;
  try { list = await rpc("my_favorites"); } catch (e) {
    v.innerHTML = backBar(t("Maker preferiti")) + empty("⚠️", t("Preferiti non caricati"), errText(e), `<button class="btn" data-reload>${T("Riprova")}</button>`);
    return;
  }
  v.innerHTML = backBar(t("Maker preferiti")) + (list.length ? `<div class="list">${list.map((m) => `
    <div class="maker"><a class="row grow" href="#/m/${esc(m.id)}">${avatar(m.display_name, m.avatar)}
      <span class="grow"><strong>${u(m.display_name)}</strong>${m.verified ? " " + chip("✓", "dark") : ""}
      <br><span class="small muted">${u(m.city || "")} · ${m.rating_count ? `★ ${num(m.rating_avg, 1)} (${m.rating_count})` : T("Nuovo")}${m.available ? "" : " · " + T("In pausa: al momento non accetta richieste")}</span></span></a>
      <button class="btn ghost small" data-act="share" data-id="${esc(m.id)}" aria-label="${T("Condividi il profilo")}">↗</button>
      <button class="btn ghost small" data-act="remove" data-id="${esc(m.id)}" aria-label="${T("Togli dai preferiti")}">♥</button></div>`).join("")}</div>`
    : empty("♡", t("Nessun preferito"), t("Tocca il cuore nella pagina di un maker per ritrovarlo qui, anche quando sei lontano."), `<a class="btn" href="#/">${T("Trova un maker")}</a>`));
  wire(v, {
    remove: async (id, b) => { await act(b, () => q(sb.from("favorite_makers").delete().eq("user_id", myId()).eq("maker_id", id)), t("Tolto dai preferiti")); favorites(); },
    share: (id) => { const m = list.find((x) => x.id === id); share(t("{0} su PrintPrompt", m?.display_name || ""), `${location.origin}/m/?id=${id}`); },
  });
}

// ---------------------------------------------------------------- Utenti bloccati
export async function blocked() {
  if (requireAccount()) return;
  setTitle(t("Utenti bloccati"));
  const v = view();
  v.innerHTML = backBar(t("Utenti bloccati")) + loading();
  const list = await rpc("my_blocks").catch((e) => { toast(errText(e)); return []; });
  v.innerHTML = backBar(t("Utenti bloccati")) + (list.length ? `<div class="list">${list.map((b) => `<div class="maker"><div class="avatar" translate="no">${esc((b.name || "?")[0])}</div>
    <div class="grow"><strong>${u(b.name || "?")}</strong><br><span class="small muted">${fmtDay(b.created_at)}</span></div>
    <button class="btn ghost small" data-act="unblock" data-id="${esc(b.user_id)}">${T("Sblocca")}</button></div>`).join("")}</div>`
    : empty("🚫", t("Nessun utente bloccato"), t("Puoi bloccare qualcuno dal menu ⋮ della chat: non potrete più scrivervi né mandarvi richieste.")));
  wire(v, { unblock: async (id, b) => { await act(b, () => rpc("unblock_user", { p_user: id }), t("Sbloccato")); blocked(); } });
}

// ---------------------------------------------------------------- Invita amici
export async function invite() {
  if (requireAccount()) return;
  setTitle(t("Invita amici"));
  const v = view();
  v.innerHTML = backBar(t("Invita amici")) + loading();
  let r;
  try { r = await rpc("my_referral"); } catch (e) { v.innerHTML = backBar(t("Invita amici")) + empty("⚠️", t("Non riesco a caricare"), errText(e)); return; }
  const title = await rpcOr("ab_assign", { p_key: "invite_title" }, null);
  const used = r.invited ?? 0;
  v.innerHTML = `${backBar(t("Invita amici"))}<div class="card"><h2>${esc(t(title?.value || "Porta un amico su PrintPrompt"))}</h2>
    <p>${T("Tu e il tuo amico ricevete 5 € di credito quando la sua prima stampa pagata nell'app (almeno 15 €) viene consegnata.")}</p>
    <p class="small muted">${T("Il tuo codice")}</p><p class="code" translate="no">${esc(r.code || "")}</p>
    <p class="small">${used === 1 ? T("1 amico l'ha già usato") : T("{0} amici l'hanno già usato", used)}</p>
    <div class="row"><button class="btn" data-act="share">${T("Condividi")}</button><button class="btn ghost" data-act="copy">${T("Copia")}</button></div></div>
    <div class="card"><h2>${T("Hai il codice di un amico?")}</h2>
    ${r.used_code ? `<p>${T("Hai già usato un codice invito. Grazie!")}</p>` : `<div class="row"><input id="rc" class="grow" maxlength="6" placeholder="${T("Codice di 6 caratteri")}" style="text-transform:uppercase"><button class="btn" data-act="redeem">${T("Usa il codice")}</button></div>
      <p class="small muted">${T("Si può usare un solo codice, nei primi 30 giorni dall'iscrizione.")}</p>`}</div>`;
  wire(v, {
    share: () => { rpcOr("ab_convert", { p_key: "invite_title" }, null); share("PrintPrompt", `${location.origin}${location.pathname}#/accedi?mode=register&invito=${encodeURIComponent(r.code)}`); },
    copy: async () => { await navigator.clipboard?.writeText(r.code); toast(t("Codice copiato")); },
    redeem: async (_, b) => { await act(b, () => rpc("redeem_referral", { p_code: $("rc").value.trim().toUpperCase() }), t("Codice usato!")); invite(); },
  });
}

// ---------------------------------------------------------------- Lista dei desideri
export async function wishlist() {
  if (requireAccount()) return;
  setTitle(t("Lista dei desideri"));
  const v = view();
  const list = await q(sb.from("wishes").select("*").eq("user_id", myId()).order("done").order("created_at", { ascending: false })).catch(() => []);
  v.innerHTML = `${backBar(t("Lista dei desideri"))}<p class="muted">${T("Le cose che vuoi stampare prima o poi. Se metti un promemoria, ti avvisiamo noi.")}</p>
    <form id="f" class="card"><input id="wt" maxlength="120" required placeholder="${T("Cosa vorresti stampare?")}">
    <div class="row">${[[0, "Nessun promemoria"], [7, "Tra 1 settimana"], [30, "Tra 1 mese"], [90, "Tra 3 mesi"]].map(([d, l]) => `<label class="chip"><input type="radio" name="wr" value="${d}" ${d === 0 ? "checked" : ""}> ${T(l)}</label>`).join("")}</div>
    <button class="btn">${T("Aggiungi alla lista")}</button></form>
    <div class="list">${list.map((w) => `<div class="maker"><input type="checkbox" data-done="${esc(w.id)}" ${w.done ? "checked" : ""} aria-label="✓">
      <div class="grow"><strong class="${w.done ? "muted" : ""}">${u(w.title)}</strong>${w.remind_at ? `<br><span class="small muted">${T("promemoria il {0}", fmtDay(w.remind_at))}</span>` : ""}</div>
      <a class="btn ghost small" href="#/cerca?q=${encodeURIComponent(w.title)}">${T("Cerca")}</a>
      <button class="btn ghost small" data-act="del" data-id="${esc(w.id)}">✕</button></div>`).join("")}</div>`;
  $("f").onsubmit = async (ev) => {
    ev.preventDefault();
    const d = +(v.querySelector("input[name=wr]:checked")?.value || 0);
    await act($("f").querySelector("button"), () => q(sb.from("wishes").insert({ user_id: myId(), title: $("wt").value.trim(), remind_at: d ? new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) : null })));
    wishlist();
  };
  v.querySelectorAll("[data-done]").forEach((c) => (c.onchange = async () => { try { await q(sb.from("wishes").update({ done: c.checked }).eq("id", c.dataset.done)); } catch (e) { toast(errText(e)); } }));
  wire(v, { del: async (id, b) => { await act(b, () => q(sb.from("wishes").delete().eq("id", id))); wishlist(); } });
}

// ---------------------------------------------------------------- Collezioni
export async function collections() {
  if (requireAccount()) return;
  setTitle(t("Collezioni"));
  const v = view();
  const list = await q(sb.from("collections").select("*").eq("user_id", myId()).order("created_at")).catch(() => []);
  const contents = await Promise.all(list.map((c) => rpcOr("collection_content", { p_collection: c.id }, [])));
  v.innerHTML = `${backBar(t("Collezioni"))}<p class="muted">${T("Raggruppa maker e oggetti per tema (Casa, Regali, Ricambi…): tocca \"📁 Collezione\" nel profilo di un maker o su un oggetto della vetrina.")}</p>
    ${list.map((c, i) => `<div class="card"><div class="row"><h2 class="grow">${u(c.name)}</h2><button class="btn ghost small" data-act="delCol" data-id="${esc(c.id)}">🗑️</button></div>
      ${contents[i].length ? `<div class="list">${contents[i].map((x) => `<div class="maker">
        ${x.photo_path ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(x.photo_path))}" alt="">` : `<div class="avatar">${x.kind === "maker" ? "🧑‍🔧" : "📦"}</div>`}
        <a class="grow" href="${x.kind === "maker" ? "#/m/" : "#/o/"}${esc(x.ref_id)}"><strong>${u(x.title)}</strong><br><span class="small muted">${x.kind === "maker" ? T("Maker") : T("Oggetto")}${x.subtitle ? " · " + u(x.subtitle) : ""}${x.price != null ? " · " + euro(x.price) : ""}</span></a>
        <button class="btn ghost small" data-act="rm" data-id="${esc(c.id)}|${esc(x.kind)}|${esc(x.ref_id)}">✕</button></div>`).join("")}</div>` : `<p class="muted">${T("Collezione vuota.")}</p>`}</div>`).join("")}`;
  wire(v, {
    delCol: async (id) => { if (!await confirmBox({ title: t("Eliminare la collezione?"), ok: t("Elimina"), danger: true })) return; try { await q(sb.from("collections").delete().eq("id", id)); collections(); } catch (e) { toast(errText(e)); } },
    rm: async (key, b) => { const [cid, kind, ref] = key.split("|"); await act(b, () => q(sb.from("collection_items").delete().eq("collection_id", cid).eq("kind", kind).eq("ref_id", ref))); collections(); },
  });
}
/** "📁 Collezione": aggiunge un maker o un oggetto a una collezione (nuova o esistente). */
export async function addToCollection(kind, refId) {
  if (isGuest()) { toast(t("Serve un account gratuito.")); return; }
  const list = await q(sb.from("collections").select("*").eq("user_id", myId())).catch(() => []);
  const r = await formBox({ title: t("Aggiungi a una collezione"), fields: [
    { id: "c", label: t("Collezione"), type: "select", value: list[0]?.id || "", options: [...list.map((c) => [c.id, c.name]), ["", t("Nuova collezione…")]] },
    { id: "n", label: t("Nome della nuova collezione"), max: 40, placeholder: t("Es. Regali") }], ok: t("Aggiungi") });
  if (!r) return;
  try {
    let cid = r.c;
    if (!cid) {
      if (!r.n) return toast(t("Scrivi il nome della collezione."));
      cid = (await q(sb.from("collections").insert({ user_id: myId(), name: r.n }).select("id").single())).id;
    }
    await q(sb.from("collection_items").upsert({ collection_id: cid, kind, ref_id: refId }, { onConflict: "collection_id,kind,ref_id" }));
    toast(t("Aggiunto alla collezione"));
  } catch (e) { toast(errText(e)); }
}

// ---------------------------------------------------------------- Ricerche salvate
export async function savedSearches() {
  if (requireAccount()) return;
  setTitle(t("Ricerche salvate"));
  const v = view();
  const list = await q(sb.from("saved_searches").select("*").eq("user_id", myId()).order("created_at", { ascending: false })).catch(() => []);
  v.innerHTML = backBar(t("Ricerche salvate")) + (list.length ? `<div class="list">${list.map((s) => `<div class="maker"><div class="grow"><strong>${u(s.label || t("Ricerca"))}</strong>
    <br><span class="small muted">${[T("entro {0} km", num(s.radius_km, 0)), s.technology, s.material, s.pickup ? T("ritiro") : null, s.shipping ? T("spedizione") : null].filter(Boolean).join(" · ")}</span></div>
    <a class="btn ghost small" href="#/?lat=${s.lat}&lng=${s.lng}&r=${s.radius_km}${s.material ? "&mat=" + encodeURIComponent(s.material) : ""}">${T("Cerca")}</a>
    <button class="btn ghost small" data-act="del" data-id="${esc(s.id)}">✕</button></div>`).join("")}</div>`
    : empty("🔎", t("Nessuna ricerca salvata"), t("In Esplora tocca \"Altri filtri\" → \"Salva questa ricerca\": ti avvisiamo quando arriva un nuovo maker che fa al caso tuo.")));
  wire(v, { del: async (id, b) => { await act(b, () => q(sb.from("saved_searches").delete().eq("id", id))); savedSearches(); } });
}

// ---------------------------------------------------------------- Le mie stampe
export async function printHistory() {
  if (requireAccount()) return;
  setTitle(t("Le mie stampe"));
  const v = view();
  v.innerHTML = backBar(t("Le mie stampe")) + loading();
  const list = await rpcOr("my_print_history", {}, []);
  v.innerHTML = backBar(t("Le mie stampe")) + (list.length ? `<div class="list">${list.map((h) => `<div class="maker">
    ${h.final_photo_path ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(h.final_photo_path))}" alt="">` : `<div class="avatar">🧊</div>`}
    <a class="grow" href="#/chat/${esc(h.id)}"><strong>${u(h.file_name)}</strong><br><span class="small muted">${u(h.maker_name)} · ${esc(h.material)} · ×${h.quantity}${h.price != null ? " · " + euro(h.price) : ""} · ${fmtDay(h.completed_at)}</span></a>
    ${h.files_purged ? "" : `<button class="btn ghost small" data-act="reorder" data-id="${esc(h.id)}">${T("Ristampa")}</button>`}</div>`).join("")}</div>`
    : empty("🧊", t("Ancora nessuna stampa consegnata"), t("Qui trovi tutto quello che hai fatto stampare, con foto e file, per rifarlo con un tocco.")));
  wire(v, { reorder: async (id, b) => { const rid = await act(b, () => rpc("request_reorder", { p_id: id }), t("Ristampa inviata al maker")); if (rid) location.hash = "#/chat/" + rid; } });
}

// ---------------------------------------------------------------- Oggetti salvati
export async function shopSaved() {
  if (requireAccount()) return;
  setTitle(t("Oggetti salvati"));
  const v = view();
  v.innerHTML = backBar(t("Oggetti salvati")) + loading();
  const [fav, past] = await Promise.all([rpcOr("my_shop_favorites", {}, []), rpcOr("my_shop_orders", {}, [])]);
  const row = (it, extra = "") => `<a class="maker" href="#/o/${esc(it.id)}">${it.photo_path ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(it.photo_path))}" alt="">` : `<div class="avatar">📦</div>`}
    <span class="grow"><strong>${u(it.title)}</strong><br><span class="small muted">${u(it.maker_name || "")} · ${euro(it.price)}${extra}</span></span></a>`;
  v.innerHTML = backBar(t("Oggetti salvati")) + (!fav.length && !past.length ? empty("🛍️", t("Ancora niente qui"), t("Nelle vetrine dei maker tocca ♡ per salvare un oggetto: ti avvisiamo se il prezzo scende."))
    : `${past.length ? `<h2>${T("Ordina di nuovo")}</h2><div class="list">${past.map((it) => row(it, ` · ×${it.last_quantity}`)).join("")}</div>` : ""}
       ${fav.length ? `<h2>${T("Salvati")}</h2><div class="list">${fav.map((it) => row(it, it.saved_price != null && Number(it.price) < Number(it.saved_price) ? " · ↓ " + euro(it.saved_price) : "")).join("")}</div>` : ""}`);
}

// ---------------------------------------------------------------- Guide (testi dell'app, in guides.json)
let guides;
const loadGuides = async () => (guides ??= await fetch("./guides.json").then((r) => r.json()));
const renderItems = (items) => {
  let out = "", list = null;
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const it of items) {
    if (it.n) { if (list !== "ol") { close(); out += "<ol>"; list = "ol"; } out += `<li>${T(it.t)}</li>`; }
    else if (it.d) { if (list !== "ul") { close(); out += "<ul>"; list = "ul"; } out += `<li>${T(it.d)}</li>`; }
    else { close(); out += `<p>${it.args ? esc(t(it.p, num(PRICING.SETUP_FEE, 0), Math.round(PRICING.COMMISSION * 100), num(PRICING.SHIPPING_ITALY, 0))) : T(it.p)}</p>`; }
  }
  close();
  return out;
};
export async function help() {
  setTitle(t("Guida rapida"));
  const g = await loadGuides();
  const open = new URLSearchParams(location.hash.split("?")[1] || "").get("t");
  view().innerHTML = `${backBar(t("Guida rapida"))}${isGuest() ? "" : `<div class="card"><h3>💬 ${T("Chiedi all'assistenza")}</h3>
      <p class="small muted">${T("Risponde subito l'AI. Se serve una persona, passiamo la domanda all'amministratore.")}</p>
      <textarea id="sup-q" maxlength="600" placeholder="${T("Es. Quando arrivano i soldi al maker?")}"></textarea>
      <button class="btn small" id="sup-go">${T("Chiedi")}</button><div id="sup-a"></div></div>`}
    <a class="mrow" href="#/ricambi"><span class="mrow-ico">🔩</span><span class="grow"><strong>${T("Cerca un ricambio")}</strong><br><span class="small muted">${T("Il pezzo rotto di un elettrodomestico: cercalo per marca e codice.")}</span></span><span class="muted">›</span></a>
    <p class="muted">${T("Le risposte alle domande più comuni, in parole semplici.")}</p>
    ${g.help.map((s, i) => `<details class="card"${open == i ? " open" : ""}><summary><strong>${T(s.title)}</strong></summary>${renderItems(s.items)}
      ${s.icon === "ic_description" ? `${hasRoute("#/crea") ? `<a class="btn small" href="#/crea">${T("Crea con l'AI")}</a>` : ""}` : ""}
      ${s.icon === "ic_inventory_2" ? `<a class="btn ghost small" href="#/materiali">${T("Guida ai materiali")}</a>` : ""}
      ${s.icon === "ic_storefront" ? `${hasRoute("#/maker/profilo") ? `<a class="btn small" href="#/maker/profilo">${T("Diventa maker")}</a>` : ""}` : ""}</details>`).join("")}`;
  $("sup-go")?.addEventListener("click", async (e) => {
    const qx = $("sup-q").value.trim(), box = $("sup-a");
    if (qx.length < 3) return;
    e.currentTarget.disabled = true;
    box.innerHTML = loading();
    try {
      const r = await edge("ai-assist", { task: "support", question: qx, page: "aiuto", language: lang });
      box.innerHTML = `<p>${esc(r.answer)}</p><p class="small muted">🤖 ${T("Risposta generata dall'AI: può sbagliare. Per decisioni su soldi e rimborsi decide una persona.")}</p>${r.needs_human ? `<button class="btn ghost small" id="sup-h">${T("Passa la domanda all'amministratore")}</button>` : `<button class="btn ghost small" id="sup-h">${T("Non mi basta: scrivi all'amministratore")}</button>`}`;
      $("sup-h").onclick = async (ev) => { if ((await act(ev.currentTarget, () => rpc("support_ticket_send", { p_question: qx, p_ai_answer: r.answer, p_page: "aiuto" }))) !== undefined) box.innerHTML = `<p class="good">✓ ${T("Domanda inviata: ti rispondiamo negli avvisi o in chat.")}</p>`; };
    } catch (err) { box.innerHTML = `<p class="bad small">${esc(errText(err))}</p>`; }
    finally { e.currentTarget.disabled = false; }
  });
}

// 16 · Ricambi: cerca il pezzo rotto per marca e codice su Printables, Thingiverse e MakerWorld
export function spareParts() {
  setTitle(t("Cerca un ricambio"));
  view().innerHTML = `${backBar(t("Cerca un ricambio"), "#/aiuto")}<div class="narrow"><p class="muted">${T("Scrivi marca, modello e il nome o il codice del pezzo: spesso qualcuno l'ha già disegnato. Se non c'è, un maker può ridisegnarlo da una foto con le misure.")}</p>
    <label for="rp-b">${T("Marca e modello")}</label><input id="rp-b" maxlength="80" placeholder="${T("Es. Bosch serie 4 lavastoviglie")}">
    <label for="rp-p">${T("Pezzo o codice")}</label><input id="rp-p" maxlength="80" placeholder="${T("Es. ruota cestello, 00165314")}">
    <div class="list" id="rp-l" style="margin-top:12px"></div>
    <a class="btn ghost small" href="#/aperte">${T("Non lo trovi? Pubblica una richiesta aperta con una foto")}</a></div>`;
  const draw = () => {
    const qx = [$("rp-b").value, $("rp-p").value].map((x) => x.trim()).filter(Boolean).join(" ");
    const e = encodeURIComponent(qx);
    $("rp-l").innerHTML = qx.length < 3 ? "" : [["Printables", `https://www.printables.com/search/models?q=${e}`], ["Thingiverse", `https://www.thingiverse.com/search?q=${e}`], ["MakerWorld", `https://makerworld.com/en/search/models?keyword=${e}`], ["Google", `https://www.google.com/search?q=${encodeURIComponent(qx + " stl")}`]]
      .map(([n, h]) => `<a class="mrow" target="_blank" rel="noopener" href="${h}"><span class="mrow-ico">🔎</span><span class="grow"><strong>${T("Cerca su {0}", n)}</strong></span><span class="muted">↗</span></a>`).join("");
  };
  $("rp-b").oninput = draw; $("rp-p").oninput = draw;
}
export async function info() {
  setTitle(t("Info, privacy e condizioni"));
  const g = await loadGuides();
  view().innerHTML = `${backBar(t("Info, privacy e condizioni"))}
    ${g.info.map((s) => `<div class="card"><h2>${T(s.title)}</h2>${renderItems(s.items)}</div>`).join("")}
    <div class="row"><a class="btn ghost" href="../${lang}/privacy.html">${T("privacy")}</a><a class="btn ghost" href="../${lang}/termini.html">${T("condizioni")}</a>
    <a class="btn ghost" href="../${lang}/elimina-account.html">${T("Elimina account")}</a></div>`;
}
export async function materials() {
  setTitle(t("Guida ai materiali"));
  const g = await loadGuides();
  const labels = ["Resistenza", "Calore e sole", "Flessibilità", "Facilità/costo"];
  view().innerHTML = `${backBar(t("Guida ai materiali"))}<p class="muted">${T("Non sai cosa scegliere? Scrivi al maker: ti consiglia lui in base a dove userai il pezzo.")}</p>
    ${g.materials.map((m) => `<div class="card"><h2>${m.tr ? T(m.name) : esc(m.name)}</h2>
      <div class="scores">${m.scores.map((s, i) => `<span class="small">${T(labels[i])}</span><span class="meter">${"●".repeat(s)}${"○".repeat(5 - s)}</span>`).join("")}</div>
      <p>✓ ${T(m.good)}</p><p class="muted">✕ ${T(m.avoid)}</p></div>`).join("")}`;
}
export async function tutorial() {
  setTitle(t("Tutorial"));
  const g = await loadGuides();
  let i = 0;
  const render = () => {
    const p = g.tutorial[i], last = i === g.tutorial.length - 1;
    view().innerHTML = `<div class="card narrow center"><div class="row"><span class="muted grow">${i + 1}/${g.tutorial.length}</span><a class="btn ghost small" href="#/profilo">${T("Salta")}</a></div>
      <div style="font-size:56px">${p.emoji}</div><h1>${T(p.title)}</h1><p>${T(p.body)}</p>
      <ul style="text-align:left">${p.bullets.map((b) => `<li>${T(b)}</li>`).join("")}</ul>
      <div class="row end">${i ? `<button class="btn ghost" id="prev">←</button>` : ""}<button class="btn" id="next">${last ? T("Inizia") : T("Avanti")}</button></div></div>`;
    $("next").onclick = () => { if (last) { try { localStorage.setItem("pp_tutorial", "1"); } catch (_) {} location.hash = "#/"; } else { i++; render(); } };
    $("prev")?.addEventListener("click", () => { i--; render(); });
  };
  render();
}

// ---------------------------------------------------------------- Calcola prezzo (CalculatorScreen)
export async function calculator() {
  setTitle(t("Calcola prezzo"));
  const v = view();
  v.innerHTML = backBar(t("Calcola prezzo")) + loading();
  const models = await q(sb.from("printer_models").select("*").eq("status", "approved").order("brand")).catch(() => []);
  const usable = models.filter((m) => m.est_flow_mm3s || m.est_z_speed_mm_h);
  if (!usable.length) { v.innerHTML = backBar(t("Calcola prezzo")) + empty("🧮", t("Nessuna stampante con i dati per la stima.")); return; }
  v.innerHTML = `${backBar(t("Calcola prezzo"))}
    <div class="card"><h2>${T("Stampante")}</h2>
      <div class="row"><label class="chip"><input type="radio" name="tech" value="FDM" checked> ${T("Filamento")}</label><label class="chip"><input type="radio" name="tech" value="Resina"> ${T("Resina")}</label></div>
      <label for="pm">${T("Scegli la stampante")}</label><select id="pm"></select>
      <label for="mat">${T("Materiale")}</label><select id="mat"></select></div>
    <div class="card"><h2>${T("Il pezzo")}</h2>
      <label for="vol">${T("Volume del modello (cm³)")}</label><input id="vol" inputmode="decimal" value="20"><p class="small muted">${T("Lo trovi nello slicer o nella pagina dell'STL.")}</p>
      <label for="h">${T("Altezza (mm)")}</label><input id="h" inputmode="decimal" value="40"><p class="small muted">${T("Con la resina il tempo dipende dall'altezza.")}</p>
      <label for="qty">${T("Quantità")}</label><input id="qty" type="number" min="1" max="100" value="1"></div>
    <div class="card"><h2>${T("Tariffe del maker")}</h2><div class="row"><label>${T("€ all'ora")}<input id="hr" inputmode="decimal" value="1,50" style="width:110px"></label>
      <label>${T("€ al grammo")}<input id="gr" inputmode="decimal" value="0,05" style="width:110px"></label></div>
      <p class="small muted">${T("Valori tipici: cambiali con quelli del maker che ti interessa.")}</p>
      <label class="row"><input type="checkbox" id="ship"> ${T("Spedizione in Italia")}</label><p class="small muted">${T("Altrimenti ritiro di persona")}</p></div>
    <div class="card result" id="res"></div>`;
  const tech = () => v.querySelector("input[name=tech]:checked").value;
  const fill = () => {
    const list = usable.filter((m) => (tech() === "Resina") === (m.technology === "Resina"));
    $("pm").innerHTML = list.map((m) => `<option value="${esc(m.id)}">${esc(m.brand + " " + m.model)}</option>`).join("");
    $("mat").innerHTML = (tech() === "Resina" ? MATERIALS.RESIN : MATERIALS.FDM).map((x) => `<option>${esc(x)}</option>`).join("");
    calc();
  };
  const calc = () => {
    const model = usable.find((m) => m.id === $("pm").value);
    const r = model && quote({ model, hourlyRate: parseDecimal($("hr").value) ?? 0, gramRate: parseDecimal($("gr").value) ?? 0, material: $("mat").value,
      volumeCm3: parseDecimal($("vol").value) ?? 0, heightMm: parseDecimal($("h").value) ?? 0, quantity: +$("qty").value || 1, shipping: $("ship").checked });
    $("res").innerHTML = !r || !(parseDecimal($("vol").value) > 0) ? `<p>${T("Controlla i numeri qui sotto.")}</p>` : `
      <p class="small muted">${T("Prezzo stimato")}</p><p class="big">${euro(r.total)}</p>
      <p>${T("{0} di stampa · {1} g · pronta in {2} giorni", fmtMinutes(r.minutes), num(r.grams, 0), r.readyInDays)}</p>
      ${$("ship").checked ? `<p class="small">${T("A casa in circa {0} giorni", r.deliveryInDays)}</p>` : ""}
      <details><summary>${T("Come si arriva al prezzo")}</summary><table class="calc">
        <tr><td>${T("Materiale")}</td><td>${euro(r.materialCost)}</td></tr><tr><td>${T("Stampa")}</td><td>${euro(r.machineCost)}</td></tr>
        <tr><td>${T("Preparazione")}</td><td>${euro(r.setupFee)}</td></tr><tr><td>${T("Servizio PrintPrompt")} (${Math.round(PRICING.COMMISSION * 100)}%)</td><td>${euro(r.commission)}</td></tr>
        ${r.shipping ? `<tr><td>${T("Spedizione")}</td><td>${euro(r.shipping)}</td></tr>` : ""}<tr><th>${T("Totale")}</th><th>${euro(r.total)}</th></tr></table></details>`;
  };
  v.querySelectorAll("input[name=tech]").forEach((r) => (r.onchange = fill));
  ["pm", "mat", "vol", "h", "qty", "hr", "gr", "ship"].forEach((id) => $(id).addEventListener("input", calc));
  fill();
}
