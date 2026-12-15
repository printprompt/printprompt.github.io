// PrintPrompt web — 114 · parlare con le funzioni AI del server (ai-model e ai-assist), come AiClient e AiAssist nell'app.
// La chiave di Claude sta solo nei segreti di Supabase: il sito manda il tuo accesso, il server controlla limiti e budget.
import { sb } from "./core.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
import { lang } from "./i18n.js";

async function post(fn, body) {
  const { data } = await sb.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error("PP: Sessione scaduta: esci e accedi di nuovo.");
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), fn === "ai-model" ? 170000 : 90000);
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
      method: "POST", signal: ctl.signal,
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return [res.status, await res.text()];
  } catch (e) {
    if (e.name === "AbortError") return [504, ""];
    throw new Error("PP: Connessione assente: controlla internet e riprova.");
  } finally { clearTimeout(tm); }
}
async function call(fn, body, notFound) {
  const full = { ...body, language: lang };
  let [status, text] = await post(fn, full);
  if (status === 401) {
    // l'accesso può essere scaduto mentre la pagina era aperta: lo rinnovo e riprovo
    await sb.auth.refreshSession().catch(() => {});
    [status, text] = await post(fn, full);
  }
  if (status >= 200 && status < 300) return JSON.parse(text);
  let msg = null;
  try { msg = JSON.parse(text)?.error; } catch (_) {}
  throw new Error(typeof msg === "string" && msg.startsWith("PP:") ? msg
    : status === 404 ? notFound
    : status === 401 ? "PP: Sessione scaduta: esci e accedi di nuovo."
    : status === 546 || status === 504 ? "PP: L'AI ci ha messo troppo a rispondere: riprova con una richiesta più semplice."
    : fn === "ai-model" ? `PP: L'assistente AI non risponde (errore ${status}). Riprova tra poco.` : `PP: L'AI non risponde (errore ${status}). Riprova tra poco.`);
}

/** kind: "create", "edit", "answer" o "repair". Risponde { status, title, message, scad, remaining }. */
export const aiModel = ({ kind, prompt = "", code = "", error = "", history = [], designId, photoPath }) =>
  call("ai-model", { kind, prompt, code: code || "", error: error || "", design_id: designId, ...(photoPath ? { photo_path: photoPath } : {}), history: history.slice(-10) },
    "PP: L'assistente AI non è ancora attivo sul server (manca la funzione ai-model).");

/** Le piccole cose dell'AI: material, describe, replies, summary, translate, ask_file, photo_check, edit_stl. */
export const aiAssist = (task, body) => call("ai-assist", { task, ...body }, "PP: Questa funzione dell'AI non è ancora attiva sul server (manca ai-assist).")
  // migliorie 56 (92): dopo una risposta, "Ti è stata utile?" 👍 👎
  .then((r) => { import("./pages/extra56.js").then((x) => x.askAiVote(task)).catch(() => {}); return r; });

/** Righe della chat per replies/summary (ultime 40, max 400 caratteri). */
export const chatLines = (msgs, me) => msgs.filter((m) => (m.kind || "text") === "text" && (m.body || "").trim()).slice(-40).map((m) => ({ mine: m.sender_id === me, text: String(m.body).slice(0, 400) }));
