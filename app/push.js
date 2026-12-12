// PrintPrompt web — 117 · Avvisi sul dispositivo (notifiche del browser), come Push.kt e NotificationsUi.kt nell'app.
// Usa lo stesso progetto Firebase dell'app Android: il token del browser finisce nella stessa tabella (push_register)
// e la funzione "push" avvisa telefoni e browser insieme. L'avviso lo mostra sw.js, tradotto nella lingua del sito.
// Finché in config.js mancano i dati web di Firebase, il sito funziona lo stesso ma senza avvisi.
import { FIREBASE_WEB } from "./config.js";
import { t, T, rpc, toast, errText, isGuest, myId } from "./core.js";
import { lang } from "./i18n.js";

const FB = "./vendor/firebase.js";   // firebase 10.14.1 (app + messaging) copiato nel sito
const PREFS = "printprompt-prefs";        // la lingua e le chat silenziate, lette da sw.js
const K = { token: "pp_push_token", off: "pp_push_off", reg: "pp_push_reg", closed: "pp_push_card_closed", mute: "pp_chat_mute" };
const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {} };

export const configured = () => !!(FIREBASE_WEB && FIREBASE_WEB.apiKey && FIREBASE_WEB.appId && FIREBASE_WEB.vapidKey && FIREBASE_WEB.projectId && FIREBASE_WEB.messagingSenderId);
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

/** Com'è messo questo dispositivo: off · ios · unsupported · denied · ask · on */
export function status() {
  if (!configured() || isGuest()) return "off";
  if (isIos() && !standalone()) return "ios";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && !get(K.off) ? "on" : "ask";
}

// ---------------------------------------------------------------- chat silenziate (ChatMute nell'app)
const muted = () => { try { return JSON.parse(get(K.mute) || "[]"); } catch (_) { return []; } };
export const isMuted = (id) => muted().includes(id);
export function setMuted(id, on) {
  const l = muted().filter((x) => x !== id);
  if (on) l.push(id);
  set(K.mute, JSON.stringify(l.slice(-500)));
  savePrefs();
}
/** sw.js non vede localStorage: gli lasciamo lingua e chat silenziate nella cache. */
export function savePrefs() {
  if (!("caches" in window)) return;
  caches.open(PREFS).then((c) => c.put("./__prefs", new Response(JSON.stringify({ lang, muted: muted() }), { headers: { "Content-Type": "application/json" } }))).catch(() => {});
}

// ---------------------------------------------------------------- Firebase
let fb = null;
async function messaging() {
  if (fb) return fb;
  const [app, m] = await Promise.all([import(FB), import(FB)]);
  if (!(await m.isSupported())) throw new Error("PP: " + t("Questo browser non può ricevere avvisi."));
  const { apiKey, appId, projectId, messagingSenderId } = FIREBASE_WEB;
  const a = app.getApps()[0] || app.initializeApp({ apiKey, appId, projectId, messagingSenderId });
  fb = { m, msg: m.getMessaging(a) };
  return fb;
}
/** Chiede a Firebase l'indirizzo di questo browser e lo salva con l'account (come Push.register). */
async function register() {
  const { m, msg } = await messaging();
  const token = await m.getToken(msg, { vapidKey: FIREBASE_WEB.vapidKey, serviceWorkerRegistration: await navigator.serviceWorker.ready });
  if (!token) throw new Error("PP: " + t("Avvisi non attivati: riprova tra poco."));
  const old = get(K.token);
  if (old && old !== token) await rpc("push_unregister", { p_token: old }).catch(() => {});
  await rpc("push_register", { p_token: token, p_language: lang });
  set(K.token, token);
  set(K.reg, `${myId()}|${lang}|${new Date().toISOString().slice(0, 10)}`);
  savePrefs();
  return token;
}

/** All'avvio e dopo l'accesso: se gli avvisi sono già permessi, rinnova il token (una volta al giorno). */
// 53 · iPhone/iPad: una volta sola, un invito discreto ad aggiungere PrintPrompt alla schermata Home
function iosBanner() {
  if (window.ppIosBanner || !isIos() || standalone() || localStorage.getItem("pp_ios_banner")) return;
  window.ppIosBanner = true;
  const b = document.createElement("div");
  b.className = "ios-banner";
  b.innerHTML = `<span>📲 ${T("Usa PrintPrompt come un'app: tocca Condividi e poi «Aggiungi alla schermata Home». Così ricevi anche gli avvisi.")}</span><button class="btn ghost small" aria-label="${T("Chiudi")}">✕</button>`;
  b.querySelector("button").onclick = () => { localStorage.setItem("pp_ios_banner", "1"); b.remove(); };
  document.body.appendChild(b);
}

export async function startup() {
  try { iosBanner(); } catch {}
  savePrefs();
  listen();
  if (status() !== "on") return;
  if (get(K.reg) === `${myId()}|${lang}|${new Date().toISOString().slice(0, 10)}` && get(K.token)) return;
  try { await register(); } catch (e) { console.warn("push", e); }
}
/** Chiede il permesso e attiva gli avvisi. true se sono attivi. */
export async function enable() {
  if (!supported()) { toast(t("Questo browser non può ricevere avvisi.")); return false; }
  const p = await Notification.requestPermission();
  if (p !== "granted") { toast(p === "denied" ? t("Avvisi bloccati: riattivali dalle impostazioni del browser.") : t("Avvisi non attivati")); return false; }
  set(K.off, null);
  try { await register(); toast(t("Avvisi attivi su questo dispositivo")); return true; } catch (e) { toast(errText(e)); return false; }
}
/** Spegne gli avvisi solo su questo browser. */
export async function disable() {
  const token = get(K.token);
  set(K.off, "1"); set(K.token, null); set(K.reg, null);
  if (token) await rpc("push_unregister", { p_token: token }).catch(() => {});
  try { const { m, msg } = await messaging(); await m.deleteToken(msg); } catch (_) {}
  toast(t("Avvisi spenti su questo dispositivo"));
}
/** Uscendo dall'account: questo browser non deve più ricevere gli avvisi di quell'account. */
export async function forget() {
  const token = get(K.token);
  set(K.token, null); set(K.reg, null);
  if (token) await rpc("push_unregister", { p_token: token }).catch(() => {});
}

let listening = false;
/** Toccando un avviso, sw.js chiede alla pagina già aperta di andare alla chat giusta. */
function listen() {
  if (listening || !("serviceWorker" in navigator)) return;
  listening = true;
  navigator.serviceWorker.addEventListener("message", (e) => {
    const h = e.data?.type === "pp-open" ? e.data.hash : null;
    if (typeof h === "string" && /^#\/[\w\-/?=&%.]*$/.test(h)) location.hash = h;
  });
}

// ---------------------------------------------------------------- "Attiva gli avvisi" (Richieste e Profilo maker)
const IOS_TEXT = "Su iPhone e iPad gli avvisi arrivano solo se apri PrintPrompt dalla schermata Home: tocca Condividi e poi «Aggiungi alla schermata Home».";
export function promptCard(el) {
  if (!el) return;
  const s = status();
  if (["off", "on", "unsupported"].includes(s) || get(K.closed)) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="card push-card"><h2>🔔 ${T("Attiva gli avvisi")}</h2>
    <p>${s === "ios" ? T(IOS_TEXT) : s === "denied" ? T("Gli avvisi sono bloccati per questo sito: riattivali dalle impostazioni del browser (il lucchetto accanto all'indirizzo), poi ricarica la pagina.")
      : T("Ti avvisiamo subito quando arriva una richiesta, un'offerta o un messaggio, anche ad app chiusa.")}</p>
    <div class="row">${s === "ask" ? `<button class="btn" data-on>${T("Attiva gli avvisi")}</button>` : ""}<button class="btn ghost" data-later>${T("Non ora")}</button></div></div>`;
  el.querySelector("[data-on]")?.addEventListener("click", async (e) => { e.currentTarget.disabled = true; if (await enable()) el.innerHTML = ""; else promptCard(el); });
  el.querySelector("[data-later]").onclick = () => { set(K.closed, "1"); el.innerHTML = ""; };
}

// ---------------------------------------------------------------- Impostazioni: avvisi e installazione su questo dispositivo
export function deviceCard(el) {
  if (!el) return;
  const s = status(), inst = window.ppInstall;
  const push = s === "off" ? "" : `<h2>${T("Avvisi su questo dispositivo")}</h2>
    ${s === "on" ? `<p>✓ ${T("Attivi: ricevi gli avvisi anche a sito chiuso.")}</p><p class="small muted">${T("Di notte, negli orari «non disturbare», gli avvisi arrivano senza suono.")}</p>
        <div class="row"><button class="btn ghost small" data-test>${T("Prova un avviso")}</button><button class="btn ghost small" data-off>${T("Disattiva su questo dispositivo")}</button></div>`
      : s === "ask" ? `<p class="small muted">${T("Ti avvisiamo subito quando arriva una richiesta, un'offerta o un messaggio, anche ad app chiusa.")}</p><button class="btn small" data-on>${T("Attiva gli avvisi")}</button>`
      : s === "denied" ? `<p class="small">${T("Gli avvisi sono bloccati per questo sito: riattivali dalle impostazioni del browser (il lucchetto accanto all'indirizzo), poi ricarica la pagina.")}</p>`
      : s === "ios" ? `<p class="small">${T(IOS_TEXT)}</p>` : `<p class="small muted">${T("Questo browser non può ricevere avvisi.")}</p>`}`;
  const install = standalone() ? "" : inst ? `<h2>${T("Installa PrintPrompt")}</h2><p class="small muted">${T("Lo apri dalla schermata Home o dal menu Start come un'app, anche con rete debole.")}</p><button class="btn small" data-install>${T("Installa")}</button>`
    : isIos() && s !== "ios" ? `<h2>${T("Installa PrintPrompt")}</h2><p class="small">${T(IOS_TEXT)}</p>` : "";
  const big = document.documentElement.classList.contains("big-text");
  const a11y = `<h2>${T("Leggibilità")}</h2><label class="row"><input type="checkbox" data-big${big ? " checked" : ""}> ${T("Testo più grande")}</label>`;
  el.hidden = false;
  el.innerHTML = push + install + a11y;
  el.querySelector("[data-big]")?.addEventListener("change", (e) => { const on = e.currentTarget.checked; document.documentElement.classList.toggle("big-text", on); localStorage.setItem("pp_big_text", on ? "1" : "0"); });
  el.querySelector("[data-on]")?.addEventListener("click", async (e) => { e.currentTarget.disabled = true; await enable(); deviceCard(el); });
  el.querySelector("[data-off]")?.addEventListener("click", async (e) => { e.currentTarget.disabled = true; await disable(); deviceCard(el); });
  el.querySelector("[data-test]")?.addEventListener("click", async () => {
    try { (await navigator.serviceWorker.ready).showNotification("PrintPrompt", { body: t("Gli avvisi funzionano: li vedrai così."), icon: "./icon-192.png", tag: "pp-test", data: { hash: "#/impostazioni" } }); }
    catch (e) { toast(errText(e)); }
  });
  el.querySelector("[data-install]")?.addEventListener("click", async () => {
    const p = window.ppInstall; if (!p) return;
    window.ppInstall = null; p.prompt();
    const r = await p.userChoice.catch(() => null);
    if (r?.outcome === "accepted") toast(t("PrintPrompt installato"));
    deviceCard(el);
  });
}
