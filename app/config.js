// Indirizzo e chiave PUBBLICA del progetto Supabase (le stesse dell'app Android,
// in app/src/main/java/com/printprompt/app/data/SupabaseConfig.kt).
// La chiave "publishable" è fatta per stare nelle app e nei siti: i dati li
// proteggono le regole RLS del database. NON mettere mai qui la chiave segreta.
export const SUPABASE_URL = "https://xedohxavgzvzupabnawr.supabase.co";
export const SUPABASE_KEY = "sb_publishable_dFnK7VuKwQhb3ID-8F-S7A_wtFs_0vq";
export const PHOTO_BUCKET = "printer-photos";
export const PLAY_URL = "https://play.google.com/store/apps/details?id=com.printprompt.app";

// 117 · Avvisi nel browser: lo stesso progetto Firebase dell'app Android (printprompt-f996a).
//   apiKey e appId: Firebase → Impostazioni progetto → Generali → Le tue app → Aggiungi app → Web (</>):
//                   copia "apiKey" e "appId" dal blocco firebaseConfig che ti mostra.
//   vapidKey:       Firebase → Impostazioni progetto → Cloud Messaging → Certificati push web → Genera coppia di chiavi:
//                   copia la chiave (la parte privata resta a Firebase).
// Non sono segreti: dicono solo al browser qual è il progetto. Finché sono vuoti il sito funziona, ma senza avvisi.
export const FIREBASE_WEB = {
  apiKey: "AIzaSyD-yy2KgpIN309XTdA5y1D3S8qc-XJEvv4",
  appId: "1:92030147395:web:e2ac864954f71a52746df6",
  projectId: "printprompt-f996a",
  messagingSenderId: "92030147395",
  vapidKey: "BIjmWaApETWWd-1JoyuHPQMYmeubakZjjfn_n9uGJpd0rR8Zs1hmCy6KECmhU1tVJe1-2bZpJymRpLcfLVPqgbY",
};

// CAPTCHA contro i bot (Cloudflare Turnstile). Vuota = spento. Vedi docs/GUIDA_SICUREZZA.md.
// È la chiave PUBBLICA ("Site Key"): la chiave segreta va solo nelle impostazioni di Supabase.
export const TURNSTILE_SITEKEY = "";

// App per iPhone (91): Apple chiede che, se c'è "Continua con Google", ci sia anche "Accedi con Apple".
// Finché è false, nell'app per iPhone il tasto Google è nascosto (restano email e password).
// Mettilo a true dopo aver acceso il provider Apple su Supabase (vedi GUIDA_IPHONE.md).
export const APPLE_LOGIN = false;
