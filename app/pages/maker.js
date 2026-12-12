// PrintPrompt web — 115 · Lato maker: profilo e posizione, foto e lavori, stampanti, vetrina, magazzino, tariffe,
// lavagna dei lavori, agenda, guadagni, statistiche, contabilità, subappalti, team, API, Maker PRO, guide, profilo cliente.
// Stesse tabelle e funzioni del database dell'app (MakerEditScreen, AddPrinterScreen, ShopEditScreen, MakerBizUi…).
import {
  sb, state, t, T, esc, u, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, myEmail, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, wire, act, avatar, photo, fmtDay, fmtLongDay, fmtWhen, fmtDateTime, euro, num, km, stars, requireAccount,
  needAccount, every, onLeave, hasRoute, parseDecimal, fmtMinutes, notify, statusPill, statusText, pickFile, saveBlob, uploadPhoto, refreshMe, locale,
  captcha,
} from "../core.js";
import { quote, MATERIALS } from "../estimate.js";
import { aiAssist } from "../ai.js";

const back = "#/profilo";
const nominatim = (qq) => fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it,sm,va,ch,es&q=${encodeURIComponent(qq)}`).then((r) => r.json());
const reverse = (lat, lng) => fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=12&lat=${lat}&lon=${lng}`).then((r) => r.json()).then((r) => r.address?.city || r.address?.town || r.address?.village || "").catch(() => "");
const delPhoto = (path) => path && sb.storage.from("printer-photos").remove([path]).catch(() => {});
const printerName = (p) => p.nickname || (p.model ? `${p.model.brand} ${p.model.model}` : t("Stampante"));
async function needMaker(title) {
  if (requireAccount(t("Per diventare maker serve un account gratuito."))) return true;
  if (!state.maker) await refreshMe().catch(() => {});
  if (state.maker) return false;
  view().innerHTML = backBar(title, back) + empty("🖨️", t("Hai una stampante 3D?"), t("Diventa maker: compari sulla mappa e ricevi richieste di stampa dalle persone vicine. Decidi tu prezzi e disponibilità."), `<a class="btn" href="#/maker/profilo">${T("Diventa maker")}</a>`);
  return true;
}

// ================================================================ Profilo maker (crea o modifica)
export async function makerProfile() {
  if (requireAccount(t("Per diventare maker serve un account gratuito."))) return;
  const v = view();
  v.innerHTML = backBar(t("Profilo maker"), back) + loading(t("Carico il profilo…"));
  let m, loc, emailSt;
  try {
    m = (await sb.from("makers").select("*").eq("id", myId()).maybeSingle()).data;
    loc = m ? (await sb.from("maker_locations").select("lat,lng").eq("maker_id", myId()).maybeSingle()).data : null;
    emailSt = m ? null : await rpcOr("maker_email_status", {}, { verified: true });
  } catch (e) { v.innerHTML = backBar(t("Profilo maker"), back) + empty("⚠️", t("Profilo non caricato"), errText(e), `<button class="btn" data-reload>${T("Riprova")}</button>`); return; }
  setTitle(m ? t("Profilo maker") : t("Diventa maker"));
  if (!m && emailSt && emailSt.verified === false) return emailGate(emailSt);
  const f = { lat: loc?.lat ?? null, lng: loc?.lng ?? null, note: "" };
  v.innerHTML = `${backBar(m ? t("Profilo maker") : t("Diventa maker"), back)}<div class="narrow">
    ${m ? "" : `<p class="muted">${T("Questi dati li vedono le persone che cercano un maker. Potrai cambiarli quando vuoi. Dopo aver creato il profilo potrai aggiungere foto profilo e lavori.")}</p>`}
    <div class="card"><h2>${T("Dati del profilo")}</h2>
      <label for="mn">${T("Nome visibile")}</label><input id="mn" maxlength="60" placeholder="${T("Es. Simone 3D")}" value="${esc(m?.display_name || "")}">
      <label for="mc">${T("Città")}</label><input id="mc" maxlength="60" value="${esc(m?.city || "")}">
      <label for="mb">${T("Presentazione (facoltativa)")}</label><textarea id="mb" maxlength="300" rows="3" placeholder="${T("Es. Stampo in PLA e PETG, rispondo entro sera.")}">${esc(m?.bio || "")}</textarea></div>
    <div class="card"><h2>${T("Consegna")}</h2>
      <label class="check"><input type="checkbox" id="mp" ${m ? (m.offers_pickup ? "checked" : "") : "checked"}> <span><strong>${T("Ritiro di persona")}</strong><br><span class="small muted">${T("Il cliente passa a prendere il pezzo")}</span></span></label>
      <label class="check"><input type="checkbox" id="ms" ${m?.offers_shipping ? "checked" : ""}> <span><strong>${T("Spedisco")}</strong><br><span class="small muted">${T("Spedizione in Italia, costo stimato {0} €", num(7))}</span></span></label>
      <div class="ship-rates" id="sr" ${m?.offers_shipping ? "" : "hidden"}><strong>📦 ${T("Le tue spese di spedizione")}</strong>
        <span class="small muted">${T("Scegli quanto chiedi per pacco: la misura la calcoliamo dal file. Se non scrivi niente usiamo {0} €.", num(7))}</span>
        <div class="row"><label class="grow">${T("Piccolo €")}<input id="srs" inputmode="decimal" value="${m?.ship_rates?.s != null ? esc(num(+m.ship_rates.s)) : ""}"></label><label class="grow">${T("Medio €")}<input id="srm" inputmode="decimal" value="${m?.ship_rates?.m != null ? esc(num(+m.ship_rates.m)) : ""}"></label><label class="grow">${T("Grande €")}<input id="srl" inputmode="decimal" value="${m?.ship_rates?.l != null ? esc(num(+m.ship_rates.l)) : ""}"></label></div>
        <label>${T("Gratis sopra (€, facoltativo)")}<input id="srf" inputmode="decimal" value="${m?.ship_rates?.free_over != null ? esc(num(+m.ship_rates.free_over)) : ""}"></label>
        <span class="small muted">${T("Piccolo: fino a 25 cm · medio: fino a 45 cm · grande: oltre.")}</span></div></div>
    <div class="card"><h2>${T("Posizione")}</h2><p id="loc-l"><strong>${f.lat != null ? T("Posizione impostata") : T("Non ancora impostata")}</strong></p>
      <p class="small muted">${T("Gli altri vedono solo la zona, arrotondata a circa 1 km. La posizione esatta resta privata.")}</p>
      <button class="btn ghost" id="gps">📍 ${T("Usa la mia posizione attuale")}</button>
      <label for="addr">${T("…oppure cerca un indirizzo")}</label><div class="row"><input id="addr" class="grow" maxlength="150"><button class="btn ghost" id="addr-go">${T("Cerca")}</button></div></div>
    <p class="bad" id="err" hidden></p><button class="btn wide" id="save">${m ? T("Salva modifiche") : T("Crea profilo maker")}</button>
    ${m ? `<div id="media"></div>` : ""}</div>`;
  const setLoc = (lat, lng, note) => { f.lat = lat; f.lng = lng; $("loc-l").innerHTML = `<strong>${esc(note)}</strong>`; };
  $("ms").addEventListener("change", () => { $("sr").hidden = !$("ms").checked; });   // 124
  $("gps").onclick = () => {
    if (!navigator.geolocation) return toast(t("Posizione non disponibile: attiva la localizzazione o cerca un indirizzo."));
    $("gps").textContent = t("Cerco la posizione…");
    navigator.geolocation.getCurrentPosition(async (p) => {
      const city = await reverse(p.coords.latitude, p.coords.longitude);
      setLoc(p.coords.latitude, p.coords.longitude, t("Posizione attuale rilevata") + (city ? ` (${city})` : ""));
      if (city && !$("mc").value.trim()) $("mc").value = city;
      $("gps").textContent = "📍 " + t("Usa la mia posizione attuale");
    }, () => { toast(t("Senza permesso: cerca il tuo indirizzo qui sotto.")); $("gps").textContent = "📍 " + t("Usa la mia posizione attuale"); });
  };
  $("addr-go").onclick = async () => {
    const a = $("addr").value.trim();
    if (a.length < 3) return;
    try {
      const r = await nominatim(a);
      if (!r[0]) return toast(t("Indirizzo non trovato: prova con via, numero e città."));
      const city = r[0].display_name.split(",").slice(-5, -4)[0]?.trim() || "";
      setLoc(+r[0].lat, +r[0].lon, t("Posizione da indirizzo") + (city ? ` (${city})` : ""));
    } catch (_) { toast(t("Indirizzo non trovato: prova con via, numero e città.")); }
  };
  $("save").onclick = async () => {
    const name = $("mn").value.trim(), city = $("mc").value.trim(), pickup = $("mp").checked, shipping = $("ms").checked;
    // 124: spese di spedizione (tutte e tre o nessuna)
    const sr = ["srs", "srm", "srl", "srf"].map((k) => $(k)?.value.trim() || ""), srN = sr.map((x) => (x ? parseDecimal(x) : null));
    const srAny = sr.slice(0, 3).some(Boolean), srBad = shipping && srAny && (srN.slice(0, 3).some((x) => x == null) || (sr[3] && srN[3] == null));
    const problem = name.length < 2 ? t("Il nome deve avere almeno 2 caratteri.") : name.length > 60 ? t("Il nome può avere al massimo 60 caratteri.")
      : !city ? t("Scrivi la tua città.") : f.lat == null ? t("Imposta la posizione.") : !pickup && !shipping ? t("Scegli almeno ritiro di persona o spedizione.") : srBad ? t("Scrivi il prezzo per tutte e tre le misure.") : null;
    $("err").hidden = !problem; $("err").textContent = problem || "";
    if (problem) return;
    const b = $("save"); b.disabled = true; b.textContent = t("Salvo…");
    try {
      await q(sb.from("makers").upsert({ id: myId(), display_name: name, city, bio: $("mb").value.trim().slice(0, 300), offers_pickup: pickup, offers_shipping: shipping, active: m ? m.active : true }));
      await rpc("set_my_location", { p_lat: f.lat, p_lng: f.lng });
      if (shipping && (srAny || m?.ship_rates)) await rpc("maker_set_ship_rates", { p_rates: srAny ? { s: srN[0], m: srN[1], l: srN[2], free_over: srN[3] } : null });
      await refreshMe().catch(() => {});
      toast(m ? t("Profilo salvato") : t("Benvenuto tra i maker! Ora aggiungi una stampante."));
      location.hash = m ? back : "#/maker/stampante/nuova";
    } catch (e) { $("err").hidden = false; $("err").textContent = errText(e); b.disabled = false; b.textContent = m ? t("Salva modifiche") : t("Crea profilo maker"); }
  };
  if (m) mediaSection(m);
}

function emailGate(st) {
  const v = view();
  v.innerHTML = `${backBar(t("Diventa maker"), back)}<div class="narrow card"><h2>✉ ${T("Conferma la tua email")}</h2>
    <p>${T("Per diventare maker serve un'email verificata: così i clienti sanno che dietro c'è una persona vera. Ti mandiamo un codice a {0}.", st.email || myEmail())}</p>
    <button class="btn" id="send">${T("Mandami il codice")}</button>
    <div id="code" hidden><label for="c">${T("Codice")}</label><input id="c" inputmode="numeric" maxlength="6"><button class="btn" id="ok">${T("Conferma")}</button>
    <p class="small muted">${T("Non arriva? Guarda nello spam. Il codice vale un'ora.")}</p></div></div>`;
  $("send").onclick = async () => {
    try { const { error } = await sb.auth.signInWithOtp({ email: st.email || myEmail(), options: { shouldCreateUser: false, captchaToken: await captcha() } }); if (error) throw error; toast(t("Codice inviato: controlla la posta")); $("send").textContent = t("Mandalo di nuovo"); $("code").hidden = false; }
    catch (e) { toast(errText(e)); }
  };
  $("ok").onclick = async () => {
    const c = $("c").value.trim();
    if (c.length !== 6) return;
    try {
      await sb.auth.verifyOtp({ email: st.email || myEmail(), token: c, type: "email" });
      const s2 = await rpc("maker_email_status");
      if (!s2?.verified) return toast(t("Codice non valido o scaduto: chiedine uno nuovo."));
      makerProfile();
    } catch (e) { toast(t("Codice non valido o scaduto: chiedine uno nuovo.")); }
  };
}

/** Foto profilo, galleria dei lavori e rifiniture prima/dopo (MakerMediaSection e FinishPairsSection). */
async function mediaSection(m) {
  const box = $("media");
  const [gallery, pairs] = await Promise.all([
    q(sb.from("maker_gallery").select("*").eq("maker_id", m.id).order("created_at", { ascending: false })).catch(() => []),
    q(sb.from("finish_pairs").select("*").eq("maker_id", m.id).order("created_at", { ascending: false })).catch(() => []),
  ]);
  const pro = m.pro_until && new Date(m.pro_until) > new Date(), maxG = pro ? 40 : 12;
  box.innerHTML = `<div class="card"><h2>${T("Foto profilo o logo")}</h2><div class="row">${avatar(m.display_name, m.avatar_path, true)}
      <div class="grow"><p class="small muted">${T("Una foto tua o il logo della tua attività: la vedono i clienti sulla mappa e nel profilo.")}</p>
      <button class="btn ghost small" data-x="avatar">${T("Foto profilo")}</button>${m.avatar_path ? ` <button class="btn ghost small" data-x="avatarDel">${T("Togli la foto")}</button>` : ""}</div></div></div>
    <div class="card"><h2>${T("I tuoi lavori")} <span class="small muted">${gallery.length}/${maxG}</span></h2><p class="small muted">${T("Foto di pezzi che hai stampato: mostrano ai clienti la qualità del tuo lavoro.")}</p>
      <div class="photos">${gallery.map((g) => `<figure class="ph-edit"><img src="${esc(photo(g.photo_path))}" alt="${esc(g.caption || t("Lavoro"))}" loading="lazy">
        ${g.caption ? `<figcaption class="small" translate="no">${esc(g.caption)}</figcaption>` : ""}<button class="btn ghost small" data-gdel="${esc(g.id)}">${T("Togli")}</button></figure>`).join("")}</div>
      ${gallery.length < maxG ? `<button class="btn ghost" data-x="gallery">+ ${T("Aggiungi alla galleria")}</button>` : ""}</div>
    <div class="card"><h2>${T("Rifiniture: prima e dopo")}</h2><p class="small muted">${T("Mostra come cambia un pezzo con carteggiatura, stucco e vernice: una foto appena stampato e una finito.")}</p>
      <div class="photos">${pairs.map((p) => `<figure class="ph-edit"><div class="row" style="flex-wrap:nowrap"><img src="${esc(photo(p.before_path))}" alt="${T("Prima")}" style="width:110px;height:110px"><img src="${esc(photo(p.after_path))}" alt="${T("Dopo")}" style="width:110px;height:110px"></div>
        ${p.caption ? `<figcaption class="small" translate="no">${esc(p.caption)}</figcaption>` : ""}<button class="btn ghost small" data-pdel="${esc(p.id)}">${T("Elimina")}</button></figure>`).join("")}</div>
      <button class="btn ghost" data-x="pair">+ ${T("Aggiungi prima e dopo")}</button></div>`;
  const reload = async () => { const { data } = await sb.from("makers").select("*").eq("id", m.id).maybeSingle(); mediaSection(data || m); };
  box.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => {
    const x = b.dataset.x;
    if (x === "avatar") {
      const file = await pickFile("image/*"); if (!file) return;
      await act(b, async () => {
        const path = await uploadPhoto(file, "", { maxSide: 800 });
        try { await q(sb.from("makers").update({ avatar_path: path }).eq("id", m.id)); } catch (e) { delPhoto(path); throw e; }
        delPhoto(m.avatar_path); await refreshMe().catch(() => {});
      }, t("Foto profilo aggiornata"));
      reload();
    }
    if (x === "avatarDel") { if (await act(b, async () => { await q(sb.from("makers").update({ avatar_path: null }).eq("id", m.id)); delPhoto(m.avatar_path); return true; }, t("Foto profilo tolta"))) reload(); }
    if (x === "gallery") {
      const file = await pickFile("image/*"); if (!file) return;
      const r = await formBox({ title: t("Aggiungi alla galleria"), text: t("Scrivi cosa hai stampato (facoltativo)."), fields: [{ id: "c", label: "", max: 120, placeholder: t("Didascalia, es. Vaso in PETG") }], ok: t("Aggiungi") });
      if (!r) return;
      await act(b, async () => {
        const path = await uploadPhoto(file, "");
        try { await q(sb.from("maker_gallery").insert({ maker_id: m.id, photo_path: path, caption: (r.c || "").trim().slice(0, 120) })); } catch (e) { delPhoto(path); throw e; }
      }, t("Foto aggiunta alla galleria"));
      reload();
    }
    if (x === "pair") pairDialog(reload);
  }));
  box.querySelectorAll("[data-gdel]").forEach((b) => (b.onclick = async () => {
    const g = gallery.find((x) => x.id === b.dataset.gdel);
    if (!await confirmBox({ title: t("Togliere questa foto?"), text: t("Sparirà dalla tua galleria."), ok: t("Togli"), danger: true })) return;
    try { await q(sb.from("maker_gallery").delete().eq("id", g.id)); delPhoto(g.photo_path); toast(t("Foto tolta")); reload(); } catch (e) { toast(errText(e)); }
  }));
  box.querySelectorAll("[data-pdel]").forEach((b) => (b.onclick = async () => {
    const p = pairs.find((x) => x.id === b.dataset.pdel);
    if (!await confirmBox({ title: t("Elimina"), text: t("Prima e dopo"), ok: t("Elimina"), danger: true })) return;
    try { await q(sb.from("finish_pairs").delete().eq("id", p.id)); delPhoto(p.before_path); delPhoto(p.after_path); reload(); } catch (e) { toast(errText(e)); }
  }));
}
function pairDialog(onSaved) {
  const files = { b: null, a: null };
  const dl = dialog(`<h2>${T("Prima e dopo")}</h2><div class="row"><button class="btn ghost grow" data-p="b">📷 ${T("Appena stampato")}</button><button class="btn ghost grow" data-p="a">📷 ${T("Rifinito")}</button></div>
    <label for="pc">${T("Cosa hai fatto (facoltativo)")}</label><input id="pc" maxlength="120" placeholder="${T("Es. carteggiatura, primer e vernice opaca")}">
    <p class="small muted">${T("Usa la stessa inquadratura nelle due foto: il cursore le confronta sovrapposte.")}</p>
    <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok disabled>${T("Salva")}</button></div>`);
  dl.querySelectorAll("[data-p]").forEach((b) => (b.onclick = async () => {
    const f = await pickFile("image/*"); if (!f) return;
    files[b.dataset.p] = f; b.textContent = "✓ " + (b.dataset.p === "b" ? t("Prima") : t("Dopo"));
    dl.querySelector("[data-ok]").disabled = !(files.a && files.b);
  }));
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-ok]").onclick = async (ev) => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = t("Carico…");
    try {
      const bp = await uploadPhoto(files.b, ""), ap = await uploadPhoto(files.a, "");
      await q(sb.from("finish_pairs").insert({ maker_id: myId(), before_path: bp, after_path: ap, caption: dl.querySelector("#pc").value.trim() }));
      dl.close(); toast(t("Aggiunto al profilo")); onSaved();
    } catch (e) { toast(errText(e)); b.disabled = false; b.textContent = t("Salva"); }
  };
}

// ================================================================ Stampante: scegli, proponi, dettagli
export async function printerEdit(id) {
  if (await needMaker(t("Aggiungi stampante"))) return;
  const v = view();
  v.innerHTML = backBar(t("Carico…"), back) + loading();
  const catalog = await q(sb.from("printer_models").select("*").order("brand").order("model")).catch(() => []);
  if (id === "nuova") return chooseModel(catalog);
  const { data: p } = await sb.from("maker_printers").select("*,model:printer_models(*)").eq("id", id).eq("maker_id", myId()).maybeSingle();
  if (!p) { v.innerHTML = backBar(t("Modifica stampante"), back) + empty("⚠️", t("Non riesco ad aprire la stampante"), t("Stampante non trovata.")); return; }
  const model = p.model || catalog.find((x) => x.id === p.model_id);
  if (!model) { v.innerHTML = backBar(t("Modifica stampante"), back) + empty("🖨️", t("Modello non disponibile"), t("Il modello di questa stampante non è più nel catalogo.")); return; }
  printerDetails(model, p);
}
function chooseModel(catalog) {
  setTitle(t("Scegli il modello"));
  const v = view();
  const list = catalog.filter((p) => p.status !== "rejected" && (p.status === "approved" || p.created_by === myId()));
  let tech = "";
  v.innerHTML = `${backBar(t("Scegli il modello"), back)}<div class="narrow">
    <div class="row"><input type="search" id="cq" class="grow" placeholder="${T("Cerca marca o modello")}"></div>
    <div class="row" style="margin:8px 0">${[["", "Tutte"], ["FDM", "Filamento"], ["Resina", "Resina"]].map(([k, l]) => `<label class="chip"><input type="radio" name="ct" value="${k}" ${k ? "" : "checked"}> ${T(l)}</label>`).join("")}</div>
    <button class="btn ghost wide" id="propose">+ ${T("La mia stampante non è nell'elenco")}</button><div class="list" id="cl" style="margin-top:10px"></div></div>`;
  const draw = () => {
    const qq = $("cq").value.trim().toLowerCase();
    const out = list.filter((p) => (!tech || p.technology === tech) && (!qq || `${p.brand} ${p.model}`.toLowerCase().includes(qq)));
    $("cl").innerHTML = out.map((p) => `<button class="maker" data-m="${esc(p.id)}">${p.image_url ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(p.image_url, "catalog-photos"))}" alt="">` : `<div class="avatar">🖨️</div>`}
      <span class="grow" style="text-align:left"><strong>${esc(p.brand + " " + p.model)}</strong><br><span class="small muted">${esc(p.technology === "Resina" ? t("Resina") : t("Filamento (FDM)"))} · ${num(p.build_x, 0)}×${num(p.build_y, 0)}×${num(p.build_z, 0)} mm</span></span>
      ${p.status === "pending" ? chip(T("In attesa"), "warn") : ""}</button>`).join("") || empty("🔎", t("Nessuna stampante trovata"), t("Prova con un'altra parola o togli i filtri."));
    $("cl").querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => printerDetails(list.find((p) => p.id === b.dataset.m), null)));
  };
  $("cq").oninput = draw;
  v.querySelectorAll("input[name=ct]").forEach((r) => (r.onchange = () => { tech = r.value; draw(); }));
  $("propose").onclick = () => proposeModel();
  draw();
}
function proposeModel() {
  setTitle(t("Proponi una stampante"));
  const v = view();
  const f = { tech: "FDM", kin: "CoreXY", enc: "Aperta", mats: new Set(["PLA", "PETG"]) };
  v.innerHTML = `${backBar(t("Proponi una stampante"), "#/maker/stampante/nuova")}<div class="narrow">
    <div class="notice">ℹ️ ${T("La stampante sarà subito nel tuo profilo; gli altri la vedranno dopo una verifica dei dati.")}</div>
    <label for="pb">${T("Marca")}</label><input id="pb" maxlength="40"><label for="pm">${T("Modello")}</label><input id="pm" maxlength="60">
    <h3>${T("Tecnologia")}</h3><div class="row" id="pt"></div><h3>${T("Movimento")}</h3><div class="row" id="pk"></div>
    <h3>${T("Volume di stampa (mm)")}</h3><div class="row"><input id="px" placeholder="X" inputmode="decimal" style="width:90px"><input id="py" placeholder="Y" inputmode="decimal" style="width:90px"><input id="pz" placeholder="Z" inputmode="decimal" style="width:90px"></div>
    <h3>${T("Struttura")}</h3><div class="row" id="pe"></div><h3>${T("Materiali supportati")}</h3><div class="row" id="pmat"></div>
    <label for="pd">${T("Note (facoltative)")}</label><textarea id="pd" maxlength="500" rows="2"></textarea>
    <p class="bad" id="err" hidden></p><button class="btn wide" id="go">${T("Proponi e continua")}</button></div>`;
  const chips = (id, opts, cur, set) => { $(id).innerHTML = opts.map(([k, l]) => `<label class="chip"><input type="radio" name="${id}" value="${esc(k)}" ${k === cur ? "checked" : ""}> ${esc(l)}</label>`).join(""); v.querySelectorAll(`input[name=${id}]`).forEach((r) => (r.onchange = () => set(r.value))); };
  const draw = () => {
    const resin = f.tech === "Resina", all = resin ? MATERIALS.RESIN : MATERIALS.FDM;
    chips("pt", [["FDM", t("Filamento (FDM)")], ["Resina", t("Resina")]], f.tech, (x) => { f.tech = x; f.kin = x === "Resina" ? "MSLA" : "CoreXY"; f.mats = new Set(x === "Resina" ? ["Resina standard"] : ["PLA", "PETG"]); f.enc = x === "Resina" ? "Chiusa" : "Aperta"; draw(); });
    chips("pk", (resin ? ["MSLA"] : ["CoreXY", "Bedslinger", "Altro"]).map((k) => [k, t(k)]), f.kin, (x) => (f.kin = x));
    chips("pe", ["Aperta", "Chiusa", "Chiusa, camera riscaldata"].map((k) => [k, t(k)]), f.enc, (x) => (f.enc = x));
    $("pmat").innerHTML = all.map((x) => `<label class="chip"><input type="checkbox" value="${esc(x)}" ${f.mats.has(x) ? "checked" : ""}> ${T(x)}</label>`).join("");
    $("pmat").querySelectorAll("input").forEach((c) => (c.onchange = () => (c.checked ? f.mats.add(c.value) : f.mats.delete(c.value))));
  };
  draw();
  $("go").onclick = async () => {
    const bx = parseDecimal($("px").value), by = parseDecimal($("py").value), bz = parseDecimal($("pz").value), brand = $("pb").value.trim(), model = $("pm").value.trim();
    const all = f.tech === "Resina" ? MATERIALS.RESIN : MATERIALS.FDM;
    const problem = !brand || !model ? t("Scrivi marca e modello.") : bx == null || by == null || bz == null ? t("Inserisci le tre misure del volume in mm.")
      : [bx, by, bz].some((x) => x <= 0 || x > 2000) ? t("Misure non valide (tra 1 e 2000 mm).") : !f.mats.size ? t("Scegli almeno un materiale.") : null;
    $("err").hidden = !problem; $("err").textContent = problem || "";
    if (problem) return;
    const resin = f.tech === "Resina";
    try {
      const { data, error } = await sb.from("printer_models").insert({ brand, model, technology: f.tech, kinematics: f.kin, build_x: bx, build_y: by, build_z: bz,
        est_flow_mm3s: resin ? null : f.kin === "CoreXY" ? 7 : 5, est_z_speed_mm_h: resin ? 40 : null, enclosure: f.enc, materials: all.filter((x) => f.mats.has(x)),
        description: $("pd").value.trim(), custom: true, status: "pending", created_by: myId() }).select().single();
      if (error) throw error;
      printerDetails(data, null);
    } catch (e) { $("err").hidden = false; $("err").textContent = errText(e); }
  };
}
function printerDetails(model, ex) {
  setTitle(ex ? t("Modifica stampante") : t("Dettagli e prezzi"));
  const v = view();
  const resin = model.technology === "Resina";
  const all = model.materials?.length ? model.materials : resin ? MATERIALS.RESIN : MATERIALS.FDM;
  const oldPhoto = ex && !ex.photo_blocked && ex.photo_path ? ex.photo_path : null;
  const f = { mats: new Set(ex?.materials || all), file: null, active: ex ? ex.active || ex.photo_blocked : true };
  const extraMats = (ex?.materials || []).filter((x) => !all.includes(x));
  v.innerHTML = `${backBar(ex ? t("Modifica stampante") : t("Dettagli e prezzi"), ex ? back : "#/maker/stampante/nuova")}<div class="narrow">
    <div class="row"><div class="avatar">🖨️</div><div><strong>${esc(model.brand + " " + model.model)}</strong><br><span class="small muted">${num(model.build_x, 0)} × ${num(model.build_y, 0)} × ${num(model.build_z, 0)} mm</span>
      ${model.status === "pending" ? " " + chip(T("Modello in attesa di verifica"), "warn") : ""}</div></div>
    <h2>${T("Foto della tua stampante")}</h2>
    ${ex?.photo_blocked ? `<div class="notice bad">${T("L'amministratore ha rimosso la foto di questa stampante")}${ex.moderation_note ? T(" (motivo: {0})", ex.moderation_note) : ""}${T(". Scegline una nuova per riattivarla.")}</div>` : ""}
    <div class="photo-frame" id="pf">${oldPhoto ? `<img src="${esc(photo(oldPhoto))}" alt="">` : `<span class="muted">${T("Nessuna foto")}</span>`}</div>
    <div class="row"><button class="btn ghost" id="ph">📷 ${oldPhoto ? T("Cambia foto") : T("Scegli una foto")}</button><button class="btn ghost" id="ph-keep" hidden>${T("Tieni la foto di prima")}</button></div>
    <p class="small muted">${T("Obbligatoria: una foto vera della tua stampante, scattata da te. Dà fiducia ai clienti. Potremo usarla, con il tuo nome, come foto di questo modello nel catalogo.")}</p>
    ${ex ? `<label class="check"><input type="checkbox" id="pa" ${f.active ? "checked" : ""}> <span><strong>${T("Disponibile")}</strong><br><span class="small muted" id="pa-l">${f.active ? T("Compare nel tuo profilo e nelle ricerche") : T("In pausa: non la vede nessuno")}</span></span></label>` : ""}
    <label for="pn">${T("Soprannome (facoltativo)")}</label><input id="pn" maxlength="40" placeholder="${T("Es. La Centauri")}" value="${esc(ex?.nickname || "")}">
    <h3>${T("Materiali che hai disponibili")}</h3><div class="row" id="pmat">${[...all, ...extraMats].map((x) => `<label class="chip"><input type="checkbox" value="${esc(x)}" ${f.mats.has(x) ? "checked" : ""}> ${T(x)}</label>`).join("")}</div>
    <label for="pc">${T("Colori disponibili")}</label><input id="pc" maxlength="120" placeholder="${T("Es. nero, bianco, rosso")}" value="${esc(ex?.colors || "")}">
    <h3>${T("Prezzi")}</h3><div class="row"><label class="grow">${T("€ per ora")}<input id="ph1" inputmode="decimal" value="${esc(ex ? num(ex.hourly_rate) : "1,50")}"></label>
      <label class="grow">${T("€ per grammo")}<input id="pg1" inputmode="decimal" value="${esc(ex ? num(ex.gram_rate, 3) : resin ? "0,060" : "0,025")}"></label></div>
    <p class="small muted">${T("Servono a calcolare i preventivi che vedono i clienti. Riferimento: elettricità e usura ≈ 0,30–1,50 €/h, filamento ≈ 0,02–0,04 €/g, resina ≈ 0,05–0,10 €/g.")} <a href="#/maker/tariffe">${T("Calcola le tue tariffe")}</a></p>
    <p class="bad" id="err" hidden></p><button class="btn wide" id="save">${ex ? T("Salva modifiche") : T("Aggiungi stampante")}</button></div>`;
  $("pmat").querySelectorAll("input").forEach((c) => (c.onchange = () => (c.checked ? f.mats.add(c.value) : f.mats.delete(c.value))));
  $("pa")?.addEventListener("change", (e) => { f.active = e.target.checked; $("pa-l").textContent = f.active ? t("Compare nel tuo profilo e nelle ricerche") : t("In pausa: non la vede nessuno"); });
  $("ph").onclick = async () => {
    const file = await pickFile("image/*"); if (!file) return;
    f.file = file; $("pf").innerHTML = `<img src="${URL.createObjectURL(file)}" alt="">`;
    if (oldPhoto) $("ph-keep").hidden = false;
  };
  $("ph-keep").onclick = () => { f.file = null; $("pf").innerHTML = `<img src="${esc(photo(oldPhoto))}" alt="">`; $("ph-keep").hidden = true; };
  $("save").onclick = async () => {
    const h = parseDecimal($("ph1").value), g = parseDecimal($("pg1").value);
    const problem = !f.file && !oldPhoto ? t("Aggiungi una foto della tua stampante: è obbligatoria.") : !f.mats.size ? t("Scegli almeno un materiale.")
      : h == null || h < 0 || h > 100 ? t("€ per ora non valido (tra 0 e 100).") : g == null || g < 0 || g > 5 ? t("€ per grammo non valido (tra 0 e 5).") : null;
    $("err").hidden = !problem; $("err").textContent = problem || "";
    if (problem) return;
    const b = $("save"); b.disabled = true; b.textContent = t("Salvo…");
    let uploaded = null;
    try {
      if (f.file) uploaded = await uploadPhoto(f.file, "");
      const mats = [...all.filter((x) => f.mats.has(x)), ...[...f.mats].filter((x) => !all.includes(x))];
      const row = { nickname: $("pn").value.trim(), materials: mats, colors: $("pc").value.trim(), photo_path: uploaded || oldPhoto, hourly_rate: h, gram_rate: g, active: f.active };
      if (!ex) await q(sb.from("maker_printers").insert({ maker_id: myId(), model_id: model.id, ...row }));
      else { await q(sb.from("maker_printers").update(row).eq("id", ex.id)); if (ex.photo_path && ex.photo_path !== row.photo_path) delPhoto(ex.photo_path); }
      await refreshMe().catch(() => {});
      toast(ex ? t("Modifiche salvate") : t("Stampante aggiunta"));
      location.hash = back;
    } catch (e) {
      if (uploaded) delPhoto(uploaded);
      $("err").hidden = false; $("err").textContent = errText(e); b.disabled = false; b.textContent = ex ? t("Salva modifiche") : t("Aggiungi stampante");
    }
  };
}

// ================================================================ Vetrina
const parseVariants = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 10).map((line) => {
  const m = line.match(/^(.*?)\s*\+\s*([0-9]+(?:[.,][0-9]{1,2})?)\s*€?$/);
  return m ? { name: m[1].trim().slice(0, 40), extra: parseDecimal(m[2]) || 0 } : { name: line.slice(0, 40), extra: 0 };
}).filter((x) => x.name);
const shopPhoto = async (file) => uploadPhoto(file, "", { maxSide: 1600 }).then((p) => p);
export async function shopEdit() {
  if (await needMaker(t("La mia vetrina"))) return;
  setTitle(t("La mia vetrina"));
  const v = view();
  v.innerHTML = backBar(t("La mia vetrina"), back) + loading();
  const [items, stats] = await Promise.all([
    q(sb.from("shop_items").select("*").eq("maker_id", myId()).order("created_at", { ascending: false })).catch(() => []),
    rpcOr("my_shop_stats", {}, []),
  ]);
  const st = Object.fromEntries(stats.map((x) => [x.item_id, x]));
  v.innerHTML = `${backBar(t("La mia vetrina"), back, `<button class="btn small" id="add">${T("Aggiungi")}</button>`)}
    ${items.length ? `<div class="list">${items.map((it) => `<button class="mrow" data-it="${esc(it.id)}">${it.photo_path ? `<img class="avatar" style="border-radius:8px" src="${esc(photo(it.photo_path))}" alt="">` : `<span class="mrow-ico">📦</span>`}
      <span class="grow" style="text-align:left"><strong translate="no">${esc(it.title)}</strong><br><span class="small">${euro(it.price)} · ${esc(t(it.material || ""))}</span>
      ${st[it.id] ? `<br><span class="small muted">${T("{0} visite · {1} ordini", st[it.id].views, st[it.id].orders)}</span>` : ""}</span>${it.active ? "" : chip(T("In pausa"))}</button>`).join("")}</div>`
      : empty("🏪", t("Vetrina vuota"), t("Aggiungi gli oggetti che stampi spesso, con foto e prezzo: compaiono nel tuo profilo e nella ricerca per oggetto."), `<button class="btn" id="add2">${T("Aggiungi un oggetto")}</button>`)}`;
  const blank = () => ({ id: crypto.randomUUID(), maker_id: myId(), title: "", description: "", price: 0, material: "PLA", photo_path: null, active: true, bundle_items: "", variants: [], photos: [], _new: true });
  [$("add"), $("add2")].forEach((b) => b && (b.onclick = () => itemDialog(blank())));
  v.querySelectorAll("[data-it]").forEach((b) => (b.onclick = () => itemDialog(items.find((x) => x.id === b.dataset.it))));
  // "Metti in vetrina" dalla richiesta consegnata
  const da = new URLSearchParams(location.hash.split("?")[1] || "").get("da");
  if (da) {
    history.replaceState(null, "", "#/maker/vetrina");
    try {
      const [d, ex] = await Promise.all([rpc("request_detail", { p_id: da }), rpc("request_extras", { p_id: da })]);
      if (!ex?.final_photo_path) throw new Error("PP: " + t("Non riesco a leggere la foto."));
      toast(t("Preparo l'oggetto…"));
      const { data: blob, error } = await sb.storage.from("request-files").download(ex.final_photo_path);
      if (error) throw error;
      const path = await uploadPhoto(new File([blob], "pezzo.jpg", { type: blob.type || "image/jpeg" }), "");
      const unit = (d.offer_price ?? d.est_total ?? 0) / Math.max(1, d.quantity || 1);
      itemDialog({ ...blank(), title: (d.file_name || "").replace(/\.[^.]+$/, "").replace(/_/g, " ").slice(0, 80), price: Math.round(unit * 100) / 100, material: d.material || "PLA", photo_path: path });
    } catch (e) { toast(errText(e)); }
  }
}
function itemDialog(it) {
  const f = { photo: it.photo_path, photos: [...(it.photos || [])], material: it.material || "PLA" };
  const dl = dialog(`<h2>${it._new ? T("Nuovo oggetto") : T("Modifica oggetto")}</h2>
    <button class="photo-frame" id="ip">${f.photo ? `<img src="${esc(photo(f.photo))}" alt="">` : T("Tocca per aggiungere una foto")}</button>
    <div class="row" id="ix"></div>
    ${f.photo ? `<button class="btn ghost small" id="iai">✨ ${T("Scrivi titolo e descrizione dalla foto")}</button>` : ""}
    <label for="it">${T("Nome dell'oggetto")}</label><input id="it" maxlength="80" value="${esc(it.title)}">
    <label for="id">${T("Descrizione (misure, colori…)")}</label><textarea id="id" maxlength="600" rows="3">${esc(it.description || "")}</textarea>
    <label for="ipr">${T("Prezzo (€)")}</label><input id="ipr" inputmode="decimal" maxlength="8" value="${it.price > 0 ? esc(num(it.price)) : ""}">
    <label>${T("Materiale")}</label><select id="im">${MATERIALS.ALL.map((m) => `<option value="${esc(m)}" ${m === f.material ? "selected" : ""}>${T(m)}</option>`).join("")}</select>
    <label for="iv">${T("Varianti (una per riga, es. \"Rosso +2\")")}</label><textarea id="iv" rows="2" maxlength="400">${esc((it.variants || []).map((x) => (x.extra > 0 ? `${x.name} +${num(x.extra)}` : x.name)).join("\n"))}</textarea>
    <label for="ib">${T("Pacchetto: cosa contiene (facoltativo)")}</label><input id="ib" maxlength="400" value="${esc(it.bundle_items || "")}">
    <label class="check"><input type="checkbox" id="ia" ${it.active ? "checked" : ""}> ${T("Visibile ai clienti")}</label>
    <div class="row end">${it._new ? "" : `<button class="btn ghost bad" data-del>${T("Elimina")}</button>`}<span class="grow"></span><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`, { wide: true });
  const drawExtra = () => {
    dl.querySelector("#ix").innerHTML = f.photos.map((p, i) => `<span class="ph-mini"><img src="${esc(photo(p))}" alt=""><button data-rx="${i}" aria-label="${T("Togli")}">✕</button></span>`).join("") + (f.photos.length < 3 && f.photo ? `<button class="btn ghost small" id="iadd">+ ${T("Altra foto")}</button>` : "");
    dl.querySelectorAll("[data-rx]").forEach((b) => (b.onclick = () => { f.photos.splice(+b.dataset.rx, 1); drawExtra(); }));
    dl.querySelector("#iadd")?.addEventListener("click", async () => { const file = await pickFile("image/*"); if (!file) return; try { f.photos.push(await shopPhoto(file)); drawExtra(); } catch (e) { toast(errText(e)); } });
  };
  drawExtra();
  dl.querySelector("#ip").onclick = async () => {
    const file = await pickFile("image/*"); if (!file) return;
    dl.querySelector("#ip").textContent = t("Carico la foto…");
    try { f.photo = await shopPhoto(file); dl.querySelector("#ip").innerHTML = `<img src="${esc(photo(f.photo))}" alt="">`; drawExtra(); } catch (e) { toast(errText(e)); }
  };
  dl.querySelector("#iai")?.addEventListener("click", async (ev) => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = t("Guardo la foto…");
    try {
      const r = await aiAssist("describe", { photo_path: f.photo });
      dl.querySelector("#it").value = (r.title || "").slice(0, 80); dl.querySelector("#id").value = (r.description || "").slice(0, 600);
      if (MATERIALS.ALL.includes(r.material)) dl.querySelector("#im").value = r.material;
      toast(t("Testo scritto dall'AI: controllalo e correggilo se serve."));
    } catch (e) { toast(errText(e)); } finally { b.disabled = false; b.textContent = "✨ " + t("Scrivi titolo e descrizione dalla foto"); }
  });
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-del]")?.addEventListener("click", async () => { try { await q(sb.from("shop_items").delete().eq("id", it.id)); dl.close(); toast(t("Vetrina aggiornata")); shopEdit(); } catch (e) { toast(errText(e)); } });
  dl.querySelector("[data-ok]").onclick = async () => {
    const title = dl.querySelector("#it").value.trim(), price = parseDecimal(dl.querySelector("#ipr").value);
    if (title.length < 2) return toast(t("Nome dell'oggetto"));
    if (!(price > 0)) return toast(t("Scrivi un prezzo valido, es. 12,50."));
    try {
      await q(sb.from("shop_items").upsert({ id: it.id, maker_id: myId(), title, description: dl.querySelector("#id").value.trim(), price, material: dl.querySelector("#im").value,
        photo_path: f.photo, active: dl.querySelector("#ia").checked, bundle_items: dl.querySelector("#ib").value.trim(), variants: parseVariants(dl.querySelector("#iv").value), photos: f.photos }));
      dl.close(); toast(t("Vetrina aggiornata")); shopEdit();
    } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ Magazzino (bobine) e inventario (colori)
export async function spools() {
  if (await needMaker(t("Magazzino filamenti"))) return;
  setTitle(t("Magazzino filamenti"));
  const v = view();
  const list = await q(sb.from("filament_spools").select("*")).catch(() => []);
  list.sort((a, b) => label(a).toLowerCase().localeCompare(label(b).toLowerCase()));
  v.innerHTML = `${backBar(t("Magazzino filamenti"), back)}<div class="narrow">
    <p class="muted">${T("Segna le tue bobine: quando un lavoro della lavagna è pronto, i grammi si scalano da soli e ti avvisiamo quando una sta finendo.")}</p>
    <button class="btn wide" id="add">+ ${T("Aggiungi una bobina")}</button>
    <button class="btn ghost wide" id="scan" style="margin-top:8px">📷 ${T("Scansiona il codice della bobina")}</button>
    <div class="list" style="margin-top:12px">${list.map((s) => `<button class="card spool" data-s="${esc(s.id)}"><div class="row"><strong class="grow">🧵 ${esc(label(s))}</strong>${s.remaining_g < s.low_g ? chip(T("Sta finendo"), "bad") : ""}</div>
      <progress max="${Math.max(1, s.total_g)}" value="${s.remaining_g}"></progress><span class="small muted">${T("{0} g su {1} g · {2} €/kg", s.remaining_g, s.total_g, num(s.total_g > 0 ? s.price_eur * 1000 / s.total_g : 0))}</span></button>`).join("")}</div>
    <p class="small"><a href="#/maker/inventario">${T("Inventario filamento")}</a></p></div>`;
  $("add").onclick = () => spoolDialog(null);
  $("scan").onclick = () => scanDialog();   // 126
  v.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => spoolDialog(list.find((x) => x.id === b.dataset.s))));
}
const label = (s) => [s.material, s.color, s.brand].filter((x) => x && String(x).trim()).join(" ");
function spoolDialog(s) {
  const dl = dialog(`<h2>${s?.id ? T("Bobina") : T("Nuova bobina")}</h2>
    <label>${T("Materiale")}</label><select id="sm">${(s?.material && !MATERIALS.ALL.includes(s.material) ? [s.material, ...MATERIALS.ALL] : MATERIALS.ALL).map((x) => `<option value="${esc(x)}" ${x === (s?.material || "PLA") ? "selected" : ""}>${T(x)}</option>`).join("")}</select>
    <label for="sc">${T("Colore")}</label><input id="sc" maxlength="30" value="${esc(s?.color || "")}">
    <label for="sb">${T("Marca (facoltativa)")}</label><input id="sb" maxlength="40" value="${esc(s?.brand || "")}">
    <div class="row"><label class="grow">${T("Peso (g)")}<input id="st" type="number" min="1" value="${s?.total_g ?? 1000}"></label><label class="grow">${T("Restanti (g)")}<input id="sr" type="number" min="0" value="${s?.remaining_g ?? 1000}"></label></div>
    <label for="sp">${T("Prezzo (€)")}</label><input id="sp" inputmode="decimal" value="${esc(num(s?.price_eur ?? 20))}">
    ${s?.barcode ? `<p class="small muted">🏷️ ${T("Codice: {0}", esc(s.barcode))}</p>` : ""}
    <div class="row end">${s?.id ? `<button class="btn ghost bad" data-del>${T("Elimina")}</button>` : ""}<span class="grow"></span><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-del]")?.addEventListener("click", async () => { try { await q(sb.from("filament_spools").delete().eq("id", s.id)); dl.close(); spools(); } catch (e) { toast(errText(e)); } });
  dl.querySelector("[data-ok]").onclick = async () => {
    const tg = Math.max(1, Math.round(+dl.querySelector("#st").value || 1000));
    const w = { material: dl.querySelector("#sm").value, color: dl.querySelector("#sc").value.trim(), brand: dl.querySelector("#sb").value.trim(), total_g: tg,
      remaining_g: Math.min(tg, Math.max(0, Math.round(+dl.querySelector("#sr").value || 0))), price_eur: parseDecimal(dl.querySelector("#sp").value) ?? 20, low_g: s?.low_g ?? 150, ...(s?.barcode ? { barcode: s.barcode } : {}) };
    try { if (s?.id) await q(sb.from("filament_spools").update(w).eq("id", s.id)); else await q(sb.from("filament_spools").insert(w)); dl.close(); spools(); } catch (e) { toast(errText(e)); }
  };
}
export async function filamentStock() {
  if (await needMaker(t("Inventario filamento"))) return;
  setTitle(t("Inventario filamento"));
  const v = view();
  const list = (await q(sb.from("filament_stock").select("*").eq("maker_id", myId())).catch(() => [])).sort((a, b) => a.material.localeCompare(b.material) || a.color.localeCompare(b.color));
  let mat = "PLA";
  v.innerHTML = `${backBar(t("Inventario filamento"), back)}<div class="narrow"><p class="muted">${T("I clienti vedono nel tuo profilo i colori che hai. Sotto i 200 g ti avvisiamo.")}</p>
    <div class="list">${list.map((f) => `<div class="mrow"><span class="grow"><strong>${esc(t(f.material))} · <span translate="no">${esc(f.color)}</span></strong><br><span class="small ${f.grams < 200 ? "bad" : "muted"}">${T("{0} g", f.grams)}${f.grams < 200 ? " ⚠️ " + T("sta per finire") + ` · <a target="_blank" rel="noopener" href="https://www.amazon.it/s?k=${encodeURIComponent("filamento " + f.material + " " + f.color + " 1kg 1.75")}">🛒 ${T("Ordina")}</a>` : ""}</span></span>
      <button class="btn ghost small" data-g="${esc(f.id)}|-100">−100 g</button><button class="btn ghost small" data-g="${esc(f.id)}|1000">+1 kg</button><button class="btn ghost small" data-d="${esc(f.id)}" aria-label="${T("Elimina")}">✕</button></div>`).join("")}</div>
    <h2>${T("Aggiungi una bobina")}</h2><div class="row">${MATERIALS.ALL.map((m) => `<label class="chip"><input type="radio" name="fm" value="${esc(m)}" ${m === mat ? "checked" : ""}> ${T(m)}</label>`).join("")}</div>
    <label for="fc">${T("Colore (es. Nero)")}</label><input id="fc" maxlength="30"><button class="btn wide" id="fadd">${T("Aggiungi (1 kg)")}</button></div>`;
  v.querySelectorAll("input[name=fm]").forEach((r) => (r.onchange = () => (mat = r.value)));
  v.querySelectorAll("[data-g]").forEach((b) => (b.onclick = async () => { const [id, d] = b.dataset.g.split("|"), f = list.find((x) => x.id === id); try { await q(sb.from("filament_stock").update({ grams: Math.min(100000, Math.max(0, f.grams + +d)) }).eq("id", id)); filamentStock(); } catch (e) { toast(errText(e)); } }));
  v.querySelectorAll("[data-d]").forEach((b) => (b.onclick = async () => { try { await q(sb.from("filament_stock").delete().eq("id", b.dataset.d)); filamentStock(); } catch (e) { toast(errText(e)); } }));
  $("fadd").onclick = async () => { const c = $("fc").value.trim(); if (!c) return; try { await q(sb.from("filament_stock").insert({ material: mat, color: c, grams: 1000 })); filamentStock(); } catch (e) { toast(errText(e)); } };
}

// ================================================================ Tariffe
export async function rates() {
  if (await needMaker(t("Calcola le tue tariffe"))) return;
  setTitle(t("Calcola le tue tariffe"));
  const v = view();
  const fields = [["spool", "Prezzo del filamento (€/kg)", "20"], ["kwh", "Prezzo della corrente (€/kWh)", "0,30"], ["watts", "Consumo della stampante (W)", "150"], ["price", "Costo della stampante (€)", "400"], ["life", "Ore di vita previste", "3000"]];
  let margin = 30;
  v.innerHTML = `${backBar(t("Calcola le tue tariffe"), back)}<div class="narrow">${fields.map(([k, l, d]) => `<label for="r-${k}">${T(l)}</label><input id="r-${k}" inputmode="decimal" maxlength="8" value="${d}">`).join("")}
    <h3>${T("Guadagno")}</h3><div class="row">${[10, 20, 30, 50, 80].map((m) => `<label class="chip"><input type="radio" name="mg" value="${m}" ${m === margin ? "checked" : ""}> +${m}%</label>`).join("")}</div><div id="res"></div></div>`;
  const calc = () => {
    const [s, k, w, p, l] = fields.map(([key]) => parseDecimal($("r-" + key).value));
    const ok = [s, k, w, p, l].every((x) => x != null) && l > 0;
    if (!ok) { $("res").innerHTML = ""; return; }
    const energy = (w / 1000) * k, wear = p / l, hourly = (energy + wear + 0.5) * (1 + margin / 100), gram = (s / 1000) * 1.1 * (1 + margin / 100);
    $("res").innerHTML = `<div class="card"><h3>${T("Tariffe consigliate")}</h3><p class="big">${T("{0} € all'ora di stampa", num(hourly))}</p><p class="big">${T("{0} € al grammo", num(gram, 3))}</p>
      <p class="small muted">${T("Corrente {0} €/h · usura {1} €/h · manutenzione 0,50 €/h · scarti +10%", num(energy), num(wear))}</p></div>
      <button class="btn wide" id="apply">${T("Applica a tutte le mie stampanti")}</button>`;
    $("apply").onclick = async (ev) => { const n = await act(ev.currentTarget, () => rpc("maker_rates_apply", { p_hourly: Math.round(hourly * 100) / 100, p_gram: Math.round(gram * 1000) / 1000 })); if (n !== undefined) toast(t("Tariffe applicate a {0} stampanti", n ?? 0)); };
  };
  fields.forEach(([k]) => $("r-" + k).addEventListener("input", calc));
  v.querySelectorAll("input[name=mg]").forEach((r) => (r.onchange = () => { margin = +r.value; calc(); }));
  calc();
}

export * from "./maker2.js";

// ---------------------------------------------------------------------------
// 123 · Promemoria di manutenzione delle stampanti (come MaintenanceScreen dell'app)
// ---------------------------------------------------------------------------
export async function maintenance() {
  if (await needMaker(t("Manutenzione stampanti"))) return;
  setTitle(t("Manutenzione stampanti"));
  const v = view();
  let d;
  try { d = await rpc("maintenance_overview"); } catch (e) { v.innerHTML = `${backBar(t("Manutenzione stampanti"), back)}<p class="center">${esc(errText(e))}</p>`; return; }
  const printers = d?.printers || [], tasks = d?.tasks || [];
  const due = tasks.filter((x) => x.due).length;
  const row = (x) => `<div class="maint-row${x.due ? " due" : ""}"><div class="row"><strong class="grow">${esc(t(x.task))}</strong>${x.due ? chip(T("Da fare"), "bad") : ""}</div>
    <progress max="1" value="${Math.min(1, +x.pct || 0)}"></progress>
    <span class="small muted">${[x.every_jobs != null ? T("{0} lavori su {1}", x.jobs_since, x.every_jobs) : "", x.every_days != null ? T("{0} giorni su {1}", x.days_since, x.every_days) : ""].filter(Boolean).join(" · ")}</span>
    <div class="row"><button class="btn ${x.due ? "" : "ghost "}small" data-done="${esc(x.id)}">${T("Fatto")}</button><button class="btn ghost small" data-edit="${esc(x.id)}">${T("Modifica")}</button></div></div>`;
  v.innerHTML = `${backBar(t("Manutenzione stampanti"), back)}<div class="narrow">
    <p class="muted">${T("Segna cosa fare e ogni quanto: contiamo i lavori finiti su ogni stampante e ti avvisiamo quando è ora.")}</p>
    ${due ? `<p class="bad"><strong>🔧 ${T("Da fare adesso: {0}", due)}</strong></p>` : ""}
    ${printers.length ? printers.map((p) => {
      const mine = tasks.filter((x) => x.printer_id === p.id);
      return `<div class="card maint"><h3>🖨️ ${esc(p.name)}</h3>
        ${mine.length ? mine.map(row).join("") : `<p>${T("Nessuna attività per questa stampante.")}</p><button class="btn small" data-def="${esc(p.id)}">${T("Aggiungi le attività consigliate")}</button>`}
        <p><button class="btn ghost small" data-add="${esc(p.id)}">+ ${T("Aggiungi attività")}</button></p></div>`;
    }).join("") : empty("🔧", t("Nessuna stampante"), t("Aggiungi prima una stampante nel tuo profilo maker."))}</div>`;
  const go = async (b, fn, ok) => { b.disabled = true; try { await fn(); if (ok) toast(ok); maintenance(); } catch (e) { toast(errText(e)); b.disabled = false; } };
  v.querySelectorAll("[data-def]").forEach((b) => (b.onclick = () => go(b, () => rpc("maintenance_add_defaults", { p_printer: b.dataset.def }), t("Attività aggiunte"))));
  v.querySelectorAll("[data-done]").forEach((b) => (b.onclick = () => go(b, () => rpc("maintenance_done", { p_id: b.dataset.done }), t("Fatto: il conto riparte da adesso"))));
  v.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => maintDialog(printers.find((p) => p.id === b.dataset.add), null)));
  v.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => { const x = tasks.find((y) => y.id === b.dataset.edit); maintDialog(printers.find((p) => p.id === x.printer_id), x); }));
}

function maintDialog(p, x) {
  const dl = dialog(`<h2>${x ? T("Modifica attività") : T("Nuova attività")}</h2><p class="small muted">${esc(p?.name || "")}</p>
    <label for="mt">${T("Cosa va fatto")}</label><input id="mt" maxlength="60" value="${esc(x ? t(x.task) : "")}">
    <div class="row"><label class="grow">${T("Ogni … lavori")}<input id="mj" type="number" min="1" max="1000" value="${x?.every_jobs ?? ""}"></label>
      <label class="grow">${T("Ogni … giorni")}<input id="md" type="number" min="1" max="730" value="${x?.every_days ?? ""}"></label></div>
    <p class="small muted">${T("Basta uno dei due: vale quello che arriva prima.")}</p><p class="bad small" id="merr" hidden></p>
    <div class="row end">${x ? `<button class="btn ghost bad" data-del>${T("Elimina attività")}</button>` : ""}<span class="grow"></span><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Salva")}</button></div>`);
  const err = (m) => { const e = dl.querySelector("#merr"); e.hidden = false; e.textContent = m; };
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-del]")?.addEventListener("click", async () => { try { await rpc("maintenance_delete", { p_id: x.id }); dl.close(); toast(t("Attività eliminata")); maintenance(); } catch (e) { err(errText(e)); } });
  dl.querySelector("[data-ok]").onclick = async () => {
    const task = dl.querySelector("#mt").value.trim(), j = Math.round(+dl.querySelector("#mj").value) || null, g = Math.round(+dl.querySelector("#md").value) || null;
    if (!task) return err(t("Scrivi cosa va fatto."));
    if (!(j > 0) && !(g > 0)) return err(t("Scegli ogni quanti lavori o ogni quanti giorni."));
    try {
      await rpc("maintenance_save", { p_id: x?.id ?? null, p_printer: p.id, p_task: task, p_every_jobs: j > 0 ? j : null, p_every_days: g > 0 ? g : null });
      dl.close(); toast(t("Salvato")); maintenance();
    } catch (e) { err(errText(e)); }
  };
}

// ---------------------------------------------------------------------------
// 126 · Codice a barre delle bobine (come BobineUi.kt dell'app)
// ---------------------------------------------------------------------------
async function readBarcode(file) {
  if (!("BarcodeDetector" in window)) return { unsupported: true };
  try {
    const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code", "data_matrix"] });
    const bmp = await createImageBitmap(file);
    const found = await det.detect(bmp);
    const raw = found?.[0]?.rawValue || "";
    const code = raw.trim().replace(/[^A-Za-z0-9 ._/+-]/g, "").slice(0, 64);
    return { code: code.length >= 4 ? code : null };
  } catch (_) { return { code: null }; }
}
const fromLookup = (r) => {
  const m = r.mine?.[0], c = r.catalog;
  if (m) return { ...m, id: null, remaining_g: m.total_g };
  if (c) return { material: c.material, color: c.color, brand: c.brand, total_g: c.total_g, remaining_g: c.total_g, barcode: r.code };
  return { material: "PLA", barcode: r.code };
};
function scanDialog() {
  const dl = dialog(`<h2>${T("Codice della bobina")}</h2>
    <p class="small">${T("Fotografa il codice a barre sulla scatola o sull'etichetta: ritroviamo la bobina o compiliamo i dati per te.")}</p>
    <label class="btn ghost wide file-btn">📷 ${T("Scatta o scegli una foto")}<input type="file" id="bc-f" accept="image/*" capture="environment" hidden></label>
    <label for="bc-c">${T("…oppure scrivi il codice")}</label><input id="bc-c" maxlength="64" inputmode="numeric" autocomplete="off">
    <p class="bad small" id="bc-err" hidden></p>
    <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Cerca")}</button></div>`);
  const err = (m) => { const e = dl.querySelector("#bc-err"); e.hidden = !m; e.textContent = m || ""; };
  const go = async (code) => {
    if (!code || code.trim().length < 4) return err(t("Scrivi almeno 4 caratteri del codice."));
    try {
      const r = await rpc("spool_lookup", { p_code: code.trim() });
      dl.close();
      if (r.mine?.length) return scanChoice(r);
      if (r.catalog) toast(t("Dati dal catalogo dei maker: controllali prima di salvare"));
      spoolDialog(fromLookup(r));
    } catch (e) { err(errText(e)); }
  };
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-ok]").onclick = () => go(dl.querySelector("#bc-c").value);
  dl.querySelector("#bc-f").onchange = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    err(""); const r = await readBarcode(f);
    if (r.unsupported) return err(t("Questo browser non legge i codici dalle foto: scrivi il codice a mano (o usa l'app)."));
    if (!r.code) return err(t("Non trovo un codice nella foto: avvicinati, mettilo dritto e con buona luce, oppure scrivi il codice a mano."));
    dl.querySelector("#bc-c").value = r.code; go(r.code);
  };
}
function scanChoice(r) {
  const dl = dialog(`<h2>${T("Bobine con questo codice: {0}", r.mine.length)}</h2>
    <p class="small">${T("Tocca quella da aggiornare (per esempio dopo averla pesata):")}</p>
    <div class="list">${r.mine.map((s) => `<button class="card spool" data-e="${esc(s.id)}">🧵 ${esc(label(s))} · ${T("{0} g su {1} g", s.remaining_g, s.total_g)}</button>`).join("")}</div>
    <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-new>+ ${T("Aggiungi una nuova uguale")}</button></div>`);
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("[data-new]").onclick = () => { dl.close(); spoolDialog(fromLookup(r)); };
  dl.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => { dl.close(); spoolDialog(r.mine.find((x) => x.id === b.dataset.e)); }));
}

// 127 · 36: stampa venuta male? (la pagina sta in aiphoto.js)
export async function defectHelp() { (await import("../aiphoto.js")).defectHelpPage(); }

// 129 · 55: assistente vocale (la pagina sta in aiphoto.js)
export async function voiceAssistant() { (await import("../aiphoto.js")).voicePage(); }
