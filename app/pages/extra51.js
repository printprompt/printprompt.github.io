// PrintPrompt: migliorie del giro finale (SQL 51). Pezzi piccoli usati da più pagine del sito.
import {
  sb, state, t, T, esc, rpc, rpcOr, edge, toast, errText, formBox, confirmBox, wire, act, view, backBar, loading,
  setTitle, requireAccount, fmtWhen, fmtDay, euro, empty, chip,
} from "../core.js";

// ---------------------------------------------------------------- 19 · conferma con password
const hasPassword = () => {
  const u = state.session?.user;
  const prov = u?.app_metadata?.providers || (u?.identities || []).map((i) => i.provider);
  return !prov || prov.includes("email");
};
/** Chiede la password prima di un'azione delicata. true = si può andare avanti. */
export async function reauth(reason) {
  if (!hasPassword()) {
    return await confirmBox({ title: t("Sei proprio tu?"), text: reason || t("Confermi questa azione delicata sul tuo account?"), ok: t("Sì, sono io") });
  }
  const r = await formBox({
    title: t("Conferma con la password"),
    text: reason || t("Per sicurezza scrivi la password del tuo account."),
    fields: [{ id: "p", label: t("Password"), type: "password", required: true }],
    ok: t("Conferma"),
  });
  if (!r) return false;
  try {
    const x = await rpc("reauth_check", { p_password: r.p });
    if (x?.ok) return true;
    toast(t("Password sbagliata."));
    return false;
  } catch (e) {
    if (/reauth_check/i.test(String(e?.message || ""))) return true;   // database non ancora aggiornato
    toast(errText(e));
    return false;
  }
}

// ---------------------------------------------------------------- 83/84 · età e termini
export async function ensureAdult() {
  if (!await confirmBox({
    title: t("Hai almeno 18 anni?"),
    text: t("Per pagare con carta su PrintPrompt devi essere maggiorenne. Se hai meno di 18 anni chiedi a un genitore di pagare per te."),
    ok: t("Sì, ho 18 anni o più"),
  })) return false;
  try { await rpc("confirm_adult"); return true; } catch (e) { toast(errText(e)); return false; }
}
export async function ensureMakerTerms() {
  if (!await confirmBox({
    title: t("Termini per i maker"),
    text: t("Prima di ricevere pagamenti leggi e accetta i Termini per i maker: sei responsabile dei pezzi che stampi (es. contatto con cibo, ricambi d'auto, giocattoli)."),
    ok: t("Ho letto e accetto"),
  })) return false;
  try { await rpc("accept_maker_terms", { p_version: "2026-12" }); return true; } catch (e) { toast(errText(e)); return false; }
}
/** Chiamata alla funzione pagamenti: se manca la conferma dell'età o dei termini la chiede e riprova. */
export async function payEdge(body) {
  try {
    return await edge("payments", body);
  } catch (e) {
    const m = String(e?.message || e || "");
    if (/maggiorenne/i.test(m) && await ensureAdult()) return await edge("payments", body);
    if (/Termini per i maker/i.test(m) && await ensureMakerTerms()) return await edge("payments", body);
    throw e;
  }
}

// ---------------------------------------------------------------- 20 · sessioni inattive (30 giorni)
const IDLE_KEY = "pp_last_active";
export async function sessionGuard() {
  try {
    const last = +localStorage.getItem(IDLE_KEY) || 0;
    if (state.session && !state.session.user?.is_anonymous && last && Date.now() - last > 30 * 86400_000) {
      await sb.auth.signOut({ scope: "local" }).catch(() => {});
      localStorage.removeItem(IDLE_KEY);
      await clearPrivateCaches();
      toast(t("Per sicurezza sei uscito: non usavi PrintPrompt da più di 30 giorni."));
      return true;
    }
    localStorage.setItem(IDLE_KEY, String(Date.now()));
  } catch (_) { /* localStorage non disponibile */ }
  return false;
}

// ---------------------------------------------------------------- 60 · cache del browser all'uscita
export async function clearPrivateCaches() {
  try {
    // nella cache ci sono solo i file del sito (mai dati personali): tolgo il resto e i dati di questa scheda
    for (const k of await caches.keys()) if (!/^printprompt-(web|openscad)/.test(k)) await caches.delete(k);
    sessionStorage.clear();
    for (const k of Object.keys(localStorage)) if (/^pp_(draft|chat|req|last_)/.test(k)) localStorage.removeItem(k);
  } catch (_) { /* niente cache */ }
}

// ---------------------------------------------------------------- 90 · recensione verificata
export async function markVerified(root, makerId) {
  const list = await rpcOr("review_verified", { p_maker: makerId }, []);
  const ids = new Set((list || []).map((x) => x.request_id || x));
  for (const el of root.querySelectorAll(".review[data-rid]")) {
    if (ids.has(el.dataset.rid) && !el.querySelector(".verified")) {
      el.querySelector(".stars")?.insertAdjacentHTML("afterend", ` <span class="chip ok verified" title="${T("Ha pagato con carta su PrintPrompt")}">✓ ${T("Acquisto verificato")}</span>`);
    }
  }
}

// ---------------------------------------------------------------- 96 · richiesta in pausa
export async function pauseBox(id, isMaker, status) {
  const info = await rpcOr("request_pause_info", { p_request: id }, null);
  const v = view();
  const bar = v.querySelector(".backbar");
  if (!bar || !info) return;
  v.querySelector("#pp-pause")?.remove();
  const canPause = isMaker && ["accepted", "printing"].includes(status);
  if (!info.paused && !canPause) return;
  bar.insertAdjacentHTML("afterend", `<div class="card" id="pp-pause">${info.paused
    ? `<p>⏸️ <strong>${T("Lavoro in pausa")}</strong>: <span translate="no">${esc(info.reason || "")}</span> <span class="small muted">${T("dal {0}", fmtDay(info.since))}</span></p>
       ${isMaker ? `<button class="btn small" data-act="resume">${T("Riprendi il lavoro")}</button>` : `<p class="small muted">${T("Il maker ti avvisa quando riparte.")}</p>`}`
    : `<button class="btn ghost small" data-act="pause">⏸️ ${T("Metti in pausa (es. manca il materiale)")}</button>`}</div>`);
  wire(v.querySelector("#pp-pause"), {
    pause: async (_, b) => {
      const r = await formBox({ title: t("Mettere in pausa il lavoro?"), text: t("Avvisiamo il cliente. Scrivi il motivo."),
        fields: [{ id: "w", label: t("Motivo"), value: t("In attesa di materiale"), max: 200, required: true }], ok: t("Metti in pausa") });
      if (!r) return;
      if ((await act(b, () => rpc("request_pause", { p_request: id, p_reason: r.w }), t("Cliente avvisato"))) !== undefined) pauseBox(id, isMaker, status);
    },
    resume: async (_, b) => { if ((await act(b, () => rpc("request_resume", { p_request: id }), t("Lavoro ripartito"))) !== undefined) pauseBox(id, isMaker, status); },
  });
}

// ---------------------------------------------------------------- 99 · materiali più richiesti in città
export async function topMaterialsCard(v, city) {
  const c = city || state.maker?.city;
  if (!c) return;
  const rows = await rpcOr("top_materials_city", { p_city: c, p_days: 90 }, []);
  if (!rows?.length) return;
  const box = v.querySelector(".narrow") || v;
  box.insertAdjacentHTML("beforeend", `<div class="card"><h3>🧵 ${T("Materiali più richiesti a {0}", c)}</h3>
    <p class="small muted">${T("Ultimi 90 giorni, tutte le richieste ai maker della tua città.")}</p>
    ${rows.map((r) => `<div class="hbar"><span>${esc(t(r.material))}</span><span class="hbar-fill" style="width:${Math.max(4, +r.share)}%"></span><span class="small">${esc(String(r.share))}%</span></div>`).join("")}</div>`);
}

// ---------------------------------------------------------------- pagina Sicurezza: età, termini, passkey, ambasciatori
export async function extraSecurity(v) {
  const c = await rpcOr("my_consents", {}, null);
  if (!c) return;
  const passkey = typeof sb.auth.registerPasskey === "function";
  v.insertAdjacentHTML("beforeend", `
    <div class="card" id="pp-consents"><h2>${T("Età e termini")}</h2>
      <p>${c.adult ? "✓ " + T("Hai confermato di essere maggiorenne.") : T("Per pagare con carta serve avere almeno 18 anni.")}</p>
      ${c.adult ? "" : `<button class="btn ghost small" data-act="adult">${T("Confermo di avere 18 anni o più")}</button>`}
      ${c.maker ? `<p style="margin-top:12px">${c.maker_terms ? "✓ " + T("Hai accettato i Termini per i maker (versione {0}).", c.terms_version || "") : T("Per ricevere pagamenti accetta i Termini per i maker.")}
        <a href="../termini-maker.html" target="_blank" rel="noopener">${T("Leggi i termini")}</a></p>
        ${c.maker_terms ? "" : `<button class="btn small" data-act="terms">${T("Accetto i Termini per i maker")}</button>`}
        ${c.order_cap ? `<p class="small muted">${T("Da maker nuovo puoi fare offerte fino a {0}: il limite sale con le recensioni e sparisce dopo 3 ordini pagati.", euro(c.order_cap))}</p>` : ""}` : ""}
      ${c.payments_blocked ? `<p class="bad">${T("I pagamenti con carta sono sospesi su questo account. Scrivi all'assistenza.")}</p>` : ""}
    </div>
    ${passkey ? `<div class="card"><h2>${T("Passkey")}</h2><p class="small muted">${T("Accedi con l'impronta, il volto o il PIN del dispositivo, senza scrivere la password.")}</p>
      <button class="btn ghost" data-act="passkey">${T("Aggiungi una passkey")}</button></div>` : ""}
    <div class="card"><h2>${T("Altro")}</h2>
      <a class="btn ghost small" href="#/ambasciatori">🎓 ${T("Programma ambasciatori (FabLab e scuole)")}</a>
      ${c.staff_role && c.staff_role !== "admin" ? `<a class="btn ghost small" href="#/staff">🛡️ ${T("Area staff")}</a>` : ""}
      ${c.staff_role === "admin" ? `<a class="btn ghost small" href="#/admin/sicurezza-plus">🛡️ ${T("Admin: sicurezza e report")}</a>` : ""}
    </div>`);
  wire(v, {
    adult: async () => { if (await ensureAdult()) { toast(t("Fatto")); location.reload(); } },
    terms: async () => { if (await ensureMakerTerms()) { toast(t("Fatto")); location.reload(); } },
    passkey: async (_, b) => {
      await act(b, async () => { const { error } = await sb.auth.registerPasskey(); if (error) throw error; }, t("Passkey aggiunta"));
    },
  });
}

// ---------------------------------------------------------------- 100 · ambasciatori
export async function ambassadorsPage() {
  if (requireAccount()) return;
  setTitle(t("Ambasciatori"));
  const v = view();
  v.innerHTML = backBar(t("Ambasciatori"), "#/sicurezza") + loading();
  const s = await rpcOr("ambassador_stats", {}, null);
  if (!s) { v.innerHTML = backBar(t("Ambasciatori"), "#/sicurezza") + empty("⚠️", t("Non disponibile"), t("Il database non è ancora aggiornato.")); return; }
  v.innerHTML = `${backBar(t("Ambasciatori"), "#/sicurezza")}<div class="narrow">
    <div class="card"><h2>🎓 ${T("FabLab, scuole e associazioni")}</h2>
      <p>${T("Porta su PrintPrompt i maker della tua zona con il tuo codice invito. Gli ambasciatori approvati hanno un badge e li ringraziamo con credito e visibilità.")}</p>
      ${s.applied ? `<p>${s.approved ? "✓ " + T("Sei ambasciatore per {0}.", s.org || "") : T("Candidatura inviata per {0}: ti avvisiamo quando è approvata.", s.org || "")}</p>`
        : `<button class="btn" data-act="apply">${T("Candidati")}</button>`}
    </div>
    <div class="list">
      <div class="mrow"><span class="grow">${T("Persone invitate")}</span><strong>${esc(String(s.invited))}</strong></div>
      <div class="mrow"><span class="grow">${T("Diventate maker")}</span><strong>${esc(String(s.makers))}</strong></div>
      <div class="mrow"><span class="grow">${T("Maker con almeno una consegna")}</span><strong>${esc(String(s.active_makers))}</strong></div>
    </div>
    <a class="btn ghost" href="#/invita">${T("Il tuo codice invito")}</a></div>`;
  wire(v, {
    apply: async (_, b) => {
      const r = await formBox({ title: t("Candidati come ambasciatore"), fields: [
        { id: "o", label: t("Nome del FabLab, scuola o associazione"), required: true, max: 120 },
        { id: "c", label: t("Città"), max: 80, value: state.maker?.city || "" }], ok: t("Invia") });
      if (!r) return;
      if ((await act(b, () => rpc("ambassador_apply", { p_org: r.o, p_city: r.c }), t("Candidatura inviata"))) !== undefined) ambassadorsPage();
    },
  });
}

// ---------------------------------------------------------------- 31 · area staff (moderatore, supporto)
export async function staffPage() {
  if (requireAccount()) return;
  setTitle(t("Area staff"));
  const v = view();
  v.innerHTML = backBar(t("Area staff"), "#/sicurezza") + loading();
  const role = await rpcOr("my_staff_role", {}, null);
  if (!role) { v.innerHTML = backBar(t("Area staff"), "#/sicurezza") + empty("🔒", t("Solo per lo staff"), ""); return; }
  const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel().then((r) => r.data?.currentLevel).catch(() => null);
  if (aal !== "aal2") {
    v.innerHTML = backBar(t("Area staff"), "#/sicurezza") + empty("🔐", t("Serve il codice a due fattori"), t("Attivalo o inseriscilo in Sicurezza, poi torna qui."), `<a class="btn" href="#/sicurezza">${T("Sicurezza")}</a>`);
    return;
  }
  const [flags, tickets] = await Promise.all([
    role === "moderator" || role === "admin" ? rpcOr("staff_flags_list", {}, []) : [],
    role === "support" || role === "admin" ? rpcOr("staff_support_list", {}, []) : [],
  ]);
  v.innerHTML = `${backBar(t("Area staff"), "#/sicurezza")}<div class="narrow">
    ${role !== "support" ? `<h2>${T("Segnalazioni della community")}</h2><div class="list">${flags.map((f) => `<div class="maker"><div class="grow">
      <strong>${esc(f.kind)}</strong> · ${T("{0} segnalazioni", f.reports)}<div class="small muted" translate="no">${esc(f.reason || "")} · ${esc(fmtWhen(f.last_at))}</div></div>
      <button class="btn ghost small" data-act="hide" data-id="${esc(f.kind + "|" + f.target_id)}">${T("Nascondi")}</button>
      <button class="btn ghost small" data-act="show" data-id="${esc(f.kind + "|" + f.target_id)}">${T("Mostra")}</button></div>`).join("") || `<p class="muted">${T("Nessuna segnalazione aperta.")}</p>`}</div>` : ""}
    ${role !== "moderator" ? `<h2>${T("Domande all'assistenza")}</h2><div class="list">${tickets.map((x) => `<div class="card">
      <p translate="no">${esc(x.question)}</p>${x.ai_answer ? `<p class="small muted">${T("Risposta dell'AI")}: <span translate="no">${esc(x.ai_answer)}</span></p>` : ""}
      <p class="small muted">${esc(x.page || "")} · ${esc(fmtWhen(x.created_at))}</p>
      <button class="btn small" data-act="close" data-id="${esc(x.id)}">${T("Rispondi e chiudi")}</button></div>`).join("") || `<p class="muted">${T("Nessuna domanda aperta.")}</p>`}</div>` : ""}</div>`;
  const kindOf = (s) => { const [k, ...r] = s.split("|"); return [k === "showcase" ? "comment" : k, r.join("|")]; };
  wire(v, {
    hide: async (s, b) => { const [k, id] = kindOf(s); await act(b, () => rpc("staff_community_hide", { p_kind: k, p_id: id, p_hide: true }), t("Nascosto")); },
    show: async (s, b) => { const [k, id] = kindOf(s); await act(b, () => rpc("staff_community_hide", { p_kind: k, p_id: id, p_hide: false }), t("Visibile")); },
    close: async (id, b) => {
      const r = await formBox({ title: t("Rispondi"), fields: [{ id: "n", type: "textarea", label: t("Risposta (arriva come avviso)"), max: 1500 }], ok: t("Invia e chiudi") });
      if (!r) return;
      if ((await act(b, () => rpc("staff_support_close", { p_id: id, p_note: r.n }), t("Fatto"))) !== undefined) staffPage();
    },
  });
}

// ---------------------------------------------------------------- admin: sicurezza e report
const TABS = [
  ["log", "Registro"], ["risk", "Iscrizioni a rischio"], ["errors", "Errori funzioni"], ["ai", "Domande AI"],
  ["reviews", "Recensioni sospette"], ["refunds", "Rimborsi da confermare"], ["monthly", "Report mensile"],
  ["staff", "Staff"], ["amb", "Ambasciatori"],
];
export async function adminSecurityPlus(tab = "log") {
  if (requireAccount()) return;
  setTitle(t("Sicurezza e report"));
  const v = view();
  const head = `${backBar(t("Sicurezza e report"), "#/admin")}<div class="row wrap">${TABS.map(([k, l]) => `<button class="chip${k === tab ? " on" : ""}" data-act="tab" data-id="${k}">${T(l)}</button>`).join("")}</div>`;
  v.innerHTML = head + loading();
  let body = "";
  try {
    if (tab === "log") {
      const rows = await rpc("admin_security_log", { p_days: 30 });
      body = table(rows, (r) => [fmtWhen(r.at), r.source === "admin" ? "👤 admin" : "🔐", r.who_name || String(r.who || "").slice(0, 8), r.action, r.target, String(r.details || "").slice(0, 160)]);
    } else if (tab === "risk") {
      const rows = await rpc("admin_signup_risk", { p_min: 40 });
      body = table(rows, (r) => [fmtWhen(r.created_at), r.display_name || "—", r.email, String(r.score), (r.reasons || []).join(", "),
        { html: `<button class="btn ghost small" data-act="unblock" data-id="${esc(r.user_id)}">${T("Sblocca pagamenti")}</button>` }]);
    } else if (tab === "errors") {
      const rows = await rpc("admin_fn_errors", { p_hours: 72 });
      body = table(rows, (r) => [r.fn, String(r.errors), fmtWhen(r.last_at), String(r.last_message || "").slice(0, 200)]);
    } else if (tab === "ai") {
      const rows = await rpc("admin_ai_questions", { p_days: 30 });
      body = `<p class="small muted">${T("Domande all'assistenza AI, senza nome di chi le ha fatte. Si cancellano dopo 30 giorni.")}</p>` +
        table(rows, (r) => [fmtWhen(r.created_at), r.task, r.question]);
    } else if (tab === "reviews") {
      const rows = await rpc("admin_suspect_reviews");
      body = table(rows, (r) => [fmtWhen(r.created_at), "★".repeat(r.rating || 0), String(r.comment || "").slice(0, 200), r.suspect, r.hidden ? t("Nascosta") : ""]);
    } else if (tab === "refunds") {
      const rows = await rpc("admin_refund_approvals");
      body = `<p class="small muted">${T("Rimborsi sopra 200 € chiesti da un admin: per confermarli un secondo admin ripete il rimborso dalla pagina Pagamenti.")}</p>` +
        table(rows, (r) => [fmtWhen(r.created_at), r.amount != null ? euro(r.amount) : t("intero"), r.requested_name, String(r.payment_id)]);
    } else if (tab === "monthly") {
      const rows = await rpc("admin_monthly_report", { p_month: null });
      body = `<p class="small muted">${T("Mese scorso: rimborsi, contestazioni, cashback e crediti invito per persona. Più alto il punteggio, più conviene controllare.")}</p>` +
        table(rows, (r) => [r.display_name || String(r.user_id).slice(0, 8), euro(r.refunds), String(r.disputes), euro(r.cashback), euro(r.referral_credit), String(r.anomaly)]);
    } else if (tab === "staff") {
      const rows = await rpc("admin_staff_list");
      body = `<p class="small muted">${T("Moderatori: solo community. Supporto: solo assistenza. Non vedono pagamenti né dati personali. Serve il loro codice a due fattori.")}</p>
        <button class="btn small" data-act="staffAdd">${T("Aggiungi o cambia ruolo")}</button>` +
        table(rows, (r) => [r.display_name || String(r.user_id).slice(0, 8), r.role, fmtDay(r.created_at),
          { html: `<button class="btn ghost small" data-act="staffDel" data-id="${esc(r.user_id)}">${T("Togli")}</button>` }]);
    } else if (tab === "amb") {
      const rows = await rpc("admin_ambassadors");
      body = table(rows, (r) => [r.org_name, r.city || "", String(r.makers), r.approved ? "✓" : "",
        { html: `<button class="btn ghost small" data-act="amb" data-id="${esc(r.user_id + "|" + (r.approved ? "0" : "1"))}">${r.approved ? T("Togli") : T("Approva")}</button>` }]);
    }
  } catch (e) {
    body = `<p class="bad">${esc(errText(e))}</p><p class="small muted">${T("Serve il codice a due fattori e il file 51_migliorie_finali.sql eseguito su Supabase.")}</p>`;
  }
  v.innerHTML = head + `<div class="card">${body}</div>`;
  wire(v, {
    tab: (k) => adminSecurityPlus(k),
    unblock: async (id, b) => { await act(b, () => rpc("admin_payments_unblock", { p_user: id }), t("Pagamenti sbloccati")); },
    staffAdd: async () => {
      const r = await formBox({ title: t("Ruolo staff"), fields: [
        { id: "u", label: t("ID dell'utente (lo trovi in Admin → Utenti)"), required: true },
        { id: "r", type: "select", label: t("Ruolo"), value: "moderator", options: [["moderator", t("Moderatore")], ["support", t("Supporto")], ["none", t("Nessuno")]] }], ok: t("Salva") });
      if (!r) return;
      try { await rpc("admin_staff_set", { p_user: r.u, p_role: r.r }); toast(t("Fatto")); adminSecurityPlus("staff"); } catch (e) { toast(errText(e)); }
    },
    staffDel: async (id, b) => { if ((await act(b, () => rpc("admin_staff_set", { p_user: id, p_role: "none" }), t("Fatto"))) !== undefined) adminSecurityPlus("staff"); },
    amb: async (s, b) => {
      const [id, on] = s.split("|");
      if ((await act(b, () => rpc("admin_ambassador_set", { p_user: id, p_approved: on === "1" }), t("Fatto"))) !== undefined) adminSecurityPlus("amb");
    },
  });
}
function table(rows, cells) {
  if (!rows?.length) return `<p class="muted">${T("Niente da mostrare.")}</p>`;
  return `<div style="overflow-x:auto"><table class="small"><tbody>${rows.map((r) => `<tr>${cells(r).map((c) => `<td>${c && typeof c === "object" ? c.html : esc(c ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

// chip usato da altre pagine
export const aiNote = () => `<p class="small muted ai-note">🤖 ${T("Risposta generata dall'AI: può sbagliare. Per decisioni su soldi e rimborsi decide una persona.")}</p>`;
export { chip };
