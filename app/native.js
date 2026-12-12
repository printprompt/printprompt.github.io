/**
 * App per iPhone (idea 91): lo stesso sito gira dentro un guscio nativo (Capacitor).
 * Qui le poche cose che nell'app vanno fatte diversamente dal browser:
 *  - le pagine esterne (pagamento Stripe, accesso con Google/Apple) si aprono in una finestra
 *    di Safari dentro l'app, poi si torna all'app;
 *  - il ritorno dall'accesso arriva come printprompt://login?code=…
 * Sul sito normale non fa nulla.
 */
const Cap = window.Capacitor;
export const isNative = !!Cap?.isNativePlatform?.();
export const isIOS = isNative && Cap?.getPlatform?.() === "ios";

const plugin = (name) => Cap?.Plugins?.[name] || Cap?.registerPlugin?.(name);

/** Apre un indirizzo esterno: nell'app in una finestra Safari interna, sul sito come prima. */
export async function openExternal(url, { newTab = false } = {}) {
  if (isNative) {
    try { await plugin("Browser").open({ url, presentationStyle: "popover" }); return; } catch (_) { /* sotto */ }
  }
  if (newTab) window.open(url, "_blank", "noopener");
  else location.href = url;
}

/**
 * Da chiamare una volta all'avvio dell'app (app.js).
 * onBack: cosa fare quando l'utente chiude la finestra di Safari (es. ricaricare la pagina del pagamento).
 */
export function initNative({ sb, onBack }) {
  if (!isNative) return;
  document.documentElement.classList.add("native", isIOS ? "ios" : "android");
  const App = plugin("App");
  const Browser = plugin("Browser");
  App?.addListener?.("appUrlOpen", async ({ url }) => {
    if (!url || !url.startsWith("printprompt://")) return;
    const u = new URL(url.replace("printprompt://", "https://printprompt.local/"));
    const code = u.searchParams.get("code");
    const hash = new URLSearchParams(u.hash.slice(1));
    try {
      if (code) await sb.auth.exchangeCodeForSession(code);
      else if (hash.get("access_token")) await sb.auth.setSession({ access_token: hash.get("access_token"), refresh_token: hash.get("refresh_token") || "" });
    } catch (e) { console.error("login", e); }
    try { await Browser?.close?.(); } catch (_) {}
    document.dispatchEvent(new Event("pp:auth"));
    if (location.hash.startsWith("#/accedi")) location.hash = "#/";
  });
  Browser?.addListener?.("browserFinished", () => { try { onBack?.(); } catch (_) {} });
  // tornando all'app dopo un po': aggiorno la pagina (pagamenti, chat…)
  App?.addListener?.("resume", () => { try { onBack?.(); } catch (_) {} });
}

/** Accesso con Google o Apple: nell'app passa dalla finestra Safari e torna con printprompt://login. */
export async function oauthLogin(sb, provider, webRedirect) {
  if (!isNative) {
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: webRedirect } });
    if (error) throw error;
    return;
  }
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: "printprompt://login", skipBrowserRedirect: true } });
  if (error) throw error;
  await openExternal(data.url);
}
