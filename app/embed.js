// 120 · Pulsante "Richiedi una stampa" da mettere sul sito del maker (uguale all'app: EmbedUi.kt).
import { t, T, esc, dialog, toast } from "./core.js";

const BASE = "https://printpromptapp.com";
const LABEL = {
  it: "Richiedi una stampa 3D su PrintPrompt",
  en: "Order a 3D print on PrintPrompt",
  es: "Pide una impresión 3D en PrintPrompt",
  fr: "Commande une impression 3D sur PrintPrompt",
  de: "3D-Druck auf PrintPrompt bestellen",
};

export function embedUrl(id, handle) {
  return handle && handle.trim() ? `${BASE}/${handle.trim()}` : `${BASE}/m/?id=${id}`;
}

export function embedSnippet(url, lang, light) {
  const colors = light ? "background:#ffffff;color:#E0245E;border:2px solid #E0245E"
    : "background:#E0245E;color:#ffffff;border:2px solid #E0245E";
  const safeUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<a href="${safeUrl}" target="_blank" rel="noopener" ` +
    `style="display:inline-block;padding:12px 22px;border-radius:999px;${colors};` +
    `font:600 16px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-decoration:none">` +
    `&#128424;&#65039; ${LABEL[lang] || LABEL.it}</a>`;
}

/** Finestra con anteprima, lingua, stile e "Copia il codice". */
export function embedDialog(id, handle) {
  let lang = ["it", "en", "es", "fr", "de"].includes(document.documentElement.lang) ? document.documentElement.lang : "it";
  let light = false;
  const url = embedUrl(id, handle);
  const d = dialog(`<h2>${T("Pulsante per il tuo sito")}</h2>
    <p>${T("Mettilo sul tuo sito, blog o negozio online: chi lo tocca apre il tuo profilo e ti manda il file da stampare.")}</p>
    <div class="row wrap" role="group" aria-label="Lingua">
      <button class="chip" data-lang="it">Italiano</button><button class="chip" data-lang="en">English</button><button class="chip" data-lang="es">Español</button><button class="chip" data-lang="fr">Français</button><button class="chip" data-lang="de">Deutsch</button></div>
    <div class="row" role="group">
      <button class="chip" data-light="0">${T("Pieno")}</button><button class="chip" data-light="1">${T("Chiaro")}</button></div>
    <p class="small muted">${T("Anteprima")}</p>
    <div class="embed-preview" id="embPrev"></div>
    <label class="small muted" for="embCode">${T("Codice da incollare")}</label>
    <textarea id="embCode" class="embed-code" rows="5" readonly></textarea>
    <p class="small muted">${T("WordPress: blocco «HTML personalizzato». Wix: «Incorpora codice». Shopify: sezione «HTML personalizzato». Se il tuo sito non accetta codice, usa solo il link: {0}", esc(url))}</p>
    <div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button><button class="btn" id="embCopy">${T("Copia il codice")}</button></div>`, { wide: true });
  const draw = () => {
    const code = embedSnippet(url, lang, light);
    d.querySelector("#embPrev").innerHTML = code;
    d.querySelector("#embCode").value = code;
    d.querySelectorAll("[data-lang]").forEach((b) => b.classList.toggle("dark", b.dataset.lang === lang));
    d.querySelectorAll("[data-light]").forEach((b) => b.classList.toggle("dark", (b.dataset.light === "1") === light));
  };
  d.querySelectorAll("[data-lang]").forEach((b) => (b.onclick = () => { lang = b.dataset.lang; draw(); }));
  d.querySelectorAll("[data-light]").forEach((b) => (b.onclick = () => { light = b.dataset.light === "1"; draw(); }));
  d.querySelector("[data-close]").onclick = () => d.close();
  d.querySelector("#embCopy").onclick = async () => {
    const code = d.querySelector("#embCode").value;
    try { await navigator.clipboard.writeText(code); toast(t("Codice copiato")); }
    catch (_) { const ta = d.querySelector("#embCode"); ta.select(); document.execCommand("copy"); toast(t("Codice copiato")); }
  };
  draw();
  return d;
}
