// PrintPrompt web — parti comuni a tutte le pagine: collegamento a Supabase, sessione,
// testi tradotti, formati, finestre di dialogo, foto. Stessa logica dell'app Android.
import { createClient } from "./vendor/supabase.js";
import { SUPABASE_URL, SUPABASE_KEY, PHOTO_BUCKET, PLAY_URL, TURNSTILE_SITEKEY } from "./config.js";
import { t, tServer, lang, locale } from "./i18n.js";
export { t, tServer, lang, locale, SUPABASE_URL, SUPABASE_KEY, PHOTO_BUCKET, PLAY_URL };

// L'indirizzo di ritorno (accesso con Google, link delle email) va letto prima che Supabase lo ripulisca
export const BOOT = { search: location.search, hash: location.hash };
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
});

/** Chi sta usando il sito: sessione, risposta di me(), profilo maker. */
export const state = { session: null, me: null, maker: undefined, unread: 0 };
/** Le pagine che il sito sa già aprire (le registra app.js): i collegamenti alle altre restano nascosti. */
export const hasRoute = (hash) => { const path = String(hash).replace(/^#/, "").split("?")[0] || "/"; return (state.routes || []).some(([re]) => re.test(path)); };
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isGuest = () => !state.session || !!state.session.user?.is_anonymous;
export const myId = () => state.session?.user?.id || null;
export const myEmail = () => state.session?.user?.email || "";

// ---------------------------------------------------------------- testo e formati
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** Testo scritto da un utente: non va mai tradotto. */
export const u = (s) => `<span translate="no">${esc(s)}</span>`;
/** Testo dell'interfaccia, tradotto ed escapato. */
export const T = (key, ...args) => esc(t(key, ...args));
export const num = (v, d = 2) => (v == null || !Number.isFinite(+v) ? "" : Number(v).toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }));
export const euro = (v) => (v == null || v === "" ? "" : num(v, 2) + " €");
export const parseDecimal = (s) => { const v = parseFloat(String(s ?? "").trim().replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : null; };
export const fmtDay = (iso) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString(locale(), { day: "numeric", month: "short", year: new Date(iso).getFullYear() !== new Date().getFullYear() ? "numeric" : undefined }) : "");
export const fmtLongDay = (iso) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" }) : "");
export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) : "");
export const fmtDateTime = (iso) => (iso ? `${fmtDay(iso)} ${fmtTime(iso)}` : "");
/** "adesso", "5 min fa", "ieri"… come formatWhen nell'app */
export function fmtWhen(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return t("adesso");
  if (s < 3600) return t("{0} min fa", Math.floor(s / 60));
  if (s < 86400) return t("{0} h fa", Math.floor(s / 3600));
  if (s < 172800) return t("ieri");
  return fmtDay(iso);
}
export const fmtMinutes = (m) => { const tot = Math.round(m || 0), h = Math.floor(tot / 60), mi = tot % 60; return h > 0 ? `${h} h ${String(mi).padStart(2, "0")} min` : `${mi} min`; };
export const km = (d) => (d == null ? "" : d < 1 ? Math.round(d * 1000) + " m" : num(d, 1) + " km");
export const stars = (r) => "★".repeat(Math.round(r || 0)) + "☆".repeat(5 - Math.round(r || 0));
export const initials = (n) => esc(String(n || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase());
export const photo = (p, bucket = PHOTO_BUCKET) => (p && /^https?:\/\//.test(p) ? p : p ? `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${String(p).split("/").map(encodeURIComponent).join("/")}` : null);
/** Migliorie 53 (93): foto con miniatura per i telefoni e foto intera per gli schermi grandi (se la miniatura manca si carica l'intera). */
export const thumb = (p) => (p && !/^https?:\/\//.test(p) && /\.jpg$/.test(p) ? photo(p.replace(/\.jpg$/, "-400.webp")) : photo(p));
export const img = (p, style = "", sizes = "(max-width: 600px) 50vw, 400px") => (p
  ? `<img src="${esc(thumb(p))}" srcset="${esc(thumb(p))} 400w, ${esc(photo(p))} 1600w" sizes="${esc(sizes)}" data-full="${esc(photo(p))}" alt="" loading="lazy" style="${esc(style)}">` : "");
export const avatar = (name, path, big = false) =>
  path ? `<img class="avatar${big ? " big" : ""}" src="${esc(photo(path))}" alt="" loading="lazy">` : `<div class="avatar${big ? " big" : ""}" translate="no">${initials(name)}</div>`;
export const plural = (n, one, many) => (n === 1 ? t(one, n) : t(many, n));

/** Stati di una richiesta, come nell'app. */
export const STATUS = {
  inquiry: "Domanda", sent: "In attesa di offerta", offered: "Offerta da confermare", accepted: "Confermata",
  printing: "In stampa", ready: "Pronta", shipped: "Spedita", completed: "Consegnata", declined: "Rifiutata", cancelled: "Annullata",
};
export const statusText = (s) => t(STATUS[s] || s);
export const statusPill = (s) => `<span class="pill st-${esc(s)}">${esc(statusText(s))}</span>`;

// ---------------------------------------------------------------- errori (come friendlyError nell'app)
export function errText(e) {
  const m = String(e?.message || e?.error_description || e?.msg || e || "");
  const pp = m.match(/PP: ([^"\n]+)/);
  if (pp) return tServer(pp[1].trim());
  const has = (...k) => k.some((x) => m.toLowerCase().includes(x.toLowerCase()));
  if (has("Failed to fetch", "NetworkError", "Load failed", "network")) return t("Connessione assente o server non raggiungibile. Riprova.");
  if (has("invalid_credentials", "Invalid login credentials")) return t("Email o password errati.");
  if (has("email_not_confirmed", "Email not confirmed")) return t("Devi prima confermare l'email: apri il link che ti abbiamo mandato.");
  if (has("user_already_exists", "already registered")) return t("Esiste già un account con questa email: accedi.");
  if (has("same_password", "should be different")) return t("La nuova password deve essere diversa dalla precedente.");
  if (has("weak_password", "Password should be")) return t("Password troppo debole: usa almeno 8 caratteri con lettere e numeri.");
  if (has("otp_expired", "expired or is invalid", "Token has expired")) return t("Codice non valido o scaduto. Richiedine uno nuovo.");
  if (has("rate limit", "too many")) return t("Troppi tentativi ravvicinati: riprova tra qualche minuto.");
  if (has("duplicate key", "23505")) return t("Esiste già un elemento con questi dati.");
  if (has("row-level security", "42501", "permission denied")) return t("Operazione non permessa per il tuo account.");
  if (has("Could not find the function", "PGRST202")) return t("Il database non è aggiornato: esegui l'ultimo script SQL su Supabase.");
  if (has("JWT expired", "session_not_found")) return t("Sessione scaduta: esci e accedi di nuovo.");
  return m ? m.split("\n")[0].slice(0, 160) : t("Errore imprevisto. Riprova.");
}

export async function rpc(name, params = {}) {
  const { data, error } = await sb.rpc(name, params);
  if (error) throw error;
  return data;
}
/** Come rpc, ma se la funzione non c'è ancora (SQL non eseguito) restituisce il valore di riserva. */
export async function rpcOr(name, params, fallback) {
  try { return await rpc(name, params); } catch (_) { return fallback; }
}
export async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------- pagina corrente
export const view = () => document.getElementById("view");
let timers = [], cleanups = [];
export function every(ms, fn) { const id = setInterval(fn, ms); timers.push(id); return id; }
export function onLeave(fn) { cleanups.push(fn); }
export function leavePage() {
  timers.forEach(clearInterval); timers = [];
  cleanups.forEach((f) => { try { f(); } catch (_) {} }); cleanups = [];
  document.querySelectorAll(".dialog").forEach((d) => d.remove());
}
export const $ = (id) => document.getElementById(id);
export function setTitle(s) { document.title = s ? `${s} – PrintPrompt` : "PrintPrompt – " + t("Stampa 3D vicino a te"); }
export function go(hash) { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = hash; }

export function toast(text) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (el.hidden = true), 4000);
}

/** Barra con la freccia indietro e il titolo, come BackTopBar nell'app. */
export const backBar = (title, back = "#/profilo", right = "") =>
  `<div class="backbar"><a class="btn ghost small" href="${esc(back)}" aria-label="${T("Indietro")}">←</a><h1 class="grow">${esc(title)}</h1>${right}</div>`;
export const empty = (icon, title, body = "", action = "") =>
  `<div class="empty"><div class="empty-ico">${icon}</div><h2>${esc(title)}</h2>${body ? `<p class="muted">${esc(body)}</p>` : ""}${action}</div>`;
export const loading = (text) => `<p class="center muted">${esc(text || t("Carico…"))}</p>`;
export const chip = (text, cls = "") => `<span class="chip ${cls}">${text}</span>`;

/** Un elenco di voci cliccabili (come le righe del Profilo nell'app). */
export const item = (href, icon, title, sub = "", right = "") =>
  `<a class="mrow" href="${esc(href)}"><span class="mrow-ico">${icon}</span><span class="grow"><strong>${esc(title)}</strong>${sub ? `<br><span class="small muted">${esc(sub)}</span>` : ""}</span>${right}<span class="muted">›</span></a>`;

// ---------------------------------------------------------------- finestre
/** Apre una finestra; restituisce l'elemento (con .close()). */
export function dialog(html, { wide = false, onClose } = {}) {
  const d = document.createElement("div");
  d.className = "dialog";
  d.innerHTML = `<div class="card${wide ? " wide" : ""}" role="dialog" aria-modal="true">${html}</div>`;
  d.close = () => { d.remove(); onClose?.(); };
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  d.addEventListener("keydown", (e) => { if (e.key === "Escape") d.close(); });
  document.body.appendChild(d);
  setTimeout(() => d.querySelector("input,textarea,select,button")?.focus(), 30);
  return d;
}
/** Domanda sì/no, come ConfirmDialog. */
export function confirmBox({ title, text = "", ok = t("Conferma"), cancel = t("Annulla"), danger = false }) {
  return new Promise((resolve) => {
    const d = dialog(`<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ""}
      <div class="row end"><button class="btn ghost" data-no>${esc(cancel)}</button><button class="btn${danger ? " danger" : ""}" data-ok>${esc(ok)}</button></div>`,
      { onClose: () => resolve(false) });
    d.querySelector("[data-no]").onclick = () => d.close();
    d.querySelector("[data-ok]").onclick = () => { d.remove(); resolve(true); };
  });
}
/**
 * Modulo in una finestra. fields: [{ id, label, type: text|textarea|number|select|date|checkbox|email|password,
 * value, required, max, min, step, options: [[valore, etichetta]], hint }]. Restituisce i valori o null.
 */
export function formBox({ title, text = "", fields, ok = t("Salva"), danger = false, validate }) {
  return new Promise((resolve) => {
    const f = (x) => {
      const id = `fb-${x.id}`;
      const lab = x.label ? `<label for="${id}">${esc(x.label)}</label>` : "";
      const hint = x.hint ? `<p class="small muted">${esc(x.hint)}</p>` : "";
      const req = x.required ? " required" : "";
      if (x.type === "textarea") return `${lab}<textarea id="${id}" maxlength="${x.max || 2000}"${req} rows="${x.rows || 3}">${esc(x.value ?? "")}</textarea>${hint}`;
      if (x.type === "select") return `${lab}<select id="${id}">${(x.options || []).map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(x.value ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>${hint}`;
      if (x.type === "checkbox") return `<label class="check"><input type="checkbox" id="${id}"${x.value ? " checked" : ""}> ${esc(x.label)}</label>${hint}`;
      return `${lab}<input id="${id}" type="${x.type || "text"}" value="${esc(x.value ?? "")}"${x.max ? ` maxlength="${x.max}"` : ""}${x.min != null ? ` min="${x.min}"` : ""}${x.maxv != null ? ` max="${x.maxv}"` : ""}${x.step ? ` step="${x.step}"` : ""}${x.placeholder ? ` placeholder="${esc(x.placeholder)}"` : ""}${req}>${hint}`;
    };
    const d = dialog(`<form><h2>${esc(title)}</h2>${text ? `<p class="muted">${esc(text)}</p>` : ""}${fields.map(f).join("")}
      <p class="small bad" data-err hidden></p>
      <div class="row end"><button type="button" class="btn ghost" data-no>${T("Annulla")}</button><button class="btn${danger ? " danger" : ""}">${esc(ok)}</button></div></form>`,
      { onClose: () => resolve(null) });
    d.querySelector("[data-no]").onclick = () => d.close();
    d.querySelector("form").onsubmit = (ev) => {
      ev.preventDefault();
      const out = {};
      for (const x of fields) {
        const el = d.querySelector(`#fb-${x.id}`);
        out[x.id] = x.type === "checkbox" ? el.checked : x.type === "number" ? parseDecimal(el.value) : el.value.trim();
      }
      const err = validate?.(out);
      if (err) { const e = d.querySelector("[data-err]"); e.textContent = err; e.hidden = false; return; }
      d.remove();
      resolve(out);
    };
  });
}

// ---------------------------------------------------------------- account
export function needAccount(reason) {
  if (!isGuest()) return false;
  toast(reason || t("Serve un account gratuito."));
  location.hash = "#/accedi?next=" + encodeURIComponent(location.hash);
  return true;
}
/** Per le pagine che richiedono un account vero: mostra l'invito ad accedere. */
export function requireAccount(text) {
  if (!isGuest()) return false;
  view().innerHTML = `<div class="center card narrow"><h1>${T("Serve un account")}</h1><p class="muted">${esc(text || t("Accedi o registrati gratis per usare questa parte."))}</p>
    <a class="btn" href="#/accedi?next=${encodeURIComponent(location.hash)}">${T("Accedi")}</a></div>`;
  return true;
}
export async function refreshMe() {
  if (isGuest()) { state.me = null; state.maker = null; return null; }
  state.me = await rpcOr("me", {}, null);
  const r = await sb.from("makers").select("*").eq("id", myId()).maybeSingle();
  state.maker = r.data || null;
  document.dispatchEvent(new CustomEvent("pp:me"));
  return state.me;
}

/** Avvisa l'altra persona sul telefono (stessa funzione "push" usata dall'app). */
export function notify(requestId) {
  pushCall({ request_id: requestId });
}
/** Chiama la funzione "push": { request_id } · { open_request_id } (maker vicini) · { notices: true } (dopo l'admin). */
export function pushCall(body) {
  if (!state.session?.access_token) return;
  fetch(`${SUPABASE_URL}/functions/v1/push`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${state.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {});
}
/** Chiama una funzione Edge con l'accesso dell'utente. */
export async function edge(name, body) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${state.session?.access_token || SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = { error: text }; }
  if (!res.ok) throw new Error(data?.error?.message || data?.error || data?.message || `HTTP ${res.status}`);
  return data;
}

// ---------------------------------------------------------------- foto
/** Riduce una foto (lato lungo max 1600 px, JPEG) e la carica nella cartella dell'utente. */
export async function uploadPhoto(file, folder = "", { bucket = PHOTO_BUCKET, maxSide = 1600 } = {}) {
  if (!file) return null;
  if (!/^image\//.test(file.type)) throw new Error("PP: " + t("Scegli una foto (JPG o PNG)."));
  const bmp = await createImageBitmap(file).catch(() => null);
  let blob = file;
  if (bmp) {
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
  }
  const path = `${myId()}/${folder ? folder + "/" : ""}${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  if (bmp) import("./pages/extra56.js").then((x) => x.saveThumb(bmp, path)).catch(() => {});   // migliorie 56 (96): anteprima sfocata
  // Migliorie 53 (94): miniatura WebP da 400 px accanto alla foto (Supabase le crea solo nel piano a pagamento)
  if (bmp && bucket === PHOTO_BUCKET) {
    try {
      const k = Math.min(1, 400 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const small = await new Promise((r) => c.toBlob(r, "image/webp", 0.8));
      if (small && small.type === "image/webp") await sb.storage.from(bucket).upload(path.replace(/\.jpg$/, "-400.webp"), small, { contentType: "image/webp" });
    } catch (_) {}
  }
  return path;
}
export function pickFile(accept) {
  // Migliorie 55 (40): un file arrivato con "Condividi → PrintPrompt" si usa alla prima scelta del file
  if (state.sharedFile) { const f = state.sharedFile; state.sharedFile = null; return Promise.resolve(f); }
  return new Promise((resolve) => {
    const i = document.createElement("input");
    i.type = "file"; i.accept = accept || "";
    i.onchange = () => resolve(i.files[0] || null);
    i.click();
  });
}
export function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
export async function share(title, url, text) {
  if (navigator.share) return navigator.share(text ? { title, text, url } : { title, url }).catch(() => {});
  await navigator.clipboard?.writeText(text ? text + "\n" + url : url);
  toast(t("Link copiato"));
}
/** Collega i pulsanti con data-act="nome" alle funzioni di actions. */
export function wire(root, actions) {
  root.querySelectorAll("[data-act]").forEach((el) => {
    const fn = actions[el.dataset.act];
    if (fn) el.onclick = (ev) => { ev.preventDefault(); fn(el.dataset.id, el, ev); };
  });
}
/** Esegue un'azione mostrando "Attendi…" e l'esito. */
export async function act(button, fn, done) {
  const b = button && button.tagName ? button : null;
  const old = b?.textContent;
  if (b) { b.disabled = true; b.textContent = t("Attendi…"); }
  try { const r = await fn(); if (done) toast(done); return r; }
  catch (e) { toast(errText(e)); return undefined; }
  finally { if (b) { b.disabled = false; b.textContent = old; } }
}

// ---------------------------------------------------------------- CAPTCHA (punto 14)
let turnstileLoad = null;
/** Un gettone Turnstile nuovo (vale una volta sola). Senza chiave configurata restituisce undefined. */
export async function captcha() {
  if (!TURNSTILE_SITEKEY) return undefined;
  turnstileLoad ??= new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true; s.onload = ok; s.onerror = () => { turnstileLoad = null; ko(new Error("PP: " + t("Controllo anti-bot non caricato: controlla la connessione e riprova."))); };
    document.head.appendChild(s);
  });
  await turnstileLoad;
  return new Promise((ok, ko) => {
    const box = document.createElement("div");
    box.className = "captcha-box";
    document.body.appendChild(box);
    const done = (fn, v) => { try { window.turnstile.remove(id); } catch (_) { /* già tolto */ } box.remove(); fn(v); };
    const id = window.turnstile.render(box, {
      sitekey: TURNSTILE_SITEKEY, appearance: "interaction-only", language: "auto",
      callback: (tok) => done(ok, tok),
      "error-callback": () => done(ko, new Error("PP: " + t("Controllo anti-bot non riuscito: riprova."))),
      "timeout-callback": () => done(ko, new Error("PP: " + t("Controllo anti-bot scaduto: riprova."))),
    });
  });
}

