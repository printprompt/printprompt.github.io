// PrintPrompt web — 112 · Account: Profilo, accesso, password, sicurezza, impostazioni.
// Stesse funzioni del database usate dall'app (ProfileScreen, AuthScreen, SecurityUi, SettingsScreen…).
import {
  sb, state, t, T, esc, u, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, myEmail, refreshMe, setTitle, backBar, empty,
  loading, item, chip, confirmBox, formBox, dialog, wire, act, avatar, photo, fmtDay, fmtTime, fmtWhen, fmtDateTime, euro, num,
  requireAccount, BOOT, every, saveBlob, share, statusText, parseDecimal, hasRoute, locale,
  captcha,
} from "../core.js";
import { LANGS, lang } from "../i18n.js";
import { isIOS, oauthLogin } from "../native.js";
import { APPLE_LOGIN } from "../config.js";

const flags = async () => (state.flags ??= Object.fromEntries((await rpcOr("app_flags_get", {}, [])).map((f) => [f.key, f])));
const flagOn = async (k) => { const f = (await flags())[k]; return f ? f.enabled !== false : true; };

// ================================================================ Profilo
export async function profile() {
  setTitle(t("Profilo"));
  const v = view();
  if (isGuest()) {
    v.innerHTML = `<h1>${T("Profilo")}</h1>
      <div class="card"><h2>${T("Stai provando PrintPrompt senza account")}</h2>
      <p>${T("Puoi guardare la mappa, i maker e i prezzi. Con un account gratuito puoi anche:")}</p>
      <ul><li>${T("chiedere una stampa e seguirla in chat")}</li><li>${T("creare modelli 3D con l'assistente AI")}</li>
      <li>${T("salvare i maker preferiti")}</li><li>${T("diventare maker con la tua stampante")}</li></ul>
      <div class="row"><a class="btn" href="#/accedi?mode=register">${T("Crea un account gratuito")}</a><a class="btn ghost" href="#/accedi">${T("Ho già un account")}</a></div></div>
      ${settingsLinks(false)}`;
    wireCommon(v);
    return;
  }
  v.innerHTML = loading();
  await refreshMe();
  const me = state.me || {}, m = state.maker;
  const [printers, loc, notices, myReqs, badges, availability, communityOn, apiOn] = await Promise.all([
    m ? q(sb.from("maker_printers").select("*,model:printer_models(*)").eq("maker_id", myId())).catch(() => []) : [],
    m ? sb.from("maker_locations").select("lat,lng").eq("maker_id", myId()).maybeSingle().then((r) => r.data) : null,
    rpcOr("my_notices", {}, []),
    rpcOr("my_requests", {}, []),
    rpcOr("my_badges", {}, []),
    m ? rpcOr("my_availability", {}, null) : null,
    flagOn("community"), flagOn("public_api"),
  ]);
  const completed = myReqs.filter((r) => r.role === "customer" && r.status === "completed");
  const shortcuts = [
    ["#/pagamenti", "💳", "Pagamenti"], ["#/richieste", "🧾", "Richieste"], ["#/aperte", "📣", "Richieste aperte"],
    m && ["#/maker/guadagni", "📊", "Guadagni"], m && ["#/maker/vetrina", "🏪", "Vetrina"], m && ["#/maker/lavagna", "🗂️", "Lavagna"],
    m && ["#/maker/agenda", "📅", "Agenda"], m && ["#/maker/magazzino", "📦", "Magazzino"], m && ["#/maker/manutenzione", "🔧", "Manutenzione"], m && ["#/maker/contabilita", "💶", "Contabilità"],
    m && ["#/maker/subappalti", "🤝", "Subappalti"], m && ["#/maker/guide", "❓", "Guide per maker"],
    ["#/classifica/citta", "⭐", "Classifica per città"], communityOn && ["#/community", "👥", "Community"],
    ["#/sicurezza", "🔒", "Sicurezza"], apiOn && ["#/maker/api", "🧩", "API per negozi"], m && ["#/maker/statistiche", "📈", "Statistiche"],
    ["#/desideri", "💗", "Desideri"], ["#/collezioni", "📁", "Collezioni"], ["#/gruppo", "👫", "Ordini di gruppo"], ["#/sfide", "🏆", "Sfide"],
    ["#/maker/team", "🧑‍🤝‍🧑", "Team"], ["#/ricerche", "🔎", "Ricerche salvate"], ["#/mie-stampe", "🧊", "Le mie stampe"],
    ["#/tutorial", "🎓", "Tutorial"], ["#/preferiti", "♥", "Preferiti"], ["#/oggetti-salvati", "🛍️", "Oggetti salvati"],
    ["#/modelli", "✨", "I miei modelli"], ["#/invita", "🎁", "Invita amici"], ["#/calcola", "🧮", "Calcola prezzo"], !isGuest() && ["#/difetti", "🩺", "Stampa venuta male?"], !isGuest() && ["#/assistente", "🎤", "Assistente vocale"], ["#/aiuto", "💡", "Guida"],
  ].filter(Boolean).filter(([h]) => hasRoute(h));
  const n = completed.length;
  const [level, next, perk] = n >= 15 ? ["Oro", null, "Commissione dimezzata e spedizione gratis"] : n >= 5 ? ["Argento", 15, "Spedizione gratis sopra i 30 €"] : ["Bronzo", 5, "Inizia a stampare per salire di livello"];
  const pickups = completed.filter((r) => r.delivery === "pickup").length;
  const BADGES = { first: ["🎉", "Prima stampa"], ten: ["🥈", "10 stampe"], fifty: ["🥇", "50 stampe"], reviewer: ["✍️", "Recensore"],
    photographer: ["📸", "Fotografo"], challenger: ["🏆", "In sfida"], veteran: ["⭐", "Da più di un anno"] };
  const steps = m ? [
    ["Crea il profilo maker", true, "#/maker/profilo"], ["Aggiungi una foto profilo", !!m.avatar_path, "#/maker/profilo"],
    ["Indica dove sei sulla mappa", !!loc, "#/maker/profilo"], ["Aggiungi una stampante con foto", printers.some((p) => p.active && p.photo_path), "#/maker/stampante/nuova"],
    ["Mettiti \"Disponibile ora\"", !!availability, ""],
  ] : [];
  const done = steps.filter((s) => s[1]).length;
  v.innerHTML = `
    <div class="row" style="margin:8px 0 14px">${avatar(m?.display_name || myEmail(), m?.avatar_path, true)}
      <div class="grow"><h1>${m ? u(m.display_name) : T("Il tuo account")}</h1><div class="muted">${u(myEmail())}</div></div>
      ${me.is_admin ? chip(T("Amministratore"), "dark") : ""}</div>
    ${me.suspended ? `<div class="notice bad">${T("Account sospeso: il tuo profilo maker non è visibile agli altri.")}${me.suspension_reason ? "<br>" + T("Motivo: {0}", me.suspension_reason) : ""}</div>` : ""}
    ${m ? `<div id="pushTop"></div>` : ""}
    <div class="shortcuts">${shortcuts.map(([h, i, l]) => `<a class="shortcut" href="${h}"><span>${i}</span>${T(l)}</a>`).join("")}</div>
    ${me.is_admin ? `<div class="card"><h2>${T("Amministratore")}</h2>
      ${me.admin_mfa === "none" ? `<p class="small">${T("Proteggi l'Admin con un codice")} · ${T("Consigliato: attiva il codice a due fattori in Sicurezza.")}</p>` : ""}
      <a class="btn" href="#/admin">${T("Apri il pannello admin")}</a></div>` : ""}
    <div class="card loyal"><div class="row"><h2 class="grow">${T("Livello {0}", t(level))}</h2><strong>${n === 1 ? T("1 stampa") : T("{0} stampe", n)}</strong></div>
      ${next ? `<progress max="${next}" value="${n}"></progress><p class="small">${T("Ancora {0} per il livello successivo", next - n)}</p>` : ""}
      <p class="small muted">${T(perk)} · ${T("vantaggi attivi con i pagamenti in app")}</p></div>
    ${badges?.length ? `<h2>${T("I tuoi badge")}</h2><div class="row">${badges.map((b) => BADGES[b] ? chip(`${BADGES[b][0]} ${T(BADGES[b][1])}`) : "").join("")}</div>` : ""}
    ${pickups ? `<div class="card"><strong>🌱 ${T("Circa {0} kg di CO₂ risparmiati", num(pickups * 0.5, 1))}</strong><p class="small muted">${T("Stima: {0} ritiri vicino a casa invece di un pacco spedito da lontano (circa 0,5 kg ciascuno).", pickups)}</p></div>` : ""}
    ${notices.map((x) => `<div class="card notice-card" data-notice="${esc(x.id)}"><div class="small muted">${T("Dall'amministratore · {0}", fmtDay(x.created_at))}</div>
      <h3>${esc(t(x.title))}</h3><p>${u(x.body)}</p><div class="row"><a class="btn ghost small" href="mailto:printprompt.app@gmail.com">${T("È un errore? Scrivici")}</a>
      <button class="btn small" data-act="noticeRead" data-id="${esc(x.id)}">${T("Ho capito")}</button></div></div>`).join("")}
    ${m ? `
      <div class="card"><div class="row"><span class="dot ${availability ? "on" : ""}"></span><div class="grow"><h2>${availability ? T("Disponibile ora") : T("Non disponibile")}</h2>
        <p class="small muted">${availability ? T("Fino alle {0}: compari in evidenza sulla mappa.", fmtTime(availability)) : T("Accendi quando puoi stampare subito: i clienti vicini ti trovano prima.")}</p></div>
        <label class="switch"><input type="checkbox" id="avail" ${availability ? "checked" : ""}><span></span></label></div>
        ${availability ? "" : `<div class="row">${[2, 4, 8, 12].map((h) => `<label class="chip"><input type="radio" name="ah" value="${h}" ${h === 4 ? "checked" : ""}> ${h} h</label>`).join("")}</div>`}</div>
      ${done < steps.length ? `<div class="card"><h2>${T("Diventa visibile: {0} di {1}", done, steps.length)}</h2><progress max="${steps.length}" value="${done}"></progress>
        <ul class="checklist">${steps.map(([l, ok, h]) => `<li class="${ok ? "ok" : ""}">${ok ? "✓" : "○"} ${h && !ok && hasRoute(h) ? `<a href="${h}">${T(l)}</a>` : T(l)}</li>`).join("")}</ul></div>` : ""}
      <div class="card"><div class="row"><h2 class="grow">${T("Profilo maker")}</h2>${chip(m.active ? T("Visibile") : T("Non visibile"), m.active ? "green" : "")}</div>
        <p class="muted">${u(m.city || t("Città non indicata"))}</p>
        <label class="row"><input type="checkbox" id="mactive" ${m.active ? "checked" : ""}> ${T("Disponibile per nuove richieste")}</label>
        <p class="small muted">${m.active ? T("Compari sulla mappa") : T("In pausa: nessuno ti trova")}</p>
        <div class="row">${hasRoute("#/maker/profilo") ? `<a class="btn ghost small" href="#/maker/profilo">${T("Modifica")}</a>` : ""}<a class="btn ghost small" href="#/m/${esc(myId())}">${T("Anteprima")}</a></div></div>
      <div class="row"><h2 class="grow">${T("Le mie stampanti")}</h2>${hasRoute("#/maker/stampante/nuova") ? `<a class="btn ghost small" href="#/maker/stampante/nuova">${T("Aggiungi")}</a>` : ""}</div>
      ${printers.some((p) => p.photo_blocked) ? `<div class="notice bad">${T("L'amministratore ha rimosso la foto di una tua stampante, che ora è in pausa. Tocca la matita sulla stampante segnata \"Foto rimossa\" e caricane una nuova per riattivarla.")}</div>`
        : printers.some((p) => !p.photo_path) ? `<div class="notice">${T("Ora ogni stampante deve avere la sua foto. Tocca la matita sulle stampanti segnate \"Manca la foto\" per aggiungerla.")}</div>` : ""}
      ${printers.length ? `<div class="list">${printers.map((p) => `<div class="maker">
        ${p.photo_path ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(p.photo_path))}" alt="">` : `<div class="avatar">🖨️</div>`}
        <div class="grow"><strong>${u(p.nickname || (p.model ? p.model.brand + " " + p.model.model : p.model_id))}</strong>
          <div class="small muted">${u((p.materials || []).join(", "))} · ${euro(p.hourly_rate)}/h · ${euro(p.gram_rate)}/g</div>
          <div class="row">${p.photo_blocked ? chip(T("Foto rimossa"), "bad") : !p.photo_path ? chip(T("Manca la foto"), "bad") : ""}${!p.active ? chip(T("In pausa")) : ""}
          ${!p.model || p.model.status === "pending" ? chip(T("Modello in verifica"), "warn") : p.model.status === "rejected" ? chip(T("Modello non approvato"), "bad") : ""}</div></div>
        ${hasRoute("#/maker/stampante/nuova") ? `<a class="btn ghost small" href="#/maker/stampante/${esc(p.id)}" aria-label="${T("Modifica")}">✏️</a>` : ""}
        <button class="btn ghost small" data-act="delPrinter" data-id="${esc(p.id)}" aria-label="${T("Rimuovi")}">🗑️</button></div>`).join("")}</div>`
        : empty("🖨️", t("Nessuna stampante"), t("Aggiungi almeno una stampante per comparire sulla mappa."), `${hasRoute("#/maker/stampante/nuova") ? `<a class="btn" href="#/maker/stampante/nuova">${T("Aggiungi stampante")}</a>` : ""}`)}`
    : `<div class="card become"><h2>${T("Hai una stampante 3D?")}</h2><p>${T("Diventa maker: compari sulla mappa e ricevi richieste di stampa dalle persone vicine. Decidi tu prezzi e disponibilità.")}</p>
        ${hasRoute("#/maker/profilo") ? `<a class="btn" href="#/maker/profilo">${T("Diventa maker")}</a>` : ""}</div>`}
    ${settingsLinks(true)}`;
  if (m) import("../push.js").then((p) => p.promptCard($("pushTop"))).catch(() => {});
  wireCommon(v);
  wire(v, {
    noticeRead: async (id, b) => { await act(b, () => rpc("notice_read", { p_id: id })); v.querySelector(`[data-notice="${CSS.escape(id)}"]`)?.remove(); },
    delPrinter: async (id) => {
      const p = printers.find((x) => x.id === id);
      if (!await confirmBox({ title: t("Rimuovere la stampante?"), text: t("Non comparirà più nel tuo profilo né sulla mappa. La foto verrà cancellata."), ok: t("Rimuovi"), danger: true })) return;
      try {
        await q(sb.from("maker_printers").delete().eq("id", id));
        if (p?.photo_path) await sb.storage.from("printer-photos").remove([p.photo_path]);
        toast(t("Stampante rimossa")); profile();
      } catch (e) { toast(errText(e)); }
    },
  });
  $("avail")?.addEventListener("change", async (e) => {
    const h = e.target.checked ? +(v.querySelector("input[name=ah]:checked")?.value || 4) : 0;
    try { await rpc("maker_set_available", { p_hours: h }); toast(h ? t("Sei disponibile: i clienti ti vedono in evidenza") : t("Non sei più disponibile")); profile(); }
    catch (err) { toast(errText(err)); e.target.checked = !e.target.checked; }
  });
  $("mactive")?.addEventListener("change", async (e) => {
    const on = e.target.checked;
    try { await q(sb.from("makers").update({ active: on }).eq("id", myId())); toast(on ? t("Sei di nuovo disponibile") : t("Profilo in pausa: non compari sulla mappa")); profile(); }
    catch (err) { toast(errText(err)); e.target.checked = !on; }
  });
}

function settingsLinks(account) {
  return `<div class="list menu">
    ${item("#/novita", "✨", t("Novità: carrello, strumenti 3D, regali e altro"))}
    ${item("#/legale", "⚖️", t("Legge e trasparenza: dati fiscali, commissioni, senza AI, recesso"))}
    ${item("#/altro", "🧰", t("Altre funzioni: email sugli ordini, Plus, promemoria, prelievi, spese, chiosco"))}
    ${account ? item("#/impostazioni", "⚙️", t("Impostazioni: non disturbare, sconti, offerte automatiche")) : ""}
    ${item("#/aiuto", "💡", t("Guida rapida: come funziona"))}
    ${item("#/materiali", "🧪", t("Guida ai materiali"))}
    <a class="mrow" href="#" data-act="lang"><span class="mrow-ico">🌐</span><span class="grow"><strong>${T("Lingua: {0}", LANGS[lang])}</strong></span><span class="muted">›</span></a>
    ${account ? item("#/preferiti", "♥", t("Maker preferiti")) + item("#/bloccati", "🚫", t("Utenti bloccati")) : ""}
    ${hasRoute("#/catalogo") ? item("#/catalogo", "🖨️", t("Catalogo stampanti")) : ""}
    ${account ? item("#/cambia-password", "🔑", t("Cambia password")) : ""}
    ${item("#/info", "ℹ️", t("Info, privacy e condizioni"))}
    ${account ? `<a class="mrow" href="#" data-act="exportData"><span class="mrow-ico">📦</span><span class="grow"><strong>${T("Scarica i miei dati")}</strong></span></a>` : ""}
    ${account ? `<a class="mrow" href="#" data-act="logout"><span class="mrow-ico">↩️</span><span class="grow"><strong>${T("Esci")}</strong></span></a>
      <a class="mrow bad" href="#" data-act="deleteAccount"><span class="mrow-ico">🗑️</span><span class="grow"><strong>${T("Elimina account")}</strong></span></a>` : ""}
  </div>`;
}
function wireCommon(v) {
  wire(v, {
    lang: () => {
      const d = dialog(`<h2>${T("Lingua dell'app")}</h2>${Object.entries(LANGS).map(([k, n]) => `<label class="check"><input type="radio" name="lg" value="${k}" ${k === lang ? "checked" : ""}> ${esc(n)}</label>`).join("")}
        <p class="small muted">${T("I messaggi scritti dalle persone (chat, recensioni) restano nella lingua in cui sono stati scritti.")}</p>
        <div class="row end"><button class="btn" data-ok>${T("Chiudi")}</button></div>`);
      d.querySelector("[data-ok]").onclick = () => {
        const val = d.querySelector("input[name=lg]:checked")?.value;
        d.close();
        if (val && val !== lang) { try { localStorage.setItem("pp_lang", val); } catch (_) {} location.reload(); }
      };
    },
    logout: async () => {
      if (!await confirmBox({ title: t("Uscire dall'account?"), text: t("Per rientrare ti serviranno email e password."), ok: t("Esci") })) return;
      await import("../push.js").then((p) => p.forget()).catch(() => {});
      await sb.auth.signOut().catch(() => {});
      await import("./extra51.js").then((x) => x.clearPrivateCaches()).catch(() => {});
      state.session = null; state.me = null; state.maker = undefined;
      location.hash = "#/"; location.reload();
    },
    deleteAccount: deleteAccount,
    // 79 · GDPR: tutti i miei dati in un file JSON
    exportData: async (_, b) => {
      const data = await act(b, () => rpc("my_data_export"));
      if (data === undefined) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = `printprompt-dati-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast(t("File scaricato: contiene tutti i tuoi dati su PrintPrompt."));
    },
  });
}

async function deleteAccount() {
  const r = await formBox({
    title: t("Eliminare l'account?"),
    text: t("Cancelliamo per sempre il tuo account, il profilo maker, le stampanti, le foto e la posizione. Non si può annullare."),
    fields: [{ id: "w", label: t("Scrivi {0} per confermare", t("ELIMINA")), required: true }],
    ok: t("Elimina per sempre"), danger: true,
    validate: (x) => (x.w.toUpperCase() === t("ELIMINA").toUpperCase() ? null : t("Scrivi {0} per confermare", t("ELIMINA"))),
  });
  if (!r) return;
  if (!(await import("./extra51.js").then((x) => x.reauth(t("Per eliminare l'account scrivi la tua password."))).catch(() => true))) return;
  toast(t("Elimino…"));
  try {
    const uid = myId();
    // prima i file (lo Storage non li cancella da solo), poi l'utente con tutti i dati
    const printers = await q(sb.from("maker_printers").select("photo_path").eq("maker_id", uid)).catch(() => []);
    const reqs = await q(sb.from("print_requests").select("file_path").eq("customer_id", uid)).catch(() => []);
    const del = async (bucket, paths) => { const list = paths.filter(Boolean); for (let i = 0; i < list.length; i += 100) await sb.storage.from(bucket).remove(list.slice(i, i + 100)).catch(() => {}); };
    await del("printer-photos", [...printers.map((p) => p.photo_path), state.maker?.avatar_path]);
    await del("request-files", reqs.map((x) => x.file_path));
    for (const bucket of ["printer-photos", "request-files", "slicer-files"]) {
      const { data } = await sb.storage.from(bucket).list(uid, { limit: 1000 });
      await del(bucket, (data || []).filter((f) => f.id).map((f) => `${uid}/${f.name}`));
    }
    await import("../push.js").then((p) => p.forget()).catch(() => {});
    await rpc("delete_my_account");
    await sb.auth.signOut().catch(() => {});
    toast(t("Account eliminato"));
    setTimeout(() => { location.hash = "#/"; location.reload(); }, 800);
  } catch (e) { toast(errText(e)); }
}

// ================================================================ Accesso
export async function login() {
  const params = new URLSearchParams(location.hash.split("?")[1] || "");
  const next = params.get("next") || "#/";
  if (!isGuest()) { location.hash = "#/profilo"; return; }
  let mode = params.get("mode") === "register" ? "register" : "login";
  setTitle(t("Accedi"));
  const render = () => {
    view().innerHTML = `<div class="card narrow">
      <h1>${mode === "login" ? T("Accedi") : T("Crea un account")}</h1>
      <p class="muted small">${T("Lo stesso account dell'app.")}</p>
      ${isIOS && !APPLE_LOGIN ? "" : `<button class="gbtn" id="g"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>${T("Continua con Google")}</span></button>`}
      ${isIOS && APPLE_LOGIN ? `<button class="gbtn" id="ap"><span aria-hidden="true" style="font-size:20px"></span><span>${T("Accedi con Apple")}</span></button>` : ""}
      ${mode === "login" && typeof sb.auth.signInWithPasskey === "function" ? `<button class="btn ghost wide" id="pk" type="button">🔑 ${T("Accedi con una passkey")}</button>` : ""}
      <form id="f">
        ${mode === "register" ? `<label for="n">${T("Nome")}</label><input id="n" type="text" required minlength="2" maxlength="60" autocomplete="name">` : ""}
        <label for="e">${T("Email")}</label><input id="e" type="email" required autocomplete="email">
        <label for="p">${T("Password")}</label><input id="p" type="password" required minlength="8" autocomplete="${mode === "login" ? "current-password" : "new-password"}">
        ${mode === "register" ? `<label class="check"><input type="checkbox" id="age14" required> ${T("Ho almeno 18 anni")}</label>` : ""}
        <p><button class="btn wide">${mode === "login" ? T("Accedi") : T("Registrati")}</button></p>
      </form>
      <p class="small"><a href="#" id="sw">${mode === "login" ? T("Non hai un account? Registrati") : T("Hai già un account? Accedi")}</a></p>
      ${mode === "login" ? `<p class="small"><a href="#/password">${T("Password dimenticata?")}</a></p>` : `<p class="small muted">${T("Registrandoti accetti condizioni e privacy.")} <a href="../${lang}/termini.html">${T("condizioni")}</a> · <a href="../${lang}/privacy.html">${T("privacy")}</a></p>`}
    </div>`;
    $("sw").onclick = (e) => { e.preventDefault(); mode = mode === "login" ? "register" : "login"; render(); };
    const oauth = async (provider) => {
      sessionStorage.setItem("pp_next", next);
      try { await oauthLogin(sb, provider, location.origin + location.pathname); } catch (error) { toast(errText(error)); }
    };
    $("g")?.addEventListener("click", () => oauth("google"));
    $("ap")?.addEventListener("click", () => oauth("apple"));
    // 16: accesso con passkey (impronta, volto o PIN del dispositivo)
    $("pk")?.addEventListener("click", async () => {
      try {
        const { error } = await sb.auth.signInWithPasskey();
        if (error) throw error;
        state.session = (await sb.auth.getSession()).data.session;
        await refreshMe();
        document.dispatchEvent(new CustomEvent("pp:auth"));
        location.hash = next;
      } catch (e) { toast(errText(e)); }
    });
    $("f").onsubmit = async (ev) => {
      ev.preventDefault();
      const email = $("e").value.trim(), password = $("p").value;
      const b = $("f").querySelector("button");
      b.disabled = true;
      try {
        if (mode === "login") {
          const { error } = await sb.auth.signInWithPassword({ email, password, options: { captchaToken: await captcha() } });
          if (error) {
            // Migliorie 53 (14): dopo 5 tentativi sbagliati in un'ora il titolare dell'account riceve un avviso
            if (/invalid login|credentials/i.test(error.message || "")) import("./extra53.js").then((x) => x.loginFailed(email)).catch(() => {});
            throw error;
          }
        } else {
          sessionStorage.setItem("pp_next", next);
          const { data, error } = await sb.auth.signUp({ email, password, options: { data: { display_name: $("n").value.trim(), age_18: true }, emailRedirectTo: location.origin + location.pathname, captchaToken: await captcha() } });
          if (error) throw error;
          if (!data.session) { toast(t("Ti abbiamo mandato un'email: conferma l'indirizzo e poi accedi.")); mode = "login"; return render(); }
        }
        state.session = (await sb.auth.getSession()).data.session;
        await refreshMe();
        document.dispatchEvent(new CustomEvent("pp:auth"));
        location.hash = next;
      } catch (e) { toast(errText(e)); b.disabled = false; }
    };
  };
  render();
}

// Password dimenticata: codice per email (come nell'app) oppure link che riporta qui
export async function forgotPassword() {
  setTitle(t("Password dimenticata"));
  const recovering = sessionStorage.getItem("pp_recovery") === "1" && !isGuest();
  let step = recovering ? "new" : "email", email = "";
  const render = () => {
    view().innerHTML = `<div class="card narrow">
      <h1>${step === "new" ? T("Nuova password") : T("Password dimenticata")}</h1>
      ${step === "email" ? `<p class="muted small">${T("Scrivi l'email del tuo account: ti mandiamo un codice per scegliere una nuova password.")}</p>
        <form id="f"><label for="e">${T("Email")}</label><input id="e" type="email" required autocomplete="email">
        <p><button class="btn wide">${T("Mandami il codice")}</button></p></form>`
      : step === "code" ? `<p class="muted small">${T("Abbiamo mandato un codice a {0}. Controlla anche la posta indesiderata.", email)}</p>
        <form id="f"><label for="c">${T("Codice dell'email")}</label><input id="c" type="text" inputmode="numeric" autocomplete="one-time-code" required minlength="6" maxlength="10">
        <label for="p">${T("Nuova password")}</label><input id="p" type="password" required minlength="8" autocomplete="new-password">
        <p><button class="btn wide">${T("Salva la nuova password")}</button></p></form>
        <p class="small"><a href="#" id="again">${T("Non è arrivato? Mandalo di nuovo")}</a></p>`
      : `<form id="f"><label for="p">${T("Nuova password")}</label><input id="p" type="password" required minlength="8" autocomplete="new-password">
        <p><button class="btn wide">${T("Salva la nuova password")}</button></p></form>`}
      <p class="small"><a href="#/accedi">${T("Torna all'accesso")}</a></p></div>`;
    const f = $("f");
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const b = f.querySelector("button"); b.disabled = true;
      try {
        if (step === "email") {
          email = $("e").value.trim();
          const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname, captchaToken: await captcha() });
          if (error) throw error;
          step = "code"; return render();
        }
        const password = $("p").value;
        if (step === "code") {
          const { error } = await sb.auth.verifyOtp({ email, token: $("c").value.trim(), type: "recovery" });
          if (error) throw new Error("PP: " + t("Codice non valido o scaduto: chiedine uno nuovo."));
        }
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        sessionStorage.removeItem("pp_recovery");
        state.session = (await sb.auth.getSession()).data.session;
        document.dispatchEvent(new CustomEvent("pp:auth"));
        toast(t("Password aggiornata"));
        location.hash = "#/";
      } catch (e) { toast(errText(e)); b.disabled = false; }
    };
    const again = $("again");
    if (again) again.onclick = async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname, captchaToken: await captcha() });
      toast(error ? errText(error) : t("Codice mandato di nuovo"));
    };
  };
  render();
}

/** Ritorno dall'accesso con Google o dal link di un'email: pulisce l'indirizzo e torna dove eri. */
export function finishAuthRedirect() {
  const qs = new URLSearchParams(BOOT.search);
  const raw = BOOT.hash.startsWith("#") && !BOOT.hash.startsWith("#/") ? BOOT.hash.slice(1) : "";
  const h = new URLSearchParams(raw);
  const err = qs.get("error_description") || h.get("error_description");
  if (!qs.has("code") && !qs.has("error") && !err && !h.has("access_token")) return;
  const next = sessionStorage.getItem("pp_next") || "#/";
  sessionStorage.removeItem("pp_next");
  const failed = err || isGuest();
  history.replaceState(null, "", location.pathname + (sessionStorage.getItem("pp_recovery") === "1" && !isGuest() ? "#/password" : failed ? "#/accedi" : next));
  if (failed) toast(err ? t("Accesso non riuscito: {0}", err) : t("Accesso non riuscito: riprova dallo stesso browser in cui l'hai iniziato."));
}

export async function changePassword() {
  if (requireAccount()) return;
  setTitle(t("Cambia password"));
  view().innerHTML = `${backBar(t("Cambia password"))}<div class="card narrow">
    <p class="muted">${T("Account: {0}", myEmail())}</p>
    <form id="f"><label for="p1">${T("Nuova password")}</label><input id="p1" type="password" minlength="8" required autocomplete="new-password">
    <p class="small muted">${T("Almeno 8 caratteri, con lettere e numeri")}</p>
    <label for="p2">${T("Ripeti la nuova password")}</label><input id="p2" type="password" minlength="8" required autocomplete="new-password">
    <p><button class="btn wide">${T("Salva nuova password")}</button></p></form></div>`;
  $("f").onsubmit = async (ev) => {
    ev.preventDefault();
    if ($("p1").value !== $("p2").value) return toast(t("Le due password non coincidono."));
    await act($("f").querySelector("button"), async () => { const { error } = await sb.auth.updateUser({ password: $("p1").value }); if (error) throw error; location.hash = "#/profilo"; }, t("Password aggiornata"));
  };
}

// ================================================================ Sicurezza
export async function security() {
  if (requireAccount()) return;
  setTitle(t("Sicurezza"));
  const v = view();
  v.innerHTML = backBar(t("Sicurezza")) + loading();
  await refreshMe();
  const [sessions, emailStatus, factors, aal, events] = await Promise.all([
    rpcOr("my_sessions", {}, []),
    state.maker ? rpcOr("maker_email_status", {}, null) : null,
    sb.auth.mfa.listFactors().then((r) => r.data?.totp || []).catch(() => []),
    sb.auth.mfa.getAuthenticatorAssuranceLevel().then((r) => r.data).catch(() => null),
    rpcOr("my_security_events", {}, []),
  ]);
  const logins = (events || []).filter((e) => e.kind === "new_login").slice(0, 5);
  const verified = factors.filter((f) => f.status === "verified");
  const agent = (ua) => /Android/i.test(ua || "") ? t("App Android") : /iPhone|iPad/i.test(ua || "") ? "iPhone" : /Windows/i.test(ua || "") ? "Windows" : /Mac/i.test(ua || "") ? "Mac" : /Linux/i.test(ua || "") ? "Linux" : t("Browser");
  v.innerHTML = `${backBar(t("Sicurezza"))}
    <div class="card"><h2>${T("Non sei stato tu?")}</h2>
      ${logins.length ? `<p class="small muted">${T("Accessi nuovi degli ultimi giorni:")}</p><ul class="small">${logins.map((e) => `<li>${esc(e.detail)} · ${esc(fmtWhen(e.created_at))}</li>`).join("")}</ul>`
        : `<p class="small muted">${T("Ti avvisiamo quando qualcuno entra nel tuo account da un dispositivo nuovo.")}</p>`}
      <p class="small muted">${T("Se vedi un accesso che non riconosci, premi qui: chiudiamo tutti gli altri accessi, blocchiamo le chiavi API del negozio e ti facciamo cambiare la password.")}</p>
      <button class="btn danger" data-act="notMe">${T("Non sono io")}</button></div>
    <div class="card"><h2>${T("Accessi attivi")}</h2><p class="small muted">${T("I telefoni e i browser dove il tuo account è aperto. Se non riconosci un accesso, chiudilo e cambia la password.")}</p>
      <div class="list">${sessions.map((s) => `<div class="maker"><div class="grow"><strong>${esc(agent(s.user_agent))}${s.current ? " · " + T("Questo browser") : ""}</strong>
        <div class="small muted">${T("dal {0}", fmtDay(s.created_at))}${s.last_active ? " · " + T("ultimo uso {0}", fmtWhen(s.last_active)) : ""}</div></div>
        ${s.current ? "" : `<button class="btn ghost small" data-act="end" data-id="${esc(s.id)}">${T("Chiudi")}</button>`}</div>`).join("") || `<p class="muted">${T("Carico…")}</p>`}</div>
      <button class="btn ghost" data-act="others">${T("Esci da tutti gli altri dispositivi")}</button>
      <p class="small muted">${T("Un accesso chiuso smette di funzionare entro un'ora al massimo.")}</p></div>
    <div class="card"><h2>${T("Codice a due fattori")}</h2>
      ${verified.length ? `<p>✓ ${T("Attivo: all'accesso ti chiediamo anche il codice dell'app di autenticazione.")}</p>
        ${aal?.currentLevel !== "aal2" ? `<button class="btn" data-act="mfaVerify" data-id="${esc(verified[0].id)}">${T("Inserisci il codice")}</button>` : ""}
        <button class="btn ghost" data-act="mfaRemove" data-id="${esc(verified[0].id)}">${T("Disattiva")}</button>`
      : `<p class="small muted">${state.me?.is_admin ? T("Consigliato: attiva il codice a due fattori in Sicurezza.") : T("Per una protezione in più: all'accesso, oltre alla password, serve un codice che cambia ogni 30 secondi.")}</p>
        <button class="btn" data-act="mfaEnroll">${T("Attiva il codice a due fattori")}</button>`}</div>
    ${emailStatus && emailStatus.verified === false ? `<div class="card"><h2>${T("Verifica la tua email")}</h2><p class="small muted">${T("Ai maker chiediamo di confermare l'email: ti mandiamo un codice.")}</p>
      <button class="btn" data-act="emailCode">${T("Mandami il codice")}</button></div>` : ""}`;
  wire(v, {
    notMe: async (_, b) => {
      if (!await confirmBox({ title: t("Mettere al sicuro l'account?"), text: t("Chiudiamo tutti gli altri accessi e blocchiamo le chiavi API del negozio. Poi scegli una password nuova."), ok: t("Sì, metti al sicuro"), danger: true })) return;
      const n = await act(b, () => rpc("security_not_me", { p_revoke_keys: true }));
      if (n === undefined) return;
      await sb.auth.signOut({ scope: "others" }).catch(() => {});
      toast(t("Fatto: {0} accessi chiusi. Ora cambia la password.", n));
      location.hash = "#/cambia-password";
    },
    end: async (id, b) => { await act(b, () => rpc("session_end", { p_id: id }), t("Accesso chiuso")); security(); },
    others: async () => {
      if (!await confirmBox({ title: t("Uscire dagli altri dispositivi?"), text: t("Su questo browser resti dentro; altrove dovrai accedere di nuovo."), ok: t("Esci dagli altri") })) return;
      try { const { error } = await sb.auth.signOut({ scope: "others" }); if (error) throw error; toast(t("Fatto: sei uscito dagli altri dispositivi")); security(); } catch (e) { toast(errText(e)); }
    },
    mfaEnroll: async () => {
      try {
        const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "PrintPrompt " + new Date().toISOString().slice(0, 10), issuer: "PrintPrompt" });
        if (error) throw error;
        const d = dialog(`<h2>${T("Attiva il codice a due fattori")}</h2>
          <p class="small">${T("1. Apri un'app di autenticazione (Google Authenticator, Microsoft Authenticator, 1Password…) e inquadra il codice.")}</p>
          <div class="center"><img src="${esc(data.totp.qr_code)}" alt="" style="width:200px;height:200px;background:#fff;border-radius:12px"></div>
          <p class="small">${T("Oppure scrivi questa chiave:")} <code translate="no">${esc(data.totp.secret)}</code></p>
          <label for="mc">${T("2. Scrivi il codice di 6 cifre che vedi nell'app")}</label><input id="mc" inputmode="numeric" maxlength="6" autocomplete="one-time-code">
          <div class="row end"><button class="btn ghost" data-no>${T("Annulla")}</button><button class="btn" data-ok>${T("Attiva")}</button></div>`,
          { onClose: () => sb.auth.mfa.unenroll({ factorId: data.id }).catch(() => {}) });
        d.querySelector("[data-no]").onclick = () => d.close();
        d.querySelector("[data-ok]").onclick = async () => {
          const r = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: d.querySelector("#mc").value.trim() });
          if (r.error) return toast(t("Codice non valido o scaduto. Richiedine uno nuovo."));
          d.remove(); toast(t("Codice a due fattori attivo")); security();
        };
      } catch (e) { toast(errText(e)); }
    },
    mfaVerify: async (id) => {
      const r = await formBox({ title: t("Inserisci il codice"), fields: [{ id: "c", label: t("Codice di 6 cifre"), required: true, max: 6 }], ok: t("Conferma") });
      if (!r) return;
      const x = await sb.auth.mfa.challengeAndVerify({ factorId: id, code: r.c });
      toast(x.error ? t("Codice non valido o scaduto. Richiedine uno nuovo.") : t("Fatto"));
      security();
    },
    mfaRemove: async (id) => {
      if (!await confirmBox({ title: t("Disattivare il codice a due fattori?"), ok: t("Disattiva"), danger: true })) return;
      const r = await sb.auth.mfa.unenroll({ factorId: id });
      toast(r.error ? errText(r.error) : t("Codice a due fattori disattivato")); security();
    },
    emailCode: async () => {
      try {
        const { error } = await sb.auth.signInWithOtp({ email: myEmail(), options: { shouldCreateUser: false, captchaToken: await captcha() } });
        if (error) throw error;
        const r = await formBox({ title: t("Verifica la tua email"), text: t("Abbiamo mandato un codice a {0}. Controlla anche la posta indesiderata.", myEmail()), fields: [{ id: "c", label: t("Codice dell'email"), required: true, max: 10 }], ok: t("Conferma") });
        if (!r) return;
        const x = await sb.auth.verifyOtp({ email: myEmail(), token: r.c, type: "email" });
        if (x.error) throw x.error;
        toast(t("Email verificata")); security();
      } catch (e) { toast(errText(e)); }
    },
  });
  import("./extra51.js").then((x) => x.extraSecurity(v)).then(() => import("./extra52.js")).then((x) => x.security52(v)).catch(() => {});
}

// ================================================================ Impostazioni
export async function settings() {
  if (requireAccount()) return;
  setTitle(t("Impostazioni"));
  const v = view();
  v.innerHTML = backBar(t("Impostazioni")) + loading();
  await refreshMe();
  const m = state.maker, isMaker = !!m;
  const [s, replies, away, alertR, edu, pub, services, blacklist, team, busy, printers, pickup, billing, mapIcon] = await Promise.all([
    rpcOr("my_settings", {}, {}),
    q(sb.from("saved_replies").select("id,body").order("created_at")).catch(() => []),
    rpcOr("customer_away_get", {}, null),
    rpcOr("maker_alert_get", {}, null),
    rpcOr("edu_status", {}, null),
    rpcOr("profile_public_get", {}, false),
    isMaker ? q(sb.from("maker_services").select("*").eq("maker_id", myId())).catch(() => []) : [],
    isMaker ? rpcOr("my_blacklist", {}, []) : [],
    isMaker ? rpcOr("team_members", {}, []) : [],
    isMaker ? q(sb.from("maker_busy_days").select("day").eq("maker_id", myId())).catch(() => []) : [],
    isMaker ? q(sb.from("maker_printers").select("materials").eq("maker_id", myId())).catch(() => []) : [],
    rpcOr("pickup_address_get", {}, ""),
    rpcOr("billing_get", {}, null),
    isMaker ? sb.from("makers").select("map_icon").eq("id", myId()).maybeSingle().then((r) => r.data?.map_icon || "").catch(() => "") : "",
  ]);
  const cur = { ...s };
  const pick = (name, values, selected, label = (x) => x) => `<div class="row">${values.map((x) => `<label class="chip"><input type="radio" name="${name}" value="${x}" ${String(x) === String(selected ?? "") ? "checked" : ""}> ${esc(label(x))}</label>`).join("")}</div>`;
  const val = (name) => v.querySelector(`input[name="${name}"]:checked`)?.value;
  const mats = [...new Set(printers.flatMap((p) => p.materials || []))];
  const matPrices = m?.material_prices || {};
  const hours = m?.hours || null;
  const costs = m?.cost_settings || {};
  const busyDays = new Set(busy.map((b) => b.day));
  const nextDays = [...Array(28)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d.toISOString().slice(0, 10); });
  v.innerHTML = `${backBar(t("Impostazioni"))}
  <form id="main" class="card">
    <h2>${T("Non disturbare")}</h2>
    <label class="row"><input type="checkbox" id="quiet" ${cur.quiet_from != null ? "checked" : ""}> <strong>${T("Avvisi silenziosi di notte")}</strong></label>
    <div id="quietBox" ${cur.quiet_from != null ? "" : "hidden"}><p class="small">${T("Dalle")}</p>${pick("qf", [20, 21, 22, 23, 0], cur.quiet_from ?? 22, (h) => h + ":00")}
      <p class="small">${T("Alle")}</p>${pick("qt", [6, 7, 8, 9, 10], cur.quiet_to ?? 8, (h) => h + ":00")}</div>
    ${isMaker ? `
    <h2>${T("Accettazione automatica")}</h2><p class="small muted">${T("Le offerte dei clienti entro questo sconto dal tuo prezzo vengono accettate da sole, anche quando non sei al telefono.")}</p>
    ${pick("aa", [0, 5, 10, 15, 20], cur.auto_accept_pct ?? 0, (p) => (p ? "−" + p + "%" : t("Mai")))}
    <h2>${T("Sconto quantità")}</h2><p class="small muted">${T("Chi ordina più pezzi vede subito lo sconto nella stima.")}</p>
    ${pick("qp", [0, 5, 10, 15, 20], cur.qty_discount_pct ?? 0, (p) => (p ? "−" + p + "%" : t("Nessuno")))}
    <p class="small">${T("Da quanti pezzi")}</p>${pick("qm", [3, 5, 10, 20], cur.qty_discount_min ?? 5, (q2) => q2 + "+")}
    <h2>${T("Ferie")}</h2><p class="small muted">${T("Nei giorni di ferie il tuo profilo va in pausa da solo e chi ti scrive riceve una risposta automatica.")}</p>
    <div class="row"><label>${T("Inizio: {0}", "")}<input type="date" id="af" value="${esc(cur.away_from || "")}"></label><label>${T("Fine: {0}", "")}<input type="date" id="at" value="${esc(cur.away_to || "")}"></label></div>
    <label for="am">${T("Messaggio automatico (facoltativo)")}</label><input id="am" maxlength="300" placeholder="${T("Es. Rispondo a tutti al rientro!")}" value="${esc(cur.away_message || "")}">` : ""}
    <p><button class="btn wide">${T("Salva")}</button></p>
  </form>

  <div class="card"><h2>${T("Risposte salvate")}</h2><p class="small muted">${T("Frasi che scrivi spesso (prezzi, tempi, materiali): le trovi con un tocco in ogni chat.")}</p>
    ${replies.map((r) => `<div class="row"><span class="grow">${u(r.body)}</span><button class="btn ghost small" data-act="delReply" data-id="${esc(r.id)}">✕</button></div>`).join("")}
    <div class="row"><input id="newReply" class="grow" maxlength="500" placeholder="${T("Es. Il PETG costa il 20% in più")}"><button class="btn small" data-act="addReply">${T("Aggiungi")}</button></div></div>

  ${isMaker ? `
  <div class="card"><h2>${T("Sconto sulla prima stampa")}</h2><p class="small muted">${T("I nuovi clienti lo vedono nel tuo profilo e nella stima: è un buon modo per farti provare.")}</p>
    ${pick("fo", [0, 5, 10, 15, 20], m.first_order_pct ?? 0, (p) => (p ? "−" + p + "%" : t("Nessuno")))}<button class="btn small" data-act="firstOrder">${T("Salva")}</button></div>
  <div class="card"><h2>${T("Indirizzo di ritiro")}</h2><p class="small muted">${T("Resta privato: lo vede solo il cliente che ha accettato la tua offerta, per i ritiri di persona.")}</p>
    <textarea id="pickup" maxlength="300" placeholder="${T("Via, numero, città, citofono…")}">${esc(pickup || "")}</textarea><button class="btn small" data-act="pickup">${T("Salva indirizzo")}</button></div>` : ""}
  <div class="card"><h2>${T("Dati di fatturazione (aziende)")}</h2><p class="small muted">${T("Facoltativi. Il maker li vede solo dopo che hai accettato la sua offerta, per farti la fattura.")}</p>
    <input id="bc" placeholder="${T("Ragione sociale")}" value="${esc(billing?.company || "")}"><input id="bv" placeholder="${T("Partita IVA")}" value="${esc(billing?.vat_number || "")}">
    <input id="ba" placeholder="${T("Sede legale")}" value="${esc(billing?.address || "")}"><input id="bs" placeholder="${T("Codice SDI o PEC")}" value="${esc(billing?.sdi_pec || "")}">
    <button class="btn small" data-act="billing">${T("Salva dati di fatturazione")}</button></div>
  <div class="card"><h2>${T("Sono via")}</h2><p class="small muted">${T("Fino a quella data niente promemoria e avvisi silenziosi.")}</p>
    ${pick("cw", [0, 3, 7, 14, 30], 0, (d) => ({ 0: t("No"), 3: t("3 giorni"), 7: t("1 settimana"), 14: t("2 settimane"), 30: t("1 mese") })[d])}
    ${away ? `<p class="small">${T("Via fino al {0}", fmtDay(away))}</p>` : ""}<button class="btn small" data-act="custAway">${T("Salva")}</button></div>
  ${isMaker ? `
  <div class="card"><h2>${T("Filamento riciclato o compostabile")}</h2><label class="row"><input type="checkbox" id="eco" ${m.eco ? "checked" : ""}> ${T("Mostra il badge sostenibilità nel tuo profilo.")}</label></div>
  <div class="card"><h2>${T("Domande frequenti")}</h2><div id="faq">${(m.faq || []).map((f, i) => `<div class="row"><span class="grow"><strong>${u(f.q)}</strong><br><span class="small">${u(f.a)}</span></span><button class="btn ghost small" data-act="delFaq" data-id="${i}">✕</button></div>`).join("")}</div>
    <input id="fq" maxlength="140" placeholder="${T("Domanda (es. Fate spedizioni?)")}"><textarea id="fa" maxlength="500" placeholder="${T("Risposta")}"></textarea><button class="btn small" data-act="addFaq">${T("Aggiungi domanda")}</button>
    <p class="small"><a href="#/maker/tariffe">${T("Calcola le tue tariffe")}</a> · <a href="#/maker/inventario">${T("Inventario filamento")}</a> · <a href="#/maker/tutorial">${T("Tutorial per nuovi maker")}</a></p></div>
  <div class="card"><h2>${T("I tuoi orari")}</h2><p class="small muted">${T("I clienti vedono quando rispondi di solito: niente ansia se scrivono la sera.")}</p>
    <div class="row">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<label class="chip"><input type="checkbox" class="hd" value="${d}" ${(hours?.days || [1, 2, 3, 4, 5]).includes(d) ? "checked" : ""}> ${esc(new Date(2024, 0, d).toLocaleDateString(locale(), { weekday: "short" }))}</label>`).join("")}</div>
    ${pick("hf", [8, 9, 10, 14], hours?.from ?? 9, (h) => t("dalle {0}", h))}${pick("ht", [13, 18, 20, 22], hours?.to ?? 18, (h) => t("alle {0}", h))}
    <div class="row"><button class="btn small" data-act="hours">${T("Salva orari")}</button><button class="btn ghost small" data-act="noHours">${T("Non mostrarli")}</button></div></div>
  <div class="card"><h2>${T("Preventivo istantaneo")}</h2><label class="row"><input type="checkbox" id="instant" ${m.instant_quote ? "checked" : ""}> ${T("A ogni nuova richiesta con file parte subito un'offerta uguale alla stima calcolata dalle tue tariffe (pronta in 3 giorni). Il cliente può accettare al volo.")}</label></div>
  <div class="card"><h2>${T("Giorni pieni")}</h2><p class="small muted">${T("Tocca i giorni in cui non puoi stampare: i clienti li vedono nel tuo profilo.")}</p>
    <div class="days">${nextDays.map((d) => `<button class="day${busyDays.has(d) ? " on" : ""}" data-act="busy" data-id="${d}">${esc(new Date(d + "T12:00").toLocaleDateString(locale(), { weekday: "short", day: "numeric" }))}</button>`).join("")}</div></div>
  ${mats.length ? `<div class="card"><h2>${T("Listino per materiale")}</h2><p class="small muted">${T("Alcuni materiali costano di più da stampare: qui correggi la stima per ognuno.")}</p>
    ${mats.map((x) => `<div class="row"><span class="grow">${esc(x)}</span><input class="mp" data-m="${esc(x)}" inputmode="decimal" style="width:110px" placeholder="€/g" value="${matPrices[x] != null ? esc(String(matPrices[x]).replace(".", ",")) : ""}"></div>`).join("")}
    <button class="btn small" data-act="matPrices">${T("Salva")}</button></div>` : ""}` : ""}
  <div class="card"><h2>${T("Avvisami dei nuovi maker vicini")}</h2>
    <p class="small muted">${alertR ? T("Entro {0} km da dove hai attivato l'avviso (posizione arrotondata a circa 1 km).", alertR) : T("Ti avvisiamo quando un nuovo maker apre il profilo vicino a te.")}</p>
    <div class="row">${alertR ? `<button class="btn ghost small" data-act="alertOff">${T("Disattiva")}</button>` : [10, 25, 50].map((r) => `<button class="btn ghost small" data-act="alertOn" data-id="${r}">${r} km</button>`).join("")}</div></div>
  ${isMaker ? `
  <div class="card"><h2>${T("La tua figura sulla mappa")}</h2><p class="small muted">${T("Scegli come ti vedono i clienti sulla mappa: il pallino classico o una figura.")}</p>
    ${pick("mi", ["", "🖨️", "🧊", "⚙️", "🚀", "🐙", "🦊", "🌱"], mapIcon, (x) => x || "●")}<button class="btn small" data-act="mapIcon">${T("Salva")}</button></div>
  <div class="card"><h2>${T("Lavori urgenti")}</h2><p class="small muted">${T("Se accetti lavori urgenti, il cliente può chiederli con un sovrapprezzo: li metti in cima alla coda.")}</p>
    ${pick("ur", [0, 20, 30, 50], m.urgent_pct ?? 0, (p) => (p ? "+" + p + "%" : t("Non li accetto")))}
    <h2>${T("Garanzia")}</h2><p class="small muted">${T("Per quanti giorni dalla consegna il cliente può segnalarti una rottura? Puoi proporgli una ristampa con un tocco.")}</p>
    ${pick("wd", [2, 7, 14, 30], m.warranty_days ?? 2, (d) => (d === 2 ? t("Solo 48 ore") : t("{0} giorni", d)))}<button class="btn small" data-act="terms">${T("Salva")}</button></div>
  <div class="card"><h2>${T("Prezzo minimo, risposta fuori orario e costi reali")}</h2>
    <label for="minp">${T("Prezzo minimo per lavoro (€)")}</label><input id="minp" inputmode="decimal" placeholder="${T("Es. 5")}" value="${m.min_price != null ? esc(String(m.min_price).replace(".", ",")) : ""}">
    <p class="small muted">${T("Le stime sotto questa cifra salgono al minimo, e i clienti lo vedono nel tuo profilo.")}</p>
    <label for="offr">${T("Risposta automatica fuori orario")}</label><textarea id="offr" maxlength="300" placeholder="${T("Es. Ciao! Ora sono chiuso: ti rispondo domani dalle 9.")}">${esc(m.offhours_reply || "")}</textarea>
    <p class="small muted">${T("Parte quando un cliente scrive fuori dai tuoi orari (al massimo una ogni 12 ore per chat). Vuota = spenta.")}</p>
    <h3>${T("Costi reali")}</h3><div class="row"><label>${T("€ al kWh")}<input id="ck" inputmode="decimal" style="width:90px" value="${esc(costs.kwh_price ?? "")}"></label>
    <label>${T("Watt")}<input id="cw" inputmode="numeric" style="width:90px" value="${esc(costs.power_w ?? "")}"></label><label>${T("Usura €/h")}<input id="cu" inputmode="decimal" style="width:90px" value="${esc(costs.wear_per_hour ?? "")}"></label></div>
    <p class="small muted">${T("Il costo del filamento lo prendiamo dalle bobine del magazzino (o da un prezzo tipico). Con questi dati la lavagna e la contabilità ti mostrano il margine vero di ogni lavoro.")}</p>
    <button class="btn small" data-act="business">${T("Salva")}</button></div>
  <div class="card"><h2>${T("Link personale, servizi extra, offerte, fedeltà e regalo")}</h2>
    <h3>${T("Il tuo link personale")}</h3><p class="small muted">${T("Una pagina tutta tua sul sito, da mettere su Instagram, biglietti da visita e volantini.")}</p>
    <div class="row"><span class="muted">printprompt.github.io/</span><input id="handle" class="grow" maxlength="30" placeholder="${T("es. stampe-di-marco")}" value="${esc(m.handle || "")}"><button class="btn small" data-act="handle">${T("Salva link")}</button></div>
    <h3>${T("Servizi extra a listino")}</h3>${services.map((x) => `<div class="row"><span class="grow">${u(x.name)} · ${euro(x.price)} ${x.per_piece ? T("al pezzo") : T("a ordine")}</span><button class="btn ghost small" data-act="delService" data-id="${esc(x.id)}">${T("Togli")}</button></div>`).join("")}
    <div class="row"><input id="sn" class="grow" maxlength="60" placeholder="${T("Es. Verniciatura")}"><input id="sp" inputmode="decimal" style="width:90px" placeholder="€">
      <label class="chip"><input type="checkbox" id="spp"> ${T("al pezzo")}</label><button class="btn small" data-act="addService">${T("Aggiungi")}</button></div>
    <p class="small muted">${T("Es. verniciatura, montaggio, inserti filettati, carteggiatura: il cliente li spunta nella richiesta e li vede nella stima.")}</p>
    <h3>${T("Offerta a tempo")}</h3>${m.flash_pct > 0 && m.flash_until && new Date(m.flash_until) > new Date() ? `<p>${T("Attiva: −{0}% {1}fino al {2}", m.flash_pct, m.flash_label ? m.flash_label + " " : "", fmtDateTime(m.flash_until))}</p><button class="btn ghost small" data-act="flashStop">${T("Ferma l'offerta")}</button>`
      : `<div class="row"><input id="fp" inputmode="numeric" style="width:90px" placeholder="${T("Sconto %")}"><input id="fl" class="grow" maxlength="40" placeholder="${T("Es. Black Friday")}"></div>
      ${pick("fh", [24, 48, 72, 168], 48, (h) => ({ 24: t("24 ore"), 48: t("2 giorni"), 72: t("3 giorni"), 168: t("1 settimana") })[h])}<button class="btn small" data-act="flashStart">${T("Avvia l'offerta")}</button>
      <p class="small muted">${T("Lo sconto entra da solo nelle stime dei clienti, il profilo mostra il conto alla rovescia e chi ti ha tra i preferiti riceve un avviso.")}</p>`}
    <h3>${T("Fedeltà")}</h3><div class="row"><label>${T("Ogni quante stampe")}<input id="le" inputmode="numeric" style="width:80px" value="${esc(m.loyalty_every ?? "")}"></label><label>${T("Sconto %")}<input id="lp" inputmode="numeric" style="width:80px" value="${esc(m.loyalty_pct ?? "")}"></label></div>
    <p class="small muted">${T("Es. 5 e 20: la quinta stampa di ogni cliente con te ha il 20% di sconto. Vuoto = spento.")}</p>
    <label class="row"><input type="checkbox" id="ge" ${m.gift_enabled ? "checked" : ""}> ${T("Offro la confezione regalo con biglietto")}</label>
    <label for="gp">${T("Prezzo confezione (€, 0 = gratis)")}</label><input id="gp" inputmode="decimal" style="width:110px" value="${esc(m.gift_price ?? "")}">
    <p><button class="btn small" data-act="loyalty">${T("Salva fedeltà e regalo")}</button></p>
    ${blacklist.length ? `<h3>${T("Lista nera ({0})", blacklist.length)}</h3>${blacklist.map((b) => `<div class="row"><span class="grow">${u(b.name || t("Cliente"))}${b.note ? " · " + u(b.note) : ""}</span><button class="btn ghost small" data-act="unblack" data-id="${esc(b.customer_id)}">${T("Togli")}</button></div>`).join("")}` : ""}</div>
  <div class="card"><h2>${T("Team")}</h2><p class="small muted">${T("Fatti aiutare da un socio o da un familiare: con un codice entra nel tuo team, vede le richieste aperte e risponde ai clienti firmando con il suo nome. Prezzi, offerte e impostazioni restano a te.")}</p>
    ${team.map((x) => `<div class="row"><span class="grow">${u(x.name || t("Aiutante"))} · ${T("dal {0}", fmtDay(x.since))}</span><button class="btn ghost small" data-act="teamRemove" data-id="${esc(x.user_id)}">${T("Togli")}</button></div>`).join("")}
    <button class="btn small" data-act="teamInvite">${T("Invita un aiutante")}</button></div>
  <div class="card"><h2>${T("Sconto per scuole e FabLab")}</h2><p class="small muted">${T("Lo vedono solo gli account verificati di scuole, università, FabLab e biblioteche.")}</p>
    ${pick("edu", [0, 5, 10, 15, 20], m.edu_discount_pct ?? 0, (p) => (p ? "−" + p + "%" : t("Nessuno")))}<button class="btn small" data-act="eduDiscount">${T("Salva")}</button></div>
  <div class="card"><h2>${T("Migliora le foto della vetrina")}</h2><p class="small muted">${T("Bilancia il bianco, schiarisce e dà più contrasto alle foto che carichi in vetrina. Lo sfondo non cambia: usa un fondo chiaro e luce di una finestra.")}</p>
    <label class="row"><input type="checkbox" id="enh" ${localStorage.getItem("pp_enhance") === "1" ? "checked" : ""}> ${T("Attivo")}</label></div>
  <div class="card">${hasRoute("#/maker/pro") ? `<a class="btn ghost" href="#/maker/pro">PRO · ${T("Badge PRO, in evidenza nella ricerca, vetrina e galleria più grandi.")}</a>` : ""}</div>` : ""}
  <div class="card"><h2>${T("Scuole e FabLab")}</h2>
    ${edu?.status === "approved" ? `<p>${T("{0}: account verificato. Vedi gli sconti per l'educazione dei maker che li offrono.", edu.org_name || "")}</p>`
      : edu?.status === "pending" ? `<p>${T("Richiesta per {0} in verifica: ti avvisiamo appena è fatto.", edu.org_name || "")}</p>`
      : `${edu?.status === "rejected" ? `<p class="small">${T("La richiesta precedente non è stata approvata: puoi riprovare con dati più completi.")}</p>` : ""}
        <p class="small muted">${T("Stampi per una scuola, un'università, un FabLab o una biblioteca? Fatti verificare: molti maker fanno uno sconto per l'educazione.")}</p>
        <button class="btn small" data-act="eduRequest">${T("Richiedi la verifica")}</button>`}</div>
  <div class="card"><h2>${T("Profilo pubblico")}</h2><label class="row"><input type="checkbox" id="pub" ${pub ? "checked" : ""}> ${T("Mostra a tutti il tuo nome, le foto delle tue stampe (recensioni e sfide) e le sfide vinte.")}</label></div>
  <div class="card" id="pushCard" hidden></div>
  <div class="card"><h2>${T("Aspetto")}</h2><p class="small">${T("Tema")}</p>
    ${pick("theme", ["system", "light", "dark"], localStorage.getItem("pp_theme") || "system", (x) => ({ system: t("Come il telefono"), light: t("Chiaro"), dark: t("Scuro") })[x])}
    <p class="small">${T("Dimensione del testo")}</p>${pick("fs", ["1", "1.15", "1.3", "1.5"], localStorage.getItem("pp_font") || "1", (x) => ({ "1": "A", "1.15": "A+", "1.3": "A++", "1.5": "A+++" })[x])}
    <label class="row"><input type="checkbox" id="hc" ${localStorage.getItem("pp_contrast") === "1" ? "checked" : ""}> ${T("Contrasto alto")}</label></div>
  <div class="card"><h2>${T("I tuoi dati")}</h2><p class="small muted">${T("Scarica in un file tutto quello che PrintPrompt sa di te: profilo, richieste, messaggi, recensioni.")}</p>
    <button class="btn ghost small" data-act="export">${T("Scarica i miei dati")}</button></div>`;

  $("quiet").onchange = (e) => ($("quietBox").hidden = !e.target.checked);
  import("../push.js").then((p) => p.deviceCard($("pushCard"))).catch(() => {});
  $("main").onsubmit = async (ev) => {
    ev.preventDefault();
    const quiet = $("quiet").checked;
    await act($("main").querySelector("button"), async () => {
      await rpc("save_settings", {
        p_auto_accept: isMaker ? +(val("aa") || 0) : cur.auto_accept_pct ?? 0,
        p_qty_pct: isMaker ? +(val("qp") || 0) : cur.qty_discount_pct ?? 0,
        p_qty_min: isMaker ? +(val("qm") || 5) : cur.qty_discount_min ?? 5,
        p_quiet_from: quiet ? +val("qf") : null, p_quiet_to: quiet ? +val("qt") : null,
      });
      if (isMaker) await rpc("save_away", { p_from: $("af").value || null, p_to: $("at").value || null, p_message: $("am").value.trim() });
    }, t("Impostazioni salvate"));
  };
  const saveMaker = (fn, msg = t("Salvato")) => (id, b) => act(b, fn, msg);
  wire(v, {
    addReply: async (_, b) => { const x = $("newReply").value.trim(); if (!x) return; await act(b, () => q(sb.from("saved_replies").insert({ body: x.slice(0, 500) }))); settings(); },
    delReply: async (id, b) => { await act(b, () => q(sb.from("saved_replies").delete().eq("id", id))); settings(); },
    firstOrder: saveMaker(() => rpc("first_order_save", { p_pct: +(val("fo") || 0) })),
    pickup: saveMaker(() => rpc("pickup_address_save", { p_address: $("pickup").value.trim() }), t("Indirizzo salvato")),
    billing: saveMaker(() => rpc("billing_save", { p_company: $("bc").value.trim(), p_vat: $("bv").value.trim(), p_address: $("ba").value.trim(), p_sdi: $("bs").value.trim() }), t("Dati di fatturazione salvati")),
    custAway: saveMaker(() => { const d = +(val("cw") || 0); const until = d ? new Date(Date.now() + d * 864e5).toISOString().slice(0, 10) : null; return rpc("customer_away_save", { p_until: until }); }),
    addFaq: async (_, b) => {
      const qq = $("fq").value.trim(), a = $("fa").value.trim();
      if (!qq || !a) return;
      await act(b, () => rpc("maker_faq_save", { p_faq: [...(m.faq || []), { q: qq, a }] }), t("Domanda aggiunta")); settings();
    },
    delFaq: async (i, b) => { const list = [...(m.faq || [])]; list.splice(+i, 1); await act(b, () => rpc("maker_faq_save", { p_faq: list })); settings(); },
    hours: saveMaker(() => {
      const days = [...v.querySelectorAll(".hd:checked")].map((i) => +i.value);
      const from = +(val("hf") || 9), to = +(val("ht") || 18);
      if (!days.length || to <= from) throw new Error("PP: " + t("Orari non validi."));
      return rpc("maker_hours_save", { p_hours: { days, from, to } });
    }, t("Orari salvati")),
    noHours: saveMaker(() => rpc("maker_hours_save", { p_hours: null }), t("Orari salvati")),
    busy: async (day, b) => {
      const on = !b.classList.contains("on");
      try {
        if (on) await q(sb.from("maker_busy_days").insert({ maker_id: myId(), day }));
        else await q(sb.from("maker_busy_days").delete().eq("maker_id", myId()).eq("day", day));
        b.classList.toggle("on", on);
      } catch (e) { toast(errText(e)); }
    },
    matPrices: saveMaker(() => {
      const out = {};
      v.querySelectorAll(".mp").forEach((i) => { const x = parseDecimal(i.value); if (x != null && x > 0) out[i.dataset.m] = x; });
      return rpc("maker_material_prices_save", { p_prices: out });
    }),
    alertOn: (r) => {
      if (!navigator.geolocation) return toast(t("Il browser non dà la posizione."));
      navigator.geolocation.getCurrentPosition(async (p) => {
        try { await rpc("maker_alert_save", { p_lat: p.coords.latitude, p_lng: p.coords.longitude, p_radius: +r }); toast(t("Salvato")); settings(); } catch (e) { toast(errText(e)); }
      }, () => toast(t("Attiva la posizione da Esplora → \"Vicino a me\" e riprova.")));
    },
    alertOff: async (_, b) => { await act(b, () => rpc("maker_alert_delete", {})); settings(); },
    mapIcon: saveMaker(() => rpc("maker_map_icon_save", { p_icon: val("mi") || "" })),
    terms: saveMaker(() => rpc("maker_terms_save", { p_urgent_pct: +(val("ur") || 0) || null, p_warranty_days: +(val("wd") || 2) })),
    business: saveMaker(() => rpc("maker_business_save", {
      p_min_price: parseDecimal($("minp").value), p_offhours_reply: $("offr").value.trim() || null,
      p_costs: { ...costs, kwh_price: parseDecimal($("ck").value) ?? 0, power_w: Math.round(parseDecimal($("cw").value) ?? 0), wear_per_hour: parseDecimal($("cu").value) ?? 0, filament_kg: costs.filament_kg || {} },
    })),
    handle: async (_, b) => {
      const h = $("handle").value.trim().toLowerCase();
      const r = await act(b, () => rpc("maker_handle_save", { p_handle: h || null }), h ? t("Link salvato") : t("Link tolto"));
      if (r && h) share(m.display_name, `${location.origin}/${r}`);
    },
    addService: async (_, b) => {
      const name = $("sn").value.trim(), price = parseDecimal($("sp").value);
      if (!name || price == null) return toast(t("Scrivi nome e prezzo del servizio."));
      await act(b, () => q(sb.from("maker_services").insert({ maker_id: myId(), name, price, per_piece: $("spp").checked }))); settings();
    },
    delService: async (id, b) => { await act(b, () => q(sb.from("maker_services").delete().eq("id", id))); settings(); },
    flashStart: async (_, b) => {
      const pct = +$("fp").value;
      if (!(pct >= 1 && pct <= 70)) return toast(t("Lo sconto va da 1 a 70%."));
      await act(b, () => rpc("maker_promo_save", { p_flash_pct: pct, p_flash_hours: +(val("fh") || 48), p_flash_label: $("fl").value.trim() || null,
        p_loyalty_every: m.loyalty_every ?? null, p_loyalty_pct: m.loyalty_pct ?? null, p_gift_enabled: !!m.gift_enabled, p_gift_price: m.gift_price ?? null }), t("Offerta avviata"));
      settings();
    },
    flashStop: async (_, b) => {
      await act(b, () => rpc("maker_promo_save", { p_flash_pct: 0, p_flash_hours: 0, p_flash_label: null,
        p_loyalty_every: m.loyalty_every ?? null, p_loyalty_pct: m.loyalty_pct ?? null, p_gift_enabled: !!m.gift_enabled, p_gift_price: m.gift_price ?? null }), t("Offerta fermata"));
      settings();
    },
    loyalty: async (_, b) => {
      const every = +$("le").value || null, pct = +$("lp").value || null;
      if (every != null && every < 2) return toast(t("Per la fedeltà servono almeno 2 stampe."));
      await act(b, () => rpc("maker_promo_save", { p_flash_pct: m.flash_pct ?? null, p_flash_hours: null, p_flash_label: m.flash_label ?? null,
        p_loyalty_every: every, p_loyalty_pct: pct, p_gift_enabled: $("ge").checked, p_gift_price: parseDecimal($("gp").value) }), t("Salvato"));
    },
    unblack: async (id, b) => { await act(b, () => rpc("blacklist_remove", { p_customer: id })); settings(); },
    teamInvite: async (_, b) => {
      const code = await act(b, () => rpc("team_invite_create", {}));
      if (!code) return;
      const d = dialog(`<h2>${T("Invita un aiutante")}</h2><p>${T("Codice: {0} (vale 2 giorni)", code)}</p>
        <div class="row end"><button class="btn" data-ok>${T("Manda il codice")}</button></div>`);
      d.querySelector("[data-ok]").onclick = () => { share("PrintPrompt", t("Entra nel mio team su PrintPrompt: Profilo → Team → codice {0}", code)); d.close(); };
    },
    teamRemove: async (uid, b) => { await act(b, () => rpc("team_remove", { p_maker: myId(), p_user: uid })); settings(); },
    eduDiscount: saveMaker(() => rpc("maker_edu_discount_save", { p_pct: +(val("edu") || 0) })),
    eduRequest: async () => {
      const r = await formBox({ title: t("Richiedi la verifica"), fields: [
        { id: "org", label: t("Nome della scuola o del FabLab"), required: true, max: 120 },
        { id: "type", label: "", type: "select", value: "school", options: [["school", t("Scuola")], ["university", t("Università")], ["fablab", "FabLab"], ["library", t("Biblioteca")]] },
        { id: "city", label: t("Città"), required: true, max: 60 }, { id: "contact", label: t("Email istituzionale o sito"), required: true, max: 160 }], ok: t("Invia") });
      if (!r) return;
      try { await rpc("edu_request", { p_org: r.org, p_type: r.type, p_city: r.city, p_contact: r.contact }); toast(t("Richiesta inviata")); settings(); } catch (e) { toast(errText(e)); }
    },
    export: async (_, b) => {
      const data = await act(b, () => rpc("my_export", {}));
      if (data) saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "printprompt-dati.json");
    },
  });
  const onChange = (id, fn) => $(id)?.addEventListener("change", async (e) => { try { await fn(e.target.checked); toast(t("Salvato")); } catch (err) { toast(errText(err)); e.target.checked = !e.target.checked; } });
  onChange("eco", (on) => rpc("maker_eco_save", { p_eco: on }));
  onChange("instant", (on) => rpc("maker_instant_save", { p_on: on }));
  onChange("pub", (on) => rpc("profile_public_save", { p_public: on }));
  $("enh")?.addEventListener("change", (e) => localStorage.setItem("pp_enhance", e.target.checked ? "1" : "0"));
  v.querySelectorAll("input[name=theme],input[name=fs]").forEach((i) => (i.onchange = () => {
    localStorage.setItem(i.name === "theme" ? "pp_theme" : "pp_font", i.value);
    document.dispatchEvent(new CustomEvent("pp:look"));
  }));
  $("hc").onchange = (e) => { localStorage.setItem("pp_contrast", e.target.checked ? "1" : "0"); document.dispatchEvent(new CustomEvent("pp:look")); };
}
