// PrintPrompt web — lingue (italiano, inglese, spagnolo, francese, tedesco).
// Le traduzioni sono LE STESSE dell'app Android: app/src/main/assets/i18n/en.json, es.json, fr.json e de.json,
// copiate in sito/app/i18n/ a ogni pubblicazione (.github/workflows/sito.yml).
// Come nell'app, la chiave è il testo italiano; {0}, {1}… sono i valori che cambiano.
//   t("Offerta: {0} · pronta il {1}", euro(12), data)  →  "Offer: 12.00 € · ready on …"
// I testi scritti dagli utenti non si traducono mai: stanno dentro elementi con translate="no".
export const LANGS = { it: "Italiano", en: "English", es: "Español", fr: "Français", de: "Deutsch" };
export let lang = "it";
let table = {};          // testo italiano → traduzione
let patterns = [];       // testi con {0}: [regex, traduzione], i più lunghi prima
let serverPatterns = []; // messaggi del server (server.json), come trServer() nell'app

function pick() {
  try {
    // ?lang=en nei link delle pagine città in inglese
    const fromUrl = new URLSearchParams(location.search).get("lang");
    if (fromUrl && LANGS[fromUrl]) { localStorage.setItem("pp_lang", fromUrl); return fromUrl; }
    const saved = localStorage.getItem("pp_lang");
    if (saved && LANGS[saved]) return saved;
  } catch (_) {}
  for (const l of navigator.languages || [navigator.language || "it"]) {
    const c = String(l).slice(0, 2).toLowerCase();
    if (LANGS[c]) return c;
  }
  return "it";
}

const PH = /\{(\d)\}/g;
function toRegex(key) {
  const parts = key.split(/(\{\d\})/);
  return new RegExp("^" + parts.map((p) => (/^\{\d\}$/.test(p) ? "([\\s\\S]+?)" : p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("") + "$");
}
function fill(template, args) {
  return String(template).replace(PH, (m, i) => (args[+i] !== undefined && args[+i] !== null ? String(args[+i]) : m));
}

/** Traduce un testo dell'interfaccia (chiave italiana), con i valori al posto di {0}, {1}… */
export function t(key, ...args) {
  return fill(lang !== "it" && table[key] ? table[key] : key, args);
}

/** Traduce un messaggio scritto dal server ("Spedita: {0}"), solo se è tra quelli conosciuti. */
export function tServer(text) {
  if (lang === "it" || !text) return text;
  if (table[text]) return table[text];
  for (const [re, tpl] of serverPatterns) {
    const m = String(text).match(re);
    if (m) return fill(tpl, m.slice(1));
  }
  return text;
}

/** Lingua per date e numeri. */
export const locale = () => ({ it: "it-IT", en: "en-GB", es: "es-ES", fr: "fr-FR", de: "de-DE" })[lang];

function translateText(text) {
  const key = text.trim();
  if (!key) return null;
  if (table[key]) return text.replace(key, table[key]);
  if (/\d|«|"/.test(key) || key.length > 6) {
    for (const [re, tpl] of patterns) {
      const m = key.match(re);
      if (m) return text.replace(key, fill(tpl, m.slice(1)));
    }
  }
  return null;
}

const SKIP = "script,style,textarea,input,[translate=no],.bubble,.ugc";
/** Traduce i testi già scritti in italiano dentro un nodo (le pagine fatte prima di t()). */
export function translate(root) {
  if (lang === "it" || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    if (!n.data.trim() || n.parentElement?.closest(SKIP)) continue;
    const out = translateText(n.data);
    if (out !== null && out !== n.data) n.data = out;
  }
  if (root.querySelectorAll) {
    root.querySelectorAll("[placeholder],[title],[aria-label]").forEach((el) => {
      if (el.closest("[translate=no]")) return;
      for (const a of ["placeholder", "title", "aria-label"]) {
        const v = el.getAttribute(a);
        const out = v && translateText(v);
        if (out) el.setAttribute(a, out);
      }
    });
  }
}

/** Avvio: sceglie la lingua, carica le tabelle dell'app, mette il selettore e traduce la pagina. */
export async function initI18n() {
  lang = pick();
  document.documentElement.lang = lang;
  if (lang !== "it") {
    try {
      const [tbl, server] = await Promise.all([
        fetch(`./i18n/${lang}.json`).then((r) => r.json()),
        fetch("./i18n/server.json").then((r) => r.json()).catch(() => []),
      ]);
      table = tbl || {};
      const keys = Object.keys(table).filter((k) => k.includes("{")).sort((a, b) => b.length - a.length);
      patterns = keys.map((k) => [toRegex(k), table[k]]);
      const known = new Set(server);
      serverPatterns = keys.filter((k) => known.has(k)).map((k) => [toRegex(k), table[k]]);
    } catch (_) {
      table = {};   // senza traduzioni il sito resta in italiano, ma funziona
    }
  }
  const sel = document.createElement("select");
  sel.id = "lang";
  sel.setAttribute("aria-label", "Lingua / Language / Idioma / Langue / Sprache");
  sel.setAttribute("translate", "no");
  sel.style.cssText = "border:0;background:var(--chip);border-radius:999px;padding:6px 8px;font-weight:600";
  for (const [k, v] of Object.entries(LANGS)) {
    const o = document.createElement("option");
    o.value = k; o.textContent = v; if (k === lang) o.selected = true;
    sel.appendChild(o);
  }
  sel.onchange = () => { try { localStorage.setItem("pp_lang", sel.value); } catch (_) {} location.reload(); };
  document.querySelector(".top nav")?.appendChild(sel);
  translate(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) m.addedNodes.forEach((n) => {
      if (n.nodeType === 1) translate(n);
      else if (n.nodeType === 3 && !n.parentElement?.closest(SKIP)) { const out = translateText(n.data); if (out !== null) n.data = out; }
    });
  }).observe(document.body, { childList: true, subtree: true });
}
