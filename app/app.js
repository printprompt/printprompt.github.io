// PrintPrompt web — avvio e navigazione. Le pagine stanno in pages/*.js e si caricano solo quando servono.
// Stesso database e stesse funzioni dell'app Android: il sito fa quello che fa l'app.
import { sb, state, t, T, esc, view, leavePage, errText, isGuest, refreshMe } from "./core.js";
import { initI18n } from "./i18n.js";
import { ic } from "./icons.js";

// [indirizzo, modulo, funzione]  — i gruppi (…) diventano gli argomenti della funzione
export const ROUTES = [
  // 113 · Esplora, maker, vetrina
  [/^\/?$/, "explore", "explore"],
  [/^\/cerca$/, "explore", "searchObjects"],
  [/^\/m\/([0-9a-f-]{36})$/i, "explore", "makerPage"],
  [/^\/@([a-z0-9][a-z0-9-]{2,29})$/i, "explore", "handlePage"],
  [/^\/o\/([0-9a-f-]{36})$/i, "explore", "itemPage"],
  [/^\/confronta$/, "explore", "compare"],
  [/^\/catalogo$/, "explore", "catalog"],
  [/^\/stampante\/([^/]+)$/, "explore", "printerModel"],
  // 118 · Amministrazione
  [/^\/admin$/, "admin", "admin"],
  [/^\/admin\/segnalazione\/([a-z_]{3,20})\/([0-9a-f-]{36})\/([0-9a-f-]{36}|-)$/i, "admin", "reportDetail"],
  [/^\/admin\/modello-nuovo$/, "admin", "modelEdit"],
  [/^\/admin\/modello\/([^/]{1,120})$/, "admin", "modelEdit"],
  [/^\/admin\/([a-z]{2,20})$/, "admin", "admin"],
  // 116 · Community
  [/^\/community$/, "community", "community"],
  [/^\/seguiti$/, "community", "feed"],
  [/^\/settimana$/, "community", "showcase"],
  [/^\/forum$/, "community", "forum"],
  [/^\/forum\/([0-9a-f-]{36})$/i, "community", "forumThread"],
  [/^\/libreria$/, "community", "library"],
  [/^\/eventi$/, "community", "events"],
  [/^\/gruppi$/, "community", "cityGroups"],
  [/^\/gruppi\/([^/]{1,120})$/, "community", "cityGroups"],
  [/^\/classifica$/, "community", "leaderboard"],
  [/^\/classifica\/citta$/, "community", "cityLeaderboard"],
  [/^\/sfide$/, "community", "challenges"],
  [/^\/u\/([0-9a-f-]{36})$/i, "community", "publicUser"],
  // 115 · Lato maker
  [/^\/maker\/profilo$/, "maker", "makerProfile"],
  [/^\/maker\/stampante\/(nuova|[0-9a-f-]{36})$/i, "maker", "printerEdit"],
  [/^\/maker\/vetrina$/, "maker", "shopEdit"],
  [/^\/maker\/magazzino$/, "maker", "spools"],
  [/^\/maker\/manutenzione$/, "maker", "maintenance"],
  [/^\/difetti$/, "maker", "defectHelp"],
  [/^\/assistente$/, "maker", "voiceAssistant"],
  [/^\/maker\/inventario$/, "maker", "filamentStock"],
  [/^\/maker\/tariffe$/, "maker", "rates"],
  [/^\/maker\/lavagna$/, "maker", "board"],
  [/^\/maker\/agenda$/, "maker", "agenda"],
  [/^\/maker\/guadagni$/, "maker", "earnings"],
  [/^\/maker\/statistiche$/, "maker", "makerStats"],
  [/^\/maker\/contabilita$/, "maker", "books"],
  [/^\/maker\/subappalti$/, "maker", "subcontracts"],
  [/^\/maker\/team$/, "maker", "team"],
  [/^\/maker\/api$/, "maker", "apiKeys"],
  [/^\/maker\/pro$/, "maker", "makerPro"],
  [/^\/maker\/guide$/, "maker", "makerGuides"],
  [/^\/maker\/tutorial$/, "maker", "makerTutorial"],
  [/^\/cliente\/([0-9a-f-]{36})$/i, "maker", "customerProfile"],
  // 114 · Crea con l'AI
  [/^\/crea$/, "create", "create"],
  [/^\/modelli$/, "create", "myModels"],
  // 113 · Richieste, chat, ordini
  [/^\/richieste$/, "requests", "requestsList"],
  [/^\/chat$/, "requests", "chatsList"],
  [/^\/chat\/([0-9a-f-]{36})$/i, "requests", "requestPage"],
  [/^\/nuova\/([0-9a-f-]{36})$/i, "order", "newRequest"],
  [/^\/aperte$/, "order", "openRequests"],
  [/^\/aperte\/nuova$/, "order", "newOpenRequest"],
  [/^\/pagamenti$/, "order", "payments"],
  [/^\/pagamento\/([0-9a-f-]{36})$/i, "order", "checkout"],
  [/^\/g$/, "order", "groupPage"],
  [/^\/g\/([A-Z0-9]{6})$/i, "order", "groupPage"],
  // 112 · Account
  [/^\/profilo$/, "account", "profile"],
  [/^\/accedi$/, "account", "login"],
  [/^\/password$/, "account", "forgotPassword"],
  [/^\/cambia-password$/, "account", "changePassword"],
  [/^\/sicurezza$/, "account", "security"],
  [/^\/impostazioni$/, "account", "settings"],
  [/^\/preferiti$/, "lists", "favorites"],
  [/^\/bloccati$/, "lists", "blocked"],
  [/^\/invita$/, "lists", "invite"],
  [/^\/desideri$/, "lists", "wishlist"],
  [/^\/collezioni$/, "lists", "collections"],
  [/^\/ricerche$/, "lists", "savedSearches"],
  [/^\/mie-stampe$/, "lists", "printHistory"],
  [/^\/oggetti-salvati$/, "lists", "shopSaved"],
  [/^\/aiuto$/, "lists", "help"],
  [/^\/info$/, "lists", "info"],
  [/^\/materiali$/, "lists", "materials"],
  [/^\/tutorial$/, "lists", "tutorial"],
  [/^\/calcola$/, "lists", "calculator"],
];
// Schede in alto (e in basso sul telefono), come nell'app
export const TABS = [
  ["explore", "#/", "explore", "Esplora"],
  ["requests", "#/richieste", "requests", "Richieste"],
  ["chat", "#/chat", "chat", "Chat"],
  ["profile", "#/profilo", "profile", "Profilo"],
];
const tabOf = (path) => path === "/chat" ? "chat"
  : /^\/(richieste|chat|nuova|aperte|pagament|cliente)/.test(path) ? "requests"
  : /^\/(crea|modelli|libreria)/.test(path) ? "explore"
  : /^\/(profilo|accedi|password|impostazioni|sicurezza|preferiti|bloccati|invita|desideri|collezioni|ricerche|mie-stampe|oggetti-salvati|aiuto|info|materiali|tutorial|calcola|cambia-password|maker\/|community|seguiti|settimana|forum|eventi|gruppi|classifica|sfide|u\/)/.test(path) ? "profile"
  : /^\/admin/.test(path) ? "admin"
  : "explore";

function drawNav() {
  const nav = document.querySelector(".top nav");
  const bottom = document.getElementById("tabbar");
  const html = (cls) => TABS.map(([k, h, i, l]) => `<a href="${h}" data-nav="${k}" class="${cls}"><span class="ti">${ic(i, 20)}</span><span>${esc(t(l))}</span></a>`).join("")
    + (state.me?.is_admin ? `<a href="#/admin" data-nav="admin" class="${cls}"><span class="ti">${ic("shield", 20)}</span><span>${T("Admin")}</span></a>` : "");
  const lang = nav.querySelector("#lang");
  nav.innerHTML = html("");
  if (lang) nav.appendChild(lang);
  if (bottom) bottom.innerHTML = html("tab");
  highlight();
}
function highlight() {
  const key = tabOf((location.hash || "#/").slice(1).split("?")[0]);
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === key));
}

async function route() {
  leavePage();
  const path = (location.hash || "#/").slice(1).split("?")[0] || "/";
  highlight();
  for (const [re, mod, fn] of ROUTES) {
    const m = path.match(re);
    if (!m) continue;
    view().innerHTML = `<p class="center muted">${esc(t("Carico…"))}</p>`;
    try {
      const page = await import(`./pages/${mod}.js`);
      await page[fn](...m.slice(1));
    } catch (e) {
      console.error(e);
      view().innerHTML = `<p class="center">${esc(errText(e))}</p><p class="center"><a href="#/">${T("Torna a Esplora")}</a></p>`;
    }
    window.scrollTo(0, 0);
    return;
  }
  view().innerHTML = `<p class="center">${T("Pagina non trovata.")} <a href="#/">${T("Torna a Esplora")}</a></p>`;
}

// Aspetto scelto nelle Impostazioni: tema, dimensione del testo, contrasto alto
function applyLook() {
  const root = document.documentElement;
  let theme = "system", font = "1", contrast = false;
  try { theme = localStorage.getItem("pp_theme") || "system"; font = localStorage.getItem("pp_font") || "1"; contrast = localStorage.getItem("pp_contrast") === "1"; } catch (_) {}
  if (theme === "system") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", theme);
  root.style.setProperty("--fs", font);
  root.toggleAttribute("data-contrast", contrast);
}

// ---------------------------------------------------------------- avvio
state.routes = ROUTES;
applyLook();
document.addEventListener("pp:look", applyLook);
await initI18n();
const { data } = await sb.auth.getSession();
state.session = data.session;
if (!state.session) {
  // Un visitatore entra come ospite (come "Continua senza account" nell'app) per poter leggere i dati
  const r = await sb.auth.signInAnonymously();
  if (!r.error) state.session = r.data.session;
}
(await import("./pages/account.js")).finishAuthRedirect();
sb.auth.onAuthStateChange((e, s) => {
  state.session = s;
  if (e === "SIGNED_IN" || e === "SIGNED_OUT") refreshMe().then(drawNav).catch(() => {});
  if (e === "SIGNED_IN") import("./push.js").then((p) => p.startup()).catch(() => {});
  if (e === "PASSWORD_RECOVERY") { sessionStorage.setItem("pp_recovery", "1"); location.hash = "#/password"; }
});
document.addEventListener("pp:auth", () => refreshMe().then(drawNav).catch(() => {}));
document.addEventListener("pp:me", drawNav);
window.addEventListener("hashchange", route);
drawNav();
if (!isGuest()) refreshMe().catch(() => {});
route();
import("./push.js").then((p) => p.startup()).catch(() => {});   // 117 · avvisi sul dispositivo
import("./crash.js").then((c) => c.initCrashReports()).catch(() => {});   // 118 · errori del sito nel registro Crash
