// PrintPrompt web — 116 · Community (CommunityUi, Lotto2Ui e GrowthUi dell'app): maker che segui, lavori della settimana
// con i commenti, forum, libreria di modelli con remix, eventi sulla mappa, gruppi per città, classifiche, sfide, profili pubblici.
import {
  sb, state, t, T, esc, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, act, avatar, photo, fmtDay, fmtWhen, num, stars, needAccount, onLeave, pickFile, uploadPhoto, refreshMe, locale,
} from "../core.js";

const when = (iso) => (iso ? new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const authorLine = (author, isMaker, iso) => `<span class="small muted">${esc([isMaker ? "🖨 " + author : author, when(iso)].filter(Boolean).join(" · "))}</span>`;

/** Segnala un contenuto della community (con tre segnalazioni si nasconde). */
async function flag(kind, id) {
  if (needAccount()) return;
  const r = await formBox({ title: t("Segnala"), text: t("Con tre segnalazioni il contenuto si nasconde finché l'amministratore non lo controlla."), fields: [{ id: "r", type: "select", value: "spam",
    options: [["spam", t("Pubblicità o spam")], ["offensive", t("Offensivo")], ["dangerous", t("Pericoloso o vietato")], ["fake", t("Falso o ingannevole")], ["other", t("Altro")]] }], ok: t("Invia") });
  if (!r) return;
  try { await rpc("community_flag", { p_kind: kind, p_id: id, p_reason: r.r }); toast(t("Segnalazione inviata")); } catch (e) { toast(errText(e)); }
}
/** "Segnala" ed "Elimina" sotto un contenuto. */
const contentActions = (kind, id, canDelete) => `<span class="row content-act">${isGuest() ? "" : `<button class="linkish small muted" data-flag="${kind}|${esc(id)}">${T("Segnala")}</button>`}${canDelete ? `<button class="linkish small bad" data-del="${kind}|${esc(id)}">${T("Elimina")}</button>` : ""}</span>`;
function wireActions(root, onDelete) {
  root.querySelectorAll("[data-flag]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const [k, id] = b.dataset.flag.split("|"); flag(k, id); }));
  root.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async (e) => {
    e.stopPropagation();
    const [k, id] = b.dataset.del.split("|");
    if (!await confirmBox({ title: t("Eliminare?"), text: t("Non si può annullare."), ok: t("Elimina"), danger: true })) return;
    try { await onDelete(k, id); } catch (er) { toast(errText(er)); }
  }));
}

// ================================================================ la pagina che raccoglie tutto
export function community() {
  setTitle(t("Community"));
  const items = [["📰", "Maker che segui", "Le novità dei maker che segui: oggetti in vetrina e lavori.", "#/seguiti"], ["💬", "Forum", "Domande e risposte su materiali, stampanti e modelli.", "#/forum"],
    ["📍", "Eventi vicino a te", "Mercatini, FabLab, workshop e fiere sulla mappa.", "#/eventi"], ["🏙", "Gruppi per città", "Una bacheca per chi stampa nella tua città.", "#/gruppi"],
    ["🧩", "Libreria di modelli", "Modelli creati con l'AI dagli altri: aprili e fai il tuo remix.", "#/libreria"], ["✨", "Lavori della settimana", "Le foto più belle degli ultimi giorni, con i commenti.", "#/settimana"],
    ["🏆", "Sfide", "Ogni mese un tema: stampa, carica la foto e vota.", "#/sfide"], ["⚙️", "Profili slicer", "Impostazioni testate dalla community per stampante e materiale.", "#/profili-slicer"],
    ["🔩", "Cerca un ricambio", "Il pezzo rotto di un elettrodomestico: cercalo per marca e codice.", "#/ricambi"]];
  view().innerHTML = `${backBar(t("Community"), "#/profilo")}<div class="narrow list">${items.map(([e, ti, d, h]) => `<a class="mrow" href="${h}"><span class="mrow-ico">${e}</span><span class="grow"><strong>${T(ti)}</strong><br><span class="small muted">${T(d)}</span></span><span class="muted">›</span></a>`).join("")}
    <a class="mrow" href="#/classifica"><span class="mrow-ico">🥇</span><span class="grow"><strong>${T("Classifica dei maker della settimana")}</strong></span><span class="muted">›</span></a>
    <a class="mrow" href="#/classifica/citta"><span class="mrow-ico">🏙</span><span class="grow"><strong>${T("Classifica per città")}</strong></span><span class="muted">›</span></a></div>`;
}

// ================================================================ Maker che segui
export async function feed() {
  setTitle(t("Maker che segui"));
  const v = view();
  v.innerHTML = backBar(t("Maker che segui"), "#/community") + loading(t("Carico…"));
  const [makers, items] = isGuest() ? [[], []] : await Promise.all([rpcOr("my_following", {}, []), rpcOr("follow_feed", {}, [])]);
  v.innerHTML = `${backBar(t("Maker che segui"), "#/community")}<div class="narrow">
    ${makers.length ? `<div class="row quick">${makers.map((m) => `<a class="chip" href="#/m/${esc(m.maker_id)}" translate="no">${m.notify ? "🔔 " : ""}${esc(m.display_name)}</a>`).join("")}</div>` : ""}
    ${!makers.length ? empty("👤", t("Non segui ancora nessun maker"), t("Apri il profilo di un maker e tocca «Segui»: qui vedrai i suoi oggetti nuovi e i suoi lavori."), `<a class="btn" href="#/">${T("Trova un maker")}</a>`)
      : !items.length ? empty("🖼️", t("Niente di nuovo"), t("Negli ultimi 90 giorni i maker che segui non hanno pubblicato novità."))
      : `<div class="list">${items.map((f) => `<a class="card feed-item" href="${f.kind === "shop" ? "#/o/" + esc(f.item_id) : "#/m/" + esc(f.maker_id)}">
        ${f.photo_path ? `<img src="${esc(photo(f.photo_path))}" alt="" loading="lazy">` : ""}<div><span class="small muted">${esc(f.kind === "shop" ? t("{0} ha messo in vetrina", f.maker_name) : f.kind === "gallery" ? t("{0} ha aggiunto un lavoro", f.maker_name) : t("Foto di un cliente di {0}", f.maker_name))} · ${esc(fmtWhen(f.created_at))}</span>
        ${f.title ? `<br><strong translate="no">${esc(f.title)}</strong>` : ""}${f.price != null ? ` · ${esc(num(f.price))} €` : ""}</div></a>`).join("")}</div>`}</div>`;
}

// ================================================================ Lavori della settimana (+ commenti)
export async function showcase() {
  setTitle(t("Lavori della settimana"));
  const v = view();
  v.innerHTML = backBar(t("Lavori della settimana"), "#/community") + loading(t("Carico…"));
  const list = await rpcOr("weekly_showcase", {}, []);
  const counts = list.length ? Object.fromEntries((await rpcOr("showcase_comment_counts", { p_paths: list.map((p) => p.photo_path) }, [])).map((x) => [x.photo_path, x.n])) : {};
  v.innerHTML = `${backBar(t("Lavori della settimana"), "#/community")}${list.length ? `<div class="grid-photos">${list.map((p, i) => `<button class="ph-card" data-i="${i}">
      <img src="${esc(photo(p.photo_path))}" alt="${esc(p.caption || "")}" loading="lazy"><span class="small" translate="no">${esc(p.display_name)}</span>
      ${p.caption ? `<span class="small muted" translate="no">${esc(p.caption.slice(0, 80))}</span>` : ""}${counts[p.photo_path] ? `<span class="small">💬 ${counts[p.photo_path]}</span>` : ""}</button>`).join("")}</div>`
    : empty("🖼️", t("Ancora niente questa settimana"), t("Qui compaiono le foto dei lavori consegnati e delle gallerie dei maker degli ultimi 14 giorni."))}`;
  v.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => comments(list[+b.dataset.i])));
}
async function comments(p) {
  const dl = dialog(`<img src="${esc(photo(p.photo_path))}" alt="" style="width:100%;max-height:50vh;object-fit:contain;border-radius:12px">
    ${p.caption ? `<p translate="no">${esc(p.caption)}</p>` : ""}<a class="btn ghost small" href="#/m/${esc(p.maker_id)}">${T("Apri il profilo del maker")}</a>
    <div id="cm">${loading()}</div>${isGuest() ? "" : `<div class="row"><input id="ct" class="grow" maxlength="300" placeholder="${T("Scrivi un commento")}"><button class="btn small" id="cp">${T("Pubblica")}</button></div>`}
    <div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button></div>`, { wide: true });
  dl.querySelector("[data-close]").onclick = () => dl.close();
  dl.querySelector("a.btn").onclick = () => dl.close();
  const load = async () => {
    const list = await rpcOr("showcase_comments_list", { p_path: p.photo_path }, []);
    dl.querySelector("#cm").innerHTML = list.length ? list.map((c) => `<div class="review">${authorLine(c.author, c.author_maker, c.created_at)}<p translate="no">${esc(c.body)}</p>${contentActions("comment", c.id, c.can_delete)}</div>`).join("")
      : `<p class="muted">${T("Nessun commento: scrivi il primo.")}</p>`;
    wireActions(dl, async (k, id) => { await rpc("showcase_comment_delete", { p_id: id }); load(); });
  };
  load();
  dl.querySelector("#cp")?.addEventListener("click", async (e) => {
    const body = dl.querySelector("#ct").value.trim();
    if (!body) return;
    if ((await act(e.currentTarget, () => rpc("showcase_comment_add", { p_path: p.photo_path, p_body: body }))) !== undefined) { dl.querySelector("#ct").value = ""; load(); }
  });
}

// ================================================================ Forum
const TOPICS = ["materiali", "stampanti", "modelli", "problemi", "altro"];
const topicLabel = (x) => ({ materiali: t("Materiali"), stampanti: t("Stampanti"), modelli: t("Modelli"), problemi: t("Problemi di stampa") })[x] || t("Altro");
export async function forum() {
  setTitle(t("Forum"));
  const v = view();
  const f = { topic: null, mine: false, q: "" };
  v.innerHTML = `${backBar(t("Forum"), "#/community", `<button class="btn small" id="ask">${T("Fai una domanda")}</button>`)}<div class="narrow">
    <form class="searchbar" id="fs"><input type="search" id="fq" placeholder="${T("Cerca nel forum")}"><button class="btn ghost">${T("Cerca")}</button></form>
    <div class="row quick" id="ft"></div><div id="fl"></div></div>`;
  const draw = async () => {
    $("ft").innerHTML = [["", t("Tutti")], ...TOPICS.map((x) => [x, topicLabel(x)]), ["__mine", t("Le mie")]].map(([k, l]) => `<button class="chip${(k === "__mine" ? f.mine : !f.mine && (f.topic || "") === k) ? " dark" : ""}" data-t="${k}">${esc(l)}</button>`).join("");
    $("ft").querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { const k = b.dataset.t; if (k === "__mine") { if (needAccount()) return; f.mine = true; f.topic = null; } else { f.mine = false; f.topic = k || null; } draw(); }));
    $("fl").innerHTML = loading(t("Carico…"));
    const list = await rpcOr("forum_list", { p_topic: f.topic, p_query: f.q || null, p_mine: f.mine }, []);
    $("fl").innerHTML = list.length ? `<div class="list">${list.map((x) => `<a class="mrow" href="#/forum/${esc(x.id)}"><span class="grow"><span class="small muted">${esc(topicLabel(x.topic))}</span><br><strong translate="no">${esc(x.title)}</strong>${x.solved ? " " + chip("✓ " + T("Risolta"), "green") : ""}
      ${x.excerpt ? `<br><span class="small" translate="no">${esc(x.excerpt)}</span>` : ""}<br><span class="small muted">${esc(x.author)} · ${esc(fmtWhen(x.last_activity))} · ${x.answers === 1 ? T("1 risposta") : T("{0} risposte", x.answers)}</span></span></a>`).join("")}</div>`
      : empty("💬", t("Nessuna domanda qui"), t("Fai tu la prima domanda: maker e clienti ti rispondono."));
  };
  $("fs").onsubmit = (e) => { e.preventDefault(); f.q = $("fq").value.trim(); draw(); };
  $("ask").onclick = async () => {
    if (needAccount(t("Per fare una domanda serve un account gratuito."))) return;
    const r = await formBox({ title: t("Fai una domanda"), fields: [{ id: "tp", type: "select", value: f.topic || "materiali", options: TOPICS.map((x) => [x, topicLabel(x)]) },
      { id: "ti", label: t("La domanda"), required: true, max: 140, placeholder: t("Es. che materiale per un vaso da tenere al sole?") }, { id: "b", label: t("Dettagli (facoltativi)"), type: "textarea", max: 2000 }],
      ok: t("Pubblica"), validate: (x) => (x.ti.trim().length < 5 ? t("La domanda") : null) });
    if (!r) return;
    try { const id = await rpc("forum_ask", { p_topic: r.tp, p_title: r.ti.trim(), p_body: (r.b || "").trim() }); location.hash = "#/forum/" + id; } catch (e) { toast(errText(e)); }
  };
  draw();
}
export async function forumThread(id) {
  setTitle(t("Forum"));
  const v = view();
  v.innerHTML = backBar(t("Forum"), "#/forum") + loading(t("Carico…"));
  let x;
  try { x = await rpc("forum_get", { p_id: id }); } catch (e) { x = null; }
  if (!x) { v.innerHTML = backBar(t("Forum"), "#/forum") + empty("💬", t("Domanda non trovata")); return; }
  v.innerHTML = `${backBar(t("Forum"), "#/forum")}<div class="narrow"><div class="card"><span class="small muted">${esc(topicLabel(x.topic))}</span><h1 translate="no">${esc(x.title)}</h1>
      ${x.hidden ? `<div class="notice">${T("Nascosta: l'amministratore la sta controllando.")}</div>` : ""}${x.body ? `<p translate="no" style="white-space:pre-wrap">${esc(x.body)}</p>` : ""}
      ${authorLine(x.author, x.author_maker, x.created_at)} ${contentActions("forum_q", x.id, x.mine)}</div>
    <h2>${(x.answers || []).length === 1 ? T("1 risposta") : T("{0} risposte", (x.answers || []).length)}</h2>
    ${(x.answers || []).map((a) => `<div class="card${a.accepted ? " accepted" : ""}">${a.accepted ? `<strong>✓ ${T("Risposta migliore")}</strong>` : ""}<p translate="no" style="white-space:pre-wrap">${esc(a.body)}</p>
      ${authorLine(a.author, a.author_maker, a.created_at)} ${x.mine && !a.mine ? `<button class="linkish small" data-solve="${esc(a.id)}">${a.accepted ? T("Togli «migliore»") : T("È la risposta migliore")}</button>` : ""} ${contentActions("forum_a", a.id, a.mine)}</div>`).join("")}
    ${isGuest() ? "" : `<label for="fa">${T("Scrivi la tua risposta")}</label><textarea id="fa" rows="3" maxlength="2000"></textarea><button class="btn" id="fab">${T("Rispondi")}</button>`}</div>`;
  wireActions(v, async (k, oid) => { await rpc("forum_delete", { p_kind: k === "forum_q" ? "question" : "answer", p_id: oid }); if (k === "forum_q") location.hash = "#/forum"; else forumThread(id); });
  v.querySelectorAll("[data-solve]").forEach((b) => (b.onclick = async () => { if ((await act(b, () => rpc("forum_solve", { p_question: id, p_answer: b.dataset.solve }))) !== undefined) forumThread(id); }));
  $("fab")?.addEventListener("click", async (e) => {
    const body = $("fa").value.trim();
    if (body.length < 2) return;
    if ((await act(e.currentTarget, () => rpc("forum_answer", { p_question: id, p_body: body }))) !== undefined) forumThread(id);
  });
}

// ================================================================ Libreria di modelli (remix)
export async function library() {
  setTitle(t("Libreria di modelli"));
  const v = view();
  const f = { q: "", sort: "new" };
  v.innerHTML = `${backBar(t("Libreria di modelli"), "#/community", isGuest() ? "" : `<button class="btn small ghost" id="share">${T("Condividi i tuoi")}</button>`)}<div class="narrow">
    <p class="muted">${T("Modelli creati con l'assistente AI e condivisi dai loro autori. Aprine uno, fai il tuo remix e cambialo come vuoi.")}</p>
    <form class="searchbar" id="ls"><input type="search" id="lq" placeholder="${T("Cerca un modello")}"><button class="btn ghost">${T("Cerca")}</button></form>
    <div class="row quick"><button class="chip dark" data-s="new">${T("Novità")}</button><button class="chip" data-s="remixes">${T("Più remixati")}</button></div><div id="ll"></div></div>`;
  const draw = async () => {
    v.querySelectorAll("[data-s]").forEach((b) => b.classList.toggle("dark", b.dataset.s === f.sort));
    $("ll").innerHTML = loading(t("Carico…"));
    const list = await rpcOr("ai_library", { p_query: f.q || null, p_sort: f.sort }, []);
    $("ll").innerHTML = list.length ? `<div class="list">${list.map((x) => `<button class="mrow" data-d="${esc(x.id)}"><span class="mrow-ico">🧊</span><span class="grow" style="text-align:left"><strong translate="no">${esc(x.title)}</strong>
      <br><span class="small muted">${esc([t("di {0}", x.author), fmtWhen(x.published_at), x.remixes ? t("{0} remix", x.remixes) : "", x.is_remix ? t("è un remix") : ""].filter(Boolean).join(" · "))}</span></span></button>`).join("")}</div>`
      : empty("🧩", t("La libreria è ancora vuota"), t("Crea un modello con l'AI e condividilo: sarai il primo."), `<a class="btn" href="#/crea">${T("Crea con l'AI")}</a>`);
    $("ll").querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => libraryDetail(list.find((x) => x.id === b.dataset.d))));
  };
  $("ls").onsubmit = (e) => { e.preventDefault(); f.q = $("lq").value.trim(); draw(); };
  v.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { f.sort = b.dataset.s; draw(); }));
  $("share")?.addEventListener("click", publishDialog);
  draw();
}
async function libraryDetail(row) {
  const dl = dialog(`<h2 translate="no">${esc(row.title)}</h2><p class="small muted">${esc(t("di {0}", row.author))}${row.remixes ? " · " + esc(t("{0} remix", row.remixes)) : ""}</p>
    <div id="lp"><div class="ai-empty"><span class="spinner"></span><p class="muted">${T("Costruisco l'anteprima…")}</p></div></div>
    <div class="row end">${row.mine ? "" : `<button class="btn ghost" data-flag>${T("Segnala")}</button>`}<span class="grow"></span><button class="btn ghost" data-close>${T("Chiudi")}</button><button class="btn" data-remix>${T("Fai il tuo remix")}</button></div>`, { wide: true });
  let vw = null;
  const close = () => { vw?.destroy(); dl.close(); };
  dl.querySelector("[data-close]").onclick = close;
  dl.querySelector("[data-flag]")?.addEventListener("click", () => flag("design", row.id));
  dl.querySelector("[data-remix]").onclick = async (e) => {
    if (needAccount(t("Per fare un remix serve un account gratuito."))) return;
    const b = e.currentTarget; b.disabled = true; b.textContent = t("Apro…");
    try { const copy = await rpc("ai_remix", { p_id: row.id }); close(); toast(t("Remix pronto: cambialo con l'AI o con le misure")); (await import("./create.js")).openDesign(copy); }
    catch (er) { toast(errText(er)); b.disabled = false; b.textContent = t("Fai il tuo remix"); }
  };
  try {
    const d = await rpc("ai_library_get", { p_id: row.id });
    if (!d?.scad) throw new Error("x");
    const [{ render }, { readStl }, { viewer, analyze, size }] = await Promise.all([import("../scad.js"), import("../slicer.js"), import("../stl.js")]);
    const r = await render(d.scad);
    if (!r.ok) throw new Error("x");
    const pos = readStl(r.stl.buffer.slice(r.stl.byteOffset, r.stl.byteOffset + r.stl.byteLength)), a = analyze(pos);
    if (!dl.isConnected) return;
    dl.querySelector("#lp").innerHTML = `<canvas class="stlview" id="lcv"></canvas><p class="small muted">${esc(size(a.x, a.y, a.z))}</p>`;
    vw = viewer(dl.querySelector("#lcv")); vw.set(pos);
  } catch (_) { if (dl.isConnected) dl.querySelector("#lp").innerHTML = `<p class="muted">${T("Anteprima non disponibile.")}</p>`; }
}
async function publishDialog() {
  const [designs, states] = await Promise.all([q(sb.from("ai_designs").select("id,title,updated_at").eq("user_id", myId()).order("updated_at", { ascending: false })).catch(() => []), rpcOr("my_designs_public", {}, [])]);
  const st = Object.fromEntries(states.map((x) => [x.id, x]));
  const dl = dialog(`<h2>${T("Condividi i tuoi modelli")}</h2><p class="small muted">${T("Gli altri vedono titolo e forma del modello, non la tua conversazione con l'AI. Puoi toglierlo quando vuoi.")}</p>
    ${designs.length ? designs.map((d) => { const s = st[d.id] || {}; return `<label class="check"><input type="checkbox" data-p="${esc(d.id)}" ${s.is_public ? "checked" : ""} ${s.public_blocked ? "disabled" : ""}>
      <span><strong translate="no">${esc(d.title)}</strong>${s.public_blocked ? `<br><span class="small bad">${T("Tolto dall'amministratore")}</span>` : s.remixes ? `<br><span class="small muted">${esc(t("{0} remix", s.remixes))}</span>` : ""}</span></label>`; }).join("")
      : `<p class="muted">${T("Non hai ancora modelli salvati.")}</p>`}
    <div class="row end"><button class="btn" data-close>${T("Fatto")}</button></div>`);
  dl.querySelector("[data-close]").onclick = () => { dl.close(); library(); };
  dl.querySelectorAll("[data-p]").forEach((c) => (c.onchange = async () => { try { await rpc("ai_publish", { p_id: c.dataset.p, p_on: c.checked }); } catch (e) { c.checked = !c.checked; toast(errText(e)); } }));
}

// ================================================================ Eventi vicino a te
const KINDS = [["mercatino", "🛍"], ["fablab", "🔧"], ["workshop", "🎓"], ["fiera", "🎪"], ["altro", "📍"]];
const kindLabel = (k) => ({ mercatino: t("Mercatino"), fablab: t("FabLab"), workshop: t("Workshop"), fiera: t("Fiera") })[k] || t("Altro");
const kindEmoji = (k) => (KINDS.find((x) => x[0] === k) || [0, "📍"])[1];
export async function events() {
  setTitle(t("Eventi vicino a te"));
  const v = view();
  const f = { map: true, km: 100, me: null, located: false };
  v.innerHTML = `${backBar(t("Eventi vicino a te"), "#/community", `<button class="btn small" id="add">+ ${T("Aggiungi evento")}</button>`)}
    <div class="row quick"><button class="chip dark" data-v="map">${T("Mappa")}</button><button class="chip" data-v="list">${T("Elenco")}</button><span id="kms" class="row"></span></div><p class="small muted" id="nl" hidden>${T("Senza la posizione vedi tutti gli eventi in programma.")}</p>
    <div id="ev-map" class="ev-map"></div><div id="ev-list"></div>`;
  let map = null, markers = [], list = [];
  try { map = new maplibregl.Map({ container: "ev-map", style: "https://tiles.openfreemap.org/styles/liberty", center: [12.5, 42.5], zoom: 5 }); onLeave(() => map.remove()); } catch (_) { f.map = false; }
  const draw = async () => {
    v.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("dark", (b.dataset.v === "map") === f.map));
    $("kms").innerHTML = f.me ? [30, 100, 300].map((k) => `<button class="chip${f.km === k ? " dark" : ""}" data-km="${k}">${T("{0} km", k)}</button>`).join("") : "";
    $("kms").querySelectorAll("[data-km]").forEach((b) => (b.onclick = () => { f.km = +b.dataset.km; load(); }));
    $("nl").hidden = !(f.located && !f.me);
    $("ev-map").hidden = !f.map;
    $("ev-list").innerHTML = !list.length ? empty("📍", t("Nessun evento in programma"), t("Conosci un mercatino, un FabLab o un workshop? Aggiungilo tu."))
      : f.map ? "" : `<div class="list">${list.map((e) => `<button class="mrow" data-e="${esc(e.id)}"><span class="mrow-ico">${kindEmoji(e.kind)}</span><span class="grow" style="text-align:left"><strong translate="no">${esc(e.title)}</strong><br>
        <span class="small muted">${esc([fmtDay(e.starts_at), e.city || e.place, e.km != null ? t("{0} km", Math.round(e.km)) : ""].filter(Boolean).join(" · "))}</span></span></button>`).join("")}</div>`;
    $("ev-list").querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => eventDialog(list.find((x) => x.id === b.dataset.e), load)));
    if (map) {
      markers.forEach((m) => m.remove());
      markers = list.map((e) => { const el = document.createElement("button"); el.className = "ev-pin"; el.textContent = kindEmoji(e.kind); el.title = e.title; el.onclick = () => eventDialog(e, load); return new maplibregl.Marker({ element: el }).setLngLat([e.lng, e.lat]).addTo(map); });
      if (f.map) setTimeout(() => map.resize(), 50);
    }
  };
  const load = async () => {
    list = await rpcOr("events_upcoming", { p_lat: f.me?.[0] ?? null, p_lng: f.me?.[1] ?? null, p_km: f.km }, []);
    draw();
  };
  v.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { f.map = b.dataset.v === "map" && !!map; draw(); }));
  $("add").onclick = () => { if (!needAccount(t("Per aggiungere un evento serve un account gratuito."))) addEvent(load); };
  await load();
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => { f.me = [p.coords.latitude, p.coords.longitude]; f.located = true; map?.flyTo({ center: [f.me[1], f.me[0]], zoom: 8 }); load(); }, () => { f.located = true; draw(); }, { timeout: 8000 });
}
function eventDialog(e, onChanged) {
  const dl = dialog(`<span class="small muted">${kindEmoji(e.kind)} ${esc(kindLabel(e.kind))}</span><h2 translate="no">${esc(e.title)}</h2>
    <p>${esc(fmtDay(e.starts_at) === fmtDay(e.ends_at) ? when(e.starts_at) + " – " + new Date(e.ends_at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) : t("dal {0} al {1}", when(e.starts_at), when(e.ends_at)))}</p>
    <p translate="no">📍 ${esc([e.place, e.city].filter(Boolean).join(", "))}</p>${e.description ? `<p translate="no" style="white-space:pre-wrap">${esc(e.description)}</p>` : ""}
    <p class="small muted">${esc(t("Aggiunto da {0}", e.author))} · ${e.interested === 1 ? T("1 persona interessata") : T("{0} persone interessate", e.interested || 0)}</p>
    <div class="row"><a class="btn ghost small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}">${T("Indicazioni")}</a>
      ${/^https?:\/\//i.test(e.url || "") ? `<a class="btn ghost small" target="_blank" rel="noopener" href="${esc(e.url)}">${T("Sito")}</a>` : ""}
      ${isGuest() ? "" : `<button class="btn small${e.me_interested ? "" : " ghost"}" data-int>${e.me_interested ? "✓ " : ""}${T("Mi interessa")}</button>`}</div>
    ${contentActions("event", e.id, e.mine)}<div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button></div>`);
  dl.querySelector("[data-close]").onclick = () => dl.close();
  dl.querySelector("[data-int]")?.addEventListener("click", async (ev) => { if ((await act(ev.currentTarget, () => rpc("event_interest_set", { p_id: e.id, p_on: !e.me_interested }))) !== undefined) { dl.close(); onChanged(); } });
  wireActions(dl, async (k, id) => { await rpc("event_delete", { p_id: id }); dl.close(); onChanged(); });
}
function addEvent(onDone) {
  const d0 = new Date(Date.now() + 864e5); d0.setHours(10, 0, 0, 0);
  const local = new Date(d0.getTime() - d0.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  let kind = "mercatino", hours = 4;
  const dl = dialog(`<h2>${T("Aggiungi un evento")}</h2><div class="row">${KINDS.map(([k, e]) => `<label class="chip"><input type="radio" name="ek" value="${k}" ${k === kind ? "checked" : ""}> ${e} ${esc(kindLabel(k))}</label>`).join("")}</div>
    <label for="et">${T("Nome dell'evento")}</label><input id="et" maxlength="100">
    <label for="ep">${T("Indirizzo o luogo, con la città")}</label><input id="ep" maxlength="150" placeholder="${T("Es. Piazza Grande, Arezzo")}">
    <label for="es">${T("Scegli giorno e ora di inizio")}</label><input id="es" type="datetime-local" value="${local}">
    <div class="row">${[[2, "2 ore"], [4, "4 ore"], [8, "Tutto il giorno"], [48, "2 giorni"], [72, "3 giorni"]].map(([h, l]) => `<label class="chip"><input type="radio" name="eh" value="${h}" ${h === hours ? "checked" : ""}> ${T(l)}</label>`).join("")}</div>
    <label for="ed">${T("Descrizione (facoltativa)")}</label><textarea id="ed" rows="2" maxlength="800"></textarea>
    <label for="eu">${T("Link (facoltativo)")}</label><input id="eu" maxlength="300" inputmode="url">
    <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Pubblica")}</button></div>`);
  dl.querySelectorAll("input[name=ek]").forEach((r) => (r.onchange = () => (kind = r.value)));
  dl.querySelectorAll("input[name=eh]").forEach((r) => (r.onchange = () => (hours = +r.value)));
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-ok]").onclick = async (ev) => {
    const title = dl.querySelector("#et").value.trim(), place = dl.querySelector("#ep").value.trim(), start = new Date(dl.querySelector("#es").value);
    if (title.length < 3 || place.length < 3 || isNaN(start)) return toast(t("Nome dell'evento"));
    const b = ev.currentTarget; b.disabled = true; b.textContent = t("Pubblico…");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&countrycodes=it,sm,va,ch,es&q=${encodeURIComponent(place)}`).then((x) => x.json()).catch(() => []);
      if (!r[0]) throw new Error("PP: " + t("Non trovo questo indirizzo: aggiungi la città."));
      const ad = r[0].address || {};
      await rpc("event_add", { p_kind: kind, p_title: title, p_description: dl.querySelector("#ed").value.trim(), p_place: place, p_city: ad.city || ad.town || ad.village || "",
        p_lat: +r[0].lat, p_lng: +r[0].lon, p_starts: start.toISOString(), p_ends: new Date(start.getTime() + hours * 3600e3).toISOString(), p_url: dl.querySelector("#eu").value.trim() });
      dl.close(); toast(t("Evento pubblicato")); onDone();
    } catch (e) { toast(errText(e)); b.disabled = false; b.textContent = t("Pubblica"); }
  };
}

// ================================================================ Gruppi per città
export async function cityGroups(city) {
  if (city) return cityGroup(decodeURIComponent(city));
  setTitle(t("Gruppi per città"));
  const v = view();
  v.innerHTML = backBar(t("Gruppi per città"), "#/community") + loading(t("Carico…"));
  const list = await rpcOr("city_groups", {}, []);
  v.innerHTML = `${backBar(t("Gruppi per città"), "#/community")}<div class="narrow"><p class="muted">${T("Una bacheca per città: consigli, scambi di filamento, ritrovi tra maker e appassionati.")}</p>
    <input id="gq" maxlength="40" placeholder="${T("Cerca o scrivi la tua città")}"><div id="gl"></div></div>`;
  const draw = () => {
    const qq = $("gq").value.trim(), shown = list.filter((g) => !qq || g.city.toLowerCase().includes(qq.toLowerCase()));
    $("gl").innerHTML = `<div class="list">${shown.map((g) => `<a class="mrow" href="#/gruppi/${encodeURIComponent(g.city)}"><span class="mrow-ico">🏙</span><span class="grow"><strong translate="no">${esc(g.city)}</strong>${g.mine ? " " + chip("✓") : ""}<br>
      <span class="small muted">${g.members === 1 ? T("1 iscritto") : T("{0} iscritti", g.members)}${g.posts_week > 0 ? " · " + T("{0} messaggi questa settimana", g.posts_week) : ""}</span></span></a>`).join("")}</div>
      ${qq.length >= 2 && !shown.some((g) => g.city.toLowerCase() === qq.toLowerCase()) ? `<a class="btn ghost wide" href="#/gruppi/${encodeURIComponent(qq)}">${T("Apri il gruppo di {0}", qq)}</a>` : ""}`;
  };
  $("gq").oninput = draw;
  draw();
}
async function cityGroup(city) {
  setTitle(t("Gruppo di {0}", city));
  const v = view();
  const load = async () => {
    const [posts, groups] = await Promise.all([rpcOr("city_posts_list", { p_city: city }, []), rpcOr("city_groups", {}, [])]);
    const g = groups.find((x) => x.city.toLowerCase() === city.toLowerCase()), member = !!g?.mine;
    v.innerHTML = `${backBar(t("Gruppo di {0}", city), "#/gruppi", isGuest() ? "" : `<button class="btn small ghost" id="join">${member ? T("Esci dal gruppo") : T("Entra nel gruppo")}</button>`)}<div class="narrow">
      ${!isGuest() && member ? `<div class="row"><textarea id="gp" class="grow" rows="2" maxlength="1000" placeholder="${T("Scrivi al gruppo")}"></textarea><button class="btn" id="gpb">${T("Pubblica")}</button></div>` : ""}
      ${posts.length ? posts.map((p) => `<div class="review">${authorLine(p.author, p.author_maker, p.created_at)}<p translate="no" style="white-space:pre-wrap">${esc(p.body)}</p>${contentActions("city_post", p.id, p.mine)}</div>`).join("")
        : empty("🏙", t("Ancora nessun messaggio"), t("Entra nel gruppo e scrivi tu il primo."))}</div>`;
    $("join")?.addEventListener("click", async (e) => { if ((await act(e.currentTarget, () => rpc("city_group_join", { p_city: city, p_on: !member }))) !== undefined) load(); });
    $("gpb")?.addEventListener("click", async (e) => { const body = $("gp").value.trim(); if (!body) return; if ((await act(e.currentTarget, () => rpc("city_post_add", { p_city: city, p_body: body }))) !== undefined) load(); });
    wireActions(v, async (k, id) => { await rpc("city_post_delete", { p_id: id }); load(); });
  };
  v.innerHTML = backBar(t("Gruppo di {0}", city), "#/gruppi") + loading(t("Carico…"));
  load();
}

// ================================================================ Classifiche
export async function leaderboard() {
  setTitle(t("Classifica della settimana"));
  const v = view();
  if (!state.maker && !isGuest()) await refreshMe().catch(() => {});
  let city = state.maker?.city || "";
  v.innerHTML = `${backBar(t("Classifica della settimana"), "#/community")}<div class="narrow"><form class="searchbar" id="lf"><input id="lc" maxlength="60" placeholder="${T("Città (vuoto = tutta Italia)")}" value="${esc(city)}"><button class="btn ghost">${T("Cerca")}</button></form><div id="lb"></div></div>`;
  const load = async () => {
    $("lb").innerHTML = loading(t("Carico…"));
    const rows = await rpcOr("maker_leaderboard", { p_city: city }, []);
    $("lb").innerHTML = rows.length ? `<div class="list">${rows.map((r, i) => `<a class="mrow${r.maker_id === myId() ? " me" : ""}" href="#/m/${esc(r.maker_id)}"><strong class="rank">${["🥇", "🥈", "🥉"][i] || i + 1}</strong>${avatar(r.display_name, r.avatar_path)}
      <span class="grow"><strong translate="no">${esc(r.display_name)}</strong><br><span class="small muted">${esc([r.city, t("{0} consegne in 7 giorni", r.done_week), r.rating_count ? "★ " + num(r.rating_avg, 1) : ""].filter(Boolean).join(" · "))}</span></span></a>`).join("")}</div>`
      : empty("🏆", t("Nessun maker qui"), t("Prova con un'altra città o lascia vuoto."));
  };
  $("lf").onsubmit = (e) => { e.preventDefault(); city = $("lc").value.trim(); load(); };
  load();
}
export async function cityLeaderboard() {
  setTitle(t("Classifica dei maker"));
  const v = view();
  v.innerHTML = backBar(t("Classifica dei maker"), "#/community") + loading(t("Carico…"));
  const cities = await rpcOr("leaderboard_cities", {}, []);
  if (!state.maker && !isGuest()) await refreshMe().catch(() => {});
  const mine = state.maker?.city?.trim().toLowerCase();
  let city = (cities.find((c) => c.city.toLowerCase() === mine) || cities[0])?.city || "", back = 0;
  if (!cities.length) { v.innerHTML = backBar(t("Classifica dei maker"), "#/community") + `<p class="muted">${T("Non ci sono ancora maker con una città.")}</p>`; return; }
  const draw = async () => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`, label = d.toLocaleDateString(locale(), { month: "long", year: "numeric" });
    v.innerHTML = `${backBar(t("Classifica dei maker"), "#/community")}<div class="narrow"><div class="row quick">${cities.map((c) => `<button class="chip${c.city === city ? " dark" : ""}" data-c="${esc(c.city)}" translate="no">${esc(c.city)}</button>`).join("")}</div>
      <div class="row"><button class="btn ghost" id="pv" ${back >= 11 ? "disabled" : ""}>‹</button><strong class="grow" style="text-align:center">${esc(label[0].toUpperCase() + label.slice(1))}</strong><button class="btn ghost" id="nx" ${back ? "" : "disabled"}>›</button></div>
      <p class="small muted">${T("Contano i lavori consegnati nel mese. A parità, vince chi ha il voto più alto.")}</p><div id="cl">${loading(t("Carico…"))}</div></div>`;
    v.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { city = b.dataset.c; back = 0; draw(); }));
    $("pv").onclick = () => { back++; draw(); }; $("nx").onclick = () => { back--; draw(); };
    const rows = await rpcOr("city_leaderboard", { p_city: city, p_month: month }, []);
    $("cl").innerHTML = rows.length ? `<div class="list">${rows.map((r) => `<a class="mrow${r.maker_id === myId() ? " me" : ""}" href="#/m/${esc(r.maker_id)}"><strong class="rank">${["🥇", "🥈", "🥉"][r.rank - 1] || r.rank}</strong>
      <span class="grow"><strong translate="no">${esc(r.display_name)}</strong><br><span class="small muted">${esc([r.completed === 1 ? t("1 lavoro") : t("{0} lavori", r.completed), r.rating_count ? "★ " + num(r.rating_avg, 1) : "", r.level ? t(r.level) : ""].filter(Boolean).join(" · "))}</span></span></a>`).join("")}</div>`
      : empty("🏆", t("Nessun lavoro consegnato"), t("In questo mese nessun maker della città ha ancora consegnato lavori."));
  };
  draw();
}

// ================================================================ Sfide
export async function challenges() {
  setTitle(t("Sfide"));
  const v = view();
  v.innerHTML = backBar(t("Sfide"), "#/community") + loading(t("Carico…"));
  const c = await rpcOr("challenge_current", {}, null);
  if (!c) { v.innerHTML = backBar(t("Sfide"), "#/community") + empty("🏆", t("Nessuna sfida per ora"), t("Ogni mese una sfida: stampa sul tema, carica la foto e vota le altre.")); return; }
  const entries = (await rpcOr("challenge_entries_list", { p_challenge: c.id }, [])).sort((a, b) => (c.open ? 0 : b.votes - a.votes));
  v.innerHTML = `${backBar(t("Sfide"), "#/community")}<div class="narrow"><div class="card"><h1 translate="no">🏆 ${esc(c.title)}</h1>${c.description ? `<p translate="no">${esc(c.description)}</p>` : ""}
      <p class="small">${c.open ? T("Si chiude il {0}. Un voto a persona.", fmtDay(c.ends_at)) : T("Sfida chiusa: ecco la classifica.")}</p>
      ${c.open && !isGuest() ? `<input id="cc" maxlength="200" placeholder="${T("Descrizione (facoltativa)")}"><button class="btn" id="ce">${c.my_entry ? T("Cambia la tua foto") : T("Partecipa con una foto")}</button>` : ""}</div>
    <div class="grid-photos">${entries.map((e) => `<div class="ph-card"><img src="${esc(photo(e.photo_path))}" alt="${esc(e.caption || "")}" loading="lazy">
      ${e.public_profile ? `<a class="small" href="#/u/${esc(e.user_id)}" translate="no">${esc(e.author)}</a>` : `<span class="small" translate="no">${esc(e.author)}</span>`}${e.mine ? ` <span class="small muted">· ${T("tu")}</span>` : ""}
      ${e.caption ? `<span class="small muted" translate="no">${esc(e.caption)}</span>` : ""}<span class="row"><span class="grow">❤ ${e.votes}</span>${c.open && !e.mine && !isGuest() ? `<button class="btn small${c.my_vote === e.id ? "" : " ghost"}" data-vote="${esc(e.id)}">${c.my_vote === e.id ? T("Votata ✓") : T("Vota")}</button>` : ""}</span></div>`).join("")}</div></div>`;
  $("ce")?.addEventListener("click", async (ev) => {
    const f = await pickFile("image/*"); if (!f) return;
    if ((await act(ev.currentTarget, async () => { const path = await uploadPhoto(f, "", { maxSide: 1600 }); await rpc("challenge_enter", { p_challenge: c.id, p_photo: path, p_caption: $("cc").value.trim() }); return true; }, t("Sei in gara!"))) !== undefined) challenges();
  });
  v.querySelectorAll("[data-vote]").forEach((b) => (b.onclick = async () => { if ((await act(b, () => rpc("challenge_vote", { p_entry: b.dataset.vote }))) !== undefined) challenges(); }));
}

// ================================================================ Profilo pubblico
export async function publicUser(id) {
  const v = view();
  v.innerHTML = backBar(t("Profilo"), "#/sfide") + loading(t("Carico…"));
  const x = await rpcOr("public_user", { p_user: id }, null);
  if (!x) { setTitle(t("Profilo")); v.innerHTML = backBar(t("Profilo"), "#/sfide") + empty("🔒", t("Profilo privato"), t("Questa persona non ha reso pubblico il suo profilo.")); return; }
  setTitle(x.name);
  v.innerHTML = `${backBar(x.name, "#/sfide")}<div class="narrow"><div class="row">${avatar(x.name, null, true)}<div><h1 translate="no">${esc(x.name)}</h1>${x.member_since ? `<span class="small muted">${T("su PrintPrompt da {0}", fmtDay(x.member_since))}</span>` : ""}</div></div>
    ${(x.wins || []).map((w) => `<p>🏆 ${T("Ha vinto: {0}", w)}</p>`).join("")}<div class="grid-photos">${(x.photos || []).map((p) => `<img src="${esc(photo(p))}" alt="" loading="lazy">`).join("")}</div></div>`;
}

// ================================================================ 34 · Profili slicer condivisi
export async function slicerProfiles() {
  setTitle(t("Profili slicer"));
  const v = view();
  const qs = new URLSearchParams(location.hash.split("?")[1] || "").get("q") || "";
  v.innerHTML = backBar(t("Profili slicer"), "#/community") + loading();
  const list = await rpcOr("slicer_profiles_list", { p_query: qs }, []);
  v.innerHTML = `${backBar(t("Profili slicer"), "#/community")}<div class="narrow">
    <p class="muted">${T("Impostazioni dello slicer provate da altri maker: scegli stampante e materiale, scarica il profilo e importalo nel tuo slicer.")}</p>
    <div class="row"><input id="sp-q" class="grow" maxlength="60" value="${esc(qs)}" placeholder="${T("Stampante o materiale, es. Bambu A1 PETG")}"><button class="btn ghost" id="sp-go">${T("Cerca")}</button></div>
    ${isGuest() ? "" : `<button class="btn small" id="sp-add" style="margin:12px 0">＋ ${T("Condividi un profilo")}</button>`}
    <div class="list">${list.length ? list.map((p) => `<div class="mrow"><span class="mrow-ico">⚙️</span><span class="grow"><strong translate="no">${esc(p.title)}</strong><br>
      <span class="small muted" translate="no">${esc([p.printer, p.material, p.slicer].filter(Boolean).join(" · "))}</span><br>
      <span class="small muted">${T("di {0}", esc(p.author))} · ⬇ ${p.downloads} · ♥ ${p.likes}</span>${p.notes ? `<br><span class="small" translate="no">${esc(p.notes)}</span>` : ""}</span>
      <span class="col"><button class="btn ghost small" data-dl="${esc(p.id)}">⬇</button>${isGuest() ? "" : `<button class="btn ghost small" data-like="${esc(p.id)}" data-on="${p.liked ? 1 : 0}">${p.liked ? "♥" : "♡"}</button>`}
      ${p.mine ? `<button class="btn ghost small" data-del="${esc(p.id)}">🗑</button>` : ""}</span></div>`).join("") : `<p class="muted">${T("Nessun profilo per questa ricerca.")}</p>`}</div></div>`;
  const go = () => { location.hash = "#/profili-slicer" + ($("sp-q").value.trim() ? "?q=" + encodeURIComponent($("sp-q").value.trim()) : ""); };
  $("sp-go").onclick = go;
  $("sp-q").onkeydown = (e) => { if (e.key === "Enter") go(); };
  v.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = async () => {
    try {
      const x = await rpc("slicer_profile_get", { p_id: b.dataset.dl });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([x.content], { type: "text/plain" }));
      a.download = x.file_name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { toast(errText(e)); }
  }));
  v.querySelectorAll("[data-like]").forEach((b) => (b.onclick = async () => { try { await rpc("slicer_profile_like", { p_id: b.dataset.like, p_on: b.dataset.on !== "1" }); slicerProfiles(); } catch (e) { toast(errText(e)); } }));
  v.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { if (!await confirmBox({ title: t("Eliminare il profilo?"), ok: t("Elimina"), danger: true })) return; try { await rpc("slicer_profile_delete", { p_id: b.dataset.del }); slicerProfiles(); } catch (e) { toast(errText(e)); } }));
  $("sp-add")?.addEventListener("click", async () => {
    if (needAccount()) return;
    const f = await pickFile(".ini,.json,.3mf,.curaprofile,.fff,.txt");
    if (!f) return;
    if (f.size > 290000 || /\.3mf$/i.test(f.name)) return toast(t("Il profilo è troppo grande: esporta solo le impostazioni (.ini o .json), non il progetto."));
    const r = await formBox({ title: t("Condividi un profilo"), fields: [
      { id: "ti", label: t("Titolo"), required: true, max: 80, placeholder: t("Es. PETG veloce e resistente") },
      { id: "pr", label: t("Stampante"), required: true, max: 80, placeholder: "Bambu Lab A1" },
      { id: "ma", label: t("Materiale"), required: true, max: 40, placeholder: "PETG" },
      { id: "sl", label: t("Slicer"), max: 40, placeholder: "OrcaSlicer 2.2" },
      { id: "no", label: t("Note (facoltative)"), type: "textarea", max: 600 }], ok: t("Condividi") });
    if (!r) return;
    try {
      await rpc("slicer_profile_add", { p_title: r.ti, p_printer: r.pr, p_material: r.ma, p_slicer: r.sl || "", p_notes: r.no || "", p_file_name: f.name, p_content: await f.text() });
      toast(t("Profilo condiviso. Grazie!")); slicerProfiles();
    } catch (e) { toast(errText(e)); }
  });
}
