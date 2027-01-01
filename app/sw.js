// PrintPrompt web: rende il sito installabile e lo apre anche con rete debole.
// Le pagine del sito si prendono prima dalla rete (sempre aggiornate) e, se manca, dalla copia salvata.
// I dati (Supabase) e le mappe non vengono mai salvati qui.
// 151 (162): i due numeri li scrive strumenti/leggero143.mjs dal contenuto dei file, a ogni pubblicazione. Qui restano "prova".
const CACHE = "printprompt-web-2189de6ae4";
const FOTO = "printprompt-web-foto-0bf2badf6c";   // librerie, caratteri e immagini: restano anche quando cambia solo il codice
const ENGINE = "printprompt-openscad-3578df47f1";   // il motore 3D resta anche quando il sito si aggiorna
const SHELL = ["./", "./index.html", "./offline.html", "./boot.js", "../stili/scegli.js", "./vendor/supabase.js", "./app.css", "./grafica70.css", "./moto69.css", "./voci143.css",
  "./fonts/inter.woff2", "./fonts/space_grotesk.woff2", "../icon.svg", "./app.js", "./p-lytlaoc4.js", "./p-eezbby86.js", "./p-ozpbeehi.js", "./p-ijp8rl3f.js",
  "./p-ga1qm77f.js", "./p-dy7ypst5.js", "./p-dlns2kww.js", "./p-dbwcpk85.js", "./p-dlp919wd.js", "./p-o5g911vp.js", "./p-cl3twi7j.js", "./p-koziwba6.js", "./p-hze1hdkt.js"];

self.addEventListener("install", (e) => {
  // 151 (159): un file alla volta. Se ne manca uno il resto vale lo stesso; servono per forza solo la pagina e quella "senza rete"
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    const esiti = await Promise.allSettled(SHELL.map((u) => c.add(u))), persi = SHELL.filter((_, i) => esiti[i].status === "rejected");
    if (persi.some((u) => u === "./index.html" || u === "./offline.html")) throw new Error("manca " + persi.join(", "));
  }));
});
// 151 (160): si entra solo quando lo chiede la persona (ui60.js) o quando non c'è più nessuna pagina aperta
self.addEventListener("message", (e) => { if (e.data?.type === "pp-entra") self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FOTO && k !== ENGINE && k !== "printprompt-prefs" && k !== "printprompt-share").map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
async function trimCache() {
  const c = await caches.open(CACHE), keys = await c.keys();
  if (keys.length > 250) await Promise.all(keys.slice(SHELL.length, SHELL.length + keys.length - 250).map((k) => c.delete(k)));
}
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
      if (f && typeof f !== "string" && f.size > 50 * 1048576) q.set("grande", "1");   // 61 (23): la pagina lo dice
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
  // Migliorie 69 (279): a chi apre AVIF arriva la copia più leggera; se manca, la foto WebP di sempre
  if (/\/img\/(idee|vere|admin)\/[^/]+\.webp$/.test(url.pathname) && (e.request.headers.get("accept") || "").includes("image/avif")) {
    const leggera = e.request.url.replace(/\.webp(?=$|\?)/, ".avif"), tieni = (c, k, res) => { if (res.ok) c.put(k, res.clone()); return res; };
    e.respondWith(caches.open(FOTO).then(async (c) => (await c.match(leggera)) || (await c.match(e.request)) || fetch(leggera).then((res) => { if (!res.ok) throw new Error("manca"); return tieni(c, leggera, res); }).catch(() => fetch(e.request).then((res) => tieni(c, e.request, res)))));
    return;
  }
  // Migliorie 61 (88): librerie, caratteri e foto dell'admin cambiano solo con il numero di FOTO, quindi prima la copia salvata
  if (/\/(vendor|fonts|img\/admin|img\/idee)\//.test(url.pathname)) {
    e.respondWith(caches.open(FOTO).then((c) => caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  e.respondWith(
    fetch(e.request)
      // Migliorie 61 (10, 87): si salvano solo le risposte buone, al massimo 250 file
      .then((res) => {
        if (res.ok && res.type === "basic") { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)).then(trimCache).catch(() => { /* voluto: memoria del browser spenta o piena */ })); }
        return res;
      })
      // 58 (105): senza rete e senza copia salvata, una pagina chiara invece di quella del browser
      .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("./index.html").then((i) => i || caches.match("./offline.html")) : undefined))
        .then((r) => r || new Response("", { status: 504, statusText: "Offline" })))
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
  if (type === "request" && (pr.muted || []).some((x) => { const [m, until] = String(x).split("|"); return m === id && (!+until || +until > Date.now()); })) return;   // chat silenziata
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
  const ferma = type === "notice" && d.stop === "1" && /^[0-9a-f-]{36}$/.test(id);   // 72 (444)
  await self.registration.showNotification(title, {
    body, tag: type + ":" + id, renotify: true, silent: d.silent === "1", icon: "./icon-192.png", lang, data: { hash, type, ...(ferma ? { ferma: "#/spegni-avviso/" + id } : {}), token: d.token || "", lang, tema: /^[a-z]{3,20}$/.test(d.topic || "") ? d.topic : "" },
    // 69 (253, 254): la foto del pezzo e la risposta a una data nuova, senza aprire il sito
    ...(/^https:\/\/[a-z0-9]+\.supabase\.co\/storage\//.test(d.image || "") ? { image: d.image } : {}),
    ...(/^[0-9a-f]{48}$/.test(d.token || "") ? { requireInteraction: true, actions: [{ action: "si", title: tr("Va bene") }, { action: "no", title: tr("Preferisco no") }] } : ferma ? { actions: [{ action: "basta", title: tr("Non mandarmi più questo tipo") }] } : type === "request" ? { actions: [{ action: "r-ok", title: tr("Va bene") }, { action: "r-domani", title: tr("Domani") }] } : {}),   // 336
  });
}
self.addEventListener("push", (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) { p = {}; }
  e.waitUntil(showPush(p.data || p));   // Firebase: { data: {...}, from, ... }
});
/** 69 (253): risponde con il codice usa e getta arrivato nell'avviso, anche se il sito è chiuso. */
async function answerDate(data, yes) {
  const [table, conf] = await Promise.all([data.lang === "it" ? null : loadJson(`./i18n/${data.lang}.json`), fetch("./config.js").then((r) => r.text())]), { tr } = makeTr(table, []);
  const url = /SUPABASE_URL = "([^"]+)"/.exec(conf)[1], key = /SUPABASE_KEY = "([^"]+)"/.exec(conf)[1];
  const r = await fetch(url + "/rest/v1/rpc/action_use69", { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: JSON.stringify({ p_token: data.token, p_yes: yes }) }).catch(() => null);
  const ok = r && r.ok;
  await self.registration.showNotification(ok ? tr(yes ? "Data nuova confermata" : "Risposta mandata: resta la data di prima") : tr("Risposta non inviata"), { body: ok ? "" : tr("Apri la chat e riprova."), tag: "risposta69", icon: "./icon-192.png", lang: data.lang, data: { hash: data.hash } });
}
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const dati = e.notification.data || {}, hash = (e.action === "basta" && dati.ferma) || dati.hash || "#/";
  if (["si", "no"].includes(e.action) && dati.token) { e.waitUntil(answerDate(dati, e.action === "si")); return; }
  // 336: la risposta rapida apre la chat con il testo già scritto: la manda la persona, con la sua sessione
  const meta = e.action === "r-ok" ? "?scrivi=ok" : e.action === "r-domani" ? "?scrivi=domani" : "";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = wins.find((c) => c.url.startsWith(self.registration.scope));
    if (w) { await w.focus().catch(() => { /* voluto: se non riesce la pagina va avanti */ }); w.postMessage({ type: "pp-open", hash: hash + meta, avviso: dati.type || "", tema: dati.tema || "" }); return; }
    await self.clients.openWindow(self.registration.scope + (dati.type ? "?avviso=" + dati.type + (dati.tema ? "&tema=" + dati.tema : "") : "") + hash + meta);   // 69 (256): il sito conta gli avvisi aperti
  })());
});
