// PrintPrompt web: rende il sito installabile e lo apre anche con rete debole.
// Le pagine del sito si prendono prima dalla rete (sempre aggiornate) e, se manca, dalla copia salvata.
// I dati (Supabase) e le mappe non vengono mai salvati qui.
const CACHE = "printprompt-web-v41";
const ENGINE = "printprompt-openscad-2025.01";   // il motore 3D resta anche quando il sito si aggiorna
const SHELL = ["./", "./index.html", "./boot.js", "./vendor/supabase.js", "./vendor/firebase.js", "./vendor/maplibre-gl.js", "./vendor/maplibre-gl.css", "./app.css", "./app.js", "./icons.js", "./fonts/inter.woff2", "./fonts/space_grotesk.woff2", "./core.js", "./push.js", "./crash.js", "./estimate.js", "./guides.json", "./pages/explore.js", "./pages/requests.js", "./pages/order.js", "./pages/create.js", "./pages/maker.js", "./pages/community.js", "./pages/maker2.js", "./ai.js", "./scad.js", "./scad-worker.js", "./stl.js", "./stlcheck.js", "./mp4clean.js", "./native.js", "./formats.js", "./live.js", "./embed.js", "./idee.js", "./aiphoto.js", "./slicing.js", "./layers.js", "./slice-worker.js", "./sliceui.js", "./occt-worker.js", "./pages/account.js", "./pages/lists.js", "./config.js", "./i18n.js", "./slicer.js", "./i18n/en.json", "./i18n/es.json", "./i18n/fr.json", "./i18n/de.json", "./i18n/server.json", "../icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ENGINE && k !== "printprompt-prefs" && k !== "printprompt-share").map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Migliorie 55 (40): "Condividi → PrintPrompt" dal telefono (Web Share Target). Il file resta qui finché la pagina lo prende.
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/share-target")) {
    e.respondWith((async () => {
      const form = await e.request.formData().catch(() => null);
      const f = form?.get("file");
      const q = new URLSearchParams();
      for (const k of ["title", "text", "url"]) if (form?.get(k)) q.set(k, String(form.get(k)).slice(0, 500));
      if (f && typeof f !== "string" && f.size <= 50 * 1048576) {
        const c = await caches.open("printprompt-share");
        await c.put("shared-file", new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream", "x-name": encodeURIComponent(f.name || "modello.stl") } }));
      }
      return Response.redirect("./#/condividi" + (q.toString() ? "?" + q : ""), 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;   // solo i file del sito
  // il motore 3D (11 MB) non cambia: si scarica una volta e poi si prende dalla copia salvata
  if (url.pathname.includes("/openscad/") || url.pathname.includes("/occt/")) {
    e.respondWith(caches.open(ENGINE).then((c) => c.match(e.request).then((r) => r || fetch(e.request).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});

// ---------------------------------------------------------------- 117 · avvisi (come Push.show nell'app)
// La funzione "push" manda solo dati, con i testi in italiano: qui li traduciamo nella lingua scelta sul sito.
const PREFS = "printprompt-prefs";
async function readPrefs() {
  try { const r = await (await caches.open(PREFS)).match("./__prefs"); return r ? await r.json() : {}; } catch (_) { return {}; }
}
async function loadJson(url) {
  try { const r = (await caches.match(url)) || (await fetch(url)); return r && r.ok !== false ? await r.json() : null; } catch (_) { return null; }
}
function makeTr(table, server) {
  const fill = (s, args) => String(s).replace(/\{(\d)\}/g, (m, i) => (args[+i] != null ? String(args[+i]) : m));
  const tr = (key, ...args) => fill((table && table[key]) || key, args);
  const known = new Set(server || []);
  const pats = table ? Object.keys(table).filter((k) => k.includes("{") && known.has(k)).sort((a, b) => b.length - a.length)
    .map((k) => [new RegExp("^" + k.split(/(\{\d\})/).map((x) => (/^\{\d\}$/.test(x) ? "([\\s\\S]+?)" : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("") + "$"), table[k]]) : [];
  const trServer = (text) => {
    if (!table || !text) return text || "";
    if (table[text]) return table[text];
    for (const [re, tpl] of pats) { const m = String(text).match(re); if (m) return fill(tpl, m.slice(1)); }
    return text;
  };
  return { tr, trServer };
}
async function showPush(d) {
  const type = d && d.type;
  if (!type) return;
  const id = d.id || "";
  const pr = await readPrefs();
  if (type === "request" && (pr.muted || []).includes(id)) return;   // chat silenziata
  const lang = ["en", "es", "fr", "de"].includes(pr.lang) ? pr.lang : "it";
  const [table, server] = lang === "it" ? [null, null] : await Promise.all([loadJson(`./i18n/${lang}.json`), loadJson("./i18n/server.json")]);
  const { tr, trServer } = makeTr(table, server);
  let title, body, hash;
  if (type === "open") { title = tr("Nuova richiesta aperta vicino a te"); body = trServer(d.body); hash = "#/aperte"; }
  else if (type === "offer_expiring") { title = tr("Offerta in scadenza"); body = tr("Un'offerta da {0} scade tra meno di 3 ore: rispondi in chat.", d.body || ""); hash = "#/chat/" + id; }
  else if (type === "notice") { title = trServer(d.title) || "PrintPrompt"; body = tr("Tocca per leggere l'avviso nel Profilo."); hash = "#/profilo"; }
  else { title = tr(d.title || "PrintPrompt"); body = trServer(d.body); hash = "#/chat/" + id; }
  // chi ha già quella chat aperta davanti non ha bisogno dell'avviso
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (wins.some((c) => c.focused && c.visibilityState === "visible" && new URL(c.url).hash.split("?")[0] === hash)) return;
  await self.registration.showNotification(title, {
    body, tag: type + ":" + id, renotify: true, silent: d.silent === "1", icon: "./icon-192.png", lang, data: { hash },
  });
}
self.addEventListener("push", (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) { p = {}; }
  e.waitUntil(showPush(p.data || p));   // Firebase: { data: {...}, from, ... }
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.hash) || "#/";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = wins.find((c) => c.url.startsWith(self.registration.scope));
    if (w) { await w.focus().catch(() => {}); w.postMessage({ type: "pp-open", hash }); return; }
    await self.clients.openWindow(self.registration.scope + hash);
  })());
});
