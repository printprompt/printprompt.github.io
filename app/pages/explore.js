// PrintPrompt web — 113 · Esplora: mappa e elenco dei maker con filtri, pagina del maker, vetrina,
// confronto, catalogo delle stampanti. Stesse funzioni del database dell'app (MapScreen, MakerDetailScreen…).
import {
  sb, state, t, T, esc, u, view, $, rpc, rpcOr, q, toast, errText, isGuest, myId, setTitle, backBar, empty, loading, chip,
  confirmBox, formBox, dialog, wire, act, avatar, photo, fmtDay, fmtTime, euro, num, km, stars, needAccount, share, every,
  hasRoute, parseDecimal, fmtMinutes, PLAY_URL, onLeave, locale,
} from "../core.js";
import { quote, MATERIALS, PRICING, shipCost } from "../estimate.js";
import { loadStlFile, size as sizeLabel } from "../stl.js";
import { MODEL_ACCEPT } from "../formats.js";
import { embedDialog } from "../embed.js";
import { ic } from "../icons.js";

const ITALY = [12.5, 42.5];
const skeleton = (n) => `<div aria-busy="true" aria-label="${esc(t("Carico…"))}">` + Array.from({ length: n }, () => `<div class="skel" aria-hidden="true"><i class="a"></i><div class="grow"><i class="l"></i><i class="m"></i></div></div>`).join("") + "</div>";
const fav = { async get(id) { if (isGuest()) return false; const r = await sb.from("favorite_makers").select("maker_id").eq("user_id", myId()).eq("maker_id", id).maybeSingle(); return !!r.data; } };
const compareIds = () => { try { return JSON.parse(localStorage.getItem("pp_compare") || "[]"); } catch (_) { return []; } };
const setCompare = (ids) => { try { localStorage.setItem("pp_compare", JSON.stringify(ids.slice(-4))); } catch (_) {} };
const hoursText = (h) => (h ? `${(h.days || []).map((d) => new Date(2024, 0, d).toLocaleDateString(locale(), { weekday: "short" })).join(" ")} ${h.from}–${h.to}` : "");
const respText = (hours) => hours == null ? "" : hours < 1 ? t("meno di un'ora") : hours < 1.5 ? t("circa 1 ora") : hours < 24 ? t("circa {0} ore", Math.round(hours)) : hours < 36 ? t("circa 1 giorno") : t("circa {0} giorni", Math.round(hours / 24));

/** Segnala un contenuto (profilo, foto, recensione, richiesta), come ReportDialog nell'app. */
export async function reportDialog(type, targetId) {
  if (needAccount(t("Per segnalare serve un account gratuito."))) return;
  const reasons = [["spam", t("Spam o pubblicità")], ["fake", t("Profilo falso o truffa")], ["offensive", t("Contenuto offensivo")], ["inappropriate", t("Foto inappropriata")], ["other", t("Altro")]];
  const r = await formBox({ title: t("Segnala"), text: t("Ci arriva in forma anonima: controlliamo e, se serve, interveniamo."),
    fields: [{ id: "reason", type: "select", value: "spam", options: reasons }, { id: "details", label: t("Dettagli (facoltativi)"), type: "textarea", max: 500 }], ok: t("Invia segnalazione") });
  if (!r) return;
  try { await rpc("report_submit", { p_type: type, p_target: targetId, p_reason: r.reason, p_details: r.details || "" }); toast(t("Segnalazione inviata: grazie!")); } catch (e) { toast(errText(e)); }
}

// ================================================================ Esplora
export async function explore() {
  setTitle("");
  const params = new URLSearchParams(location.hash.split("?")[1] || "");
  const f = { tech: null, mat: params.get("mat") || null, pickup: false, shipping: false, now: false, sort: "near", within: null, open: false, printer: "", color: "", heat: false, access: false, lang: "" };
  const v = view();
  const shortcuts = [["#/aperte/nuova", "megaphone", "Richiesta aperta"], ["#/calcola", "calc", "Calcola prezzo"], ["#/catalogo", "printer", "Stampanti"],
    ["#/preferiti", "heart", "Preferiti"], ["#/pagamenti", "card", "Pagamenti"], ["#/modelli", "box", "I miei modelli"], ["#/invita", "gift", "Invita amici"], ["#/maker/profilo", "wrench", "Diventa maker"]]
    .filter(([h]) => hasRoute(h));
  v.innerHTML = `
    <div class="explore">
    <div class="ex-float">
      <h1 class="sr-only">${T("Dove vuoi stampare?")}</h1>
      <form class="ex-search" id="place" role="search">${ic("search", 20)}<input type="search" id="pq" placeholder="${T("Dove vuoi stampare?")}" aria-label="${T("Città o indirizzo")}">
        <button type="button" class="btn round" id="near" aria-label="${T("Vicino a me")}" title="${T("Vicino a me")}">${ic("locate", 18)}</button></form>
      <div class="ex-chips" id="fbar">
        <label class="chip"><input type="radio" name="tech" value="" checked> ${T("Tutti")}</label>
        <label class="chip"><input type="radio" name="tech" value="FDM"> ${T("Filamento")}</label>
        <label class="chip"><input type="radio" name="tech" value="Resina"> ${T("Resina")}</label>
        <button type="button" class="fbtn" id="ftoggle" aria-expanded="false" aria-controls="fpanel">${ic("filter", 16)} ${T("Filtri")}</button>
      </div>
      <div class="fpanel" id="fpanel" hidden>
        <select id="mat" aria-label="${T("Materiale")}" style="width:auto"><option value="">${T("Qualsiasi materiale")}</option>${MATERIALS.ALL.map((m) => `<option ${f.mat === m ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
        <div class="row">
          <label class="chip"><input type="checkbox" id="fp"> ${T("Ritiro di persona")}</label>
          <label class="chip"><input type="checkbox" id="fs"> ${T("Spedizione")}</label>
          <label class="chip"><input type="checkbox" id="fn"> ${T("Disponibili ora")}</label>
        </div>
        <p class="lbl">${T("Ordina per")}</p>
        <div class="row" id="sorts">${[["near", "Più vicini"], ["price", "Prezzo"], ["rating", "Voto"], ["resp", "Rispondono prima"], ["value", "Qualità/prezzo"]].map(([k, l]) => `<label class="chip"><input type="radio" name="sort" value="${k}" ${k === "near" ? "checked" : ""}> ${T(l)}</label>`).join("")}</div>
        <div class="row"><button type="button" class="btn ghost small" id="more">${T("Altri filtri")}</button>
          <button type="button" class="btn ghost small" id="reset">${T("Azzera")}</button></div>
      </div>
    </div>
    <div id="map"></div>
    <section class="ex-sheet" aria-labelledby="count">
      <div class="handle" aria-hidden="true"></div>
      <div id="ongoing"></div>
      <div class="ex-head"><h2 class="grow" id="count">${T("Cerco i maker…")}</h2></div>
      <div class="ex-cta"><button type="button" class="btn ink" id="upstl">${ic("upload", 20)} ${T("Carica STL")}</button>
        <a class="btn ai" href="#/crea">${ic("sparkle", 20)} ${T("Crea con l'AI")}</a></div>
      <div class="list" id="makers"></div>
      ${shortcuts.length ? `<h2 class="sub">${T("Suggerimenti")}</h2><div class="shortcuts">${shortcuts.map(([h, i, l]) => `<a class="shortcut" href="${h}">${ic(i, 20)}${T(l)}</a>`).join("")}</div>` : ""}
      <div class="banner">${ic("phone", 20)}<span class="grow">${T("L'app Android ha anche avvisi sul telefono, widget e collegamento alla stampante.")}</span><a class="btn small" href="${PLAY_URL}" target="_blank" rel="noopener">${T("Scarica l'app")}</a></div>
    </section>
    </div>`;
  ongoingCard().catch(() => {});
  let map = null;
  try {
    map = new maplibregl.Map({ container: "map", style: "https://tiles.openfreemap.org/styles/liberty", center: ITALY, zoom: 5 });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    onLeave(() => map.remove());
  } catch (_) { $("map").innerHTML = `<p class="center muted">${T("Mappa non disponibile")}</p>`; }
  let markers = [], list = [], live = {}, resp = {}, extra = {}, ex53 = {}, sites53 = [], center = { lat: +(params.get("lat") || 42.5), lng: +(params.get("lng") || 12.5) }, radius = +(params.get("r") || 900);
  if (params.get("lat") && map) map.jumpTo({ center: [center.lng, center.lat], zoom: radius > 200 ? 6 : 10 });

  async function load() {
    $("count").textContent = t("Cerco i maker…");
    if (!list.length) $("makers").innerHTML = skeleton(3);
    try {
      list = await rpc("nearby_makers", { p_lat: center.lat, p_lng: center.lng, p_radius_km: radius,
        p_technology: f.tech || null, p_material: f.mat || null, p_pickup: f.pickup || null, p_shipping: f.shipping || null });
    } catch (e) { $("count").textContent = errText(e); return; }
    const ids = list.map((m) => m.id);
    const [lv, rm] = await Promise.all([rpcOr("makers_live", { p_ids: ids }, []), rpcOr("makers_response_minutes", { p_ids: ids }, [])]);
    live = Object.fromEntries(lv.map((x) => [x.id, x]));
    resp = Object.fromEntries(rm.map((x) => [x.maker_id, +x.minutes]));
    // Migliorie 53: sede accessibile, lingue, in evidenza (44, 45, 62) e altre sedi dei maker (57)
    await import("./extra53.js").then((x) => x.exploreData53(ids, center.lat, center.lng, radius)).then((d) => { ex53 = d.ex; sites53 = d.sites; }).catch(() => {});
    if (f.open || f.within || f.printer || f.color) await loadExtra(ids);
    render();
  }
  async function loadExtra(ids) {
    const few = ids.slice(0, 60);
    const [mk, pr, fl, qu] = await Promise.all([
      f.open ? q(sb.from("makers").select("id,hours").in("id", few)).catch(() => []) : [],
      f.printer ? q(sb.from("maker_printers").select("maker_id,nickname,model:printer_models(brand,model)").in("maker_id", few).eq("active", true)).catch(() => []) : [],
      f.color ? q(sb.from("filament_stock").select("maker_id,color").in("maker_id", few).gt("grams", 0)).catch(() => []) : [],
      f.within ? Promise.all(few.slice(0, 30).map((id) => rpcOr("maker_queue", { p_maker: id }, 0).then((n) => [id, n]))) : [],
    ]);
    extra = {};
    for (const id of few) extra[id] = { hours: mk.find((x) => x.id === id)?.hours, printers: pr.filter((x) => x.maker_id === id), colors: fl.filter((x) => x.maker_id === id).map((x) => x.color), queue: (qu.find((x) => x[0] === id) || [])[1] };
  }
  const openNow = (h) => { if (!h) return false; const d = new Date(); const wd = ((d.getDay() + 6) % 7) + 1; return (h.days || []).includes(wd) && d.getHours() >= h.from && d.getHours() < h.to; };
  function filtered() {
    let out = list.filter((m) => !f.now || live[m.id]?.available);
    if (f.open) out = out.filter((m) => openNow(extra[m.id]?.hours));
    if (f.printer) out = out.filter((m) => (extra[m.id]?.printers || []).some((p) => `${p.nickname} ${p.model?.brand} ${p.model?.model}`.toLowerCase().includes(f.printer.toLowerCase())));
    if (f.color) out = out.filter((m) => (extra[m.id]?.colors || []).some((c) => (c || "").toLowerCase().includes(f.color.toLowerCase())));
    if (f.within) out = out.filter((m) => { const qd = extra[m.id]?.queue; return qd == null || 1 + qd + (f.shipping ? 2 : 0) <= f.within; });
    if (f.access) out = out.filter((m) => ex53[m.id]?.accessible);
    if (f.lang) out = out.filter((m) => (ex53[m.id]?.languages || []).includes(f.lang));
    const by = {
      near: (a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9),
      price: (a, b) => (a.min_hourly_rate ?? 1e9) - (b.min_hourly_rate ?? 1e9),
      rating: (a, b) => (b.rating_avg ?? 0) - (a.rating_avg ?? 0) || (b.rating_count ?? 0) - (a.rating_count ?? 0),
      resp: (a, b) => (resp[a.id] ?? 1e9) - (resp[b.id] ?? 1e9),
      value: (a, b) => ((b.rating_avg ?? 3) / (b.min_hourly_rate || 1)) - ((a.rating_avg ?? 3) / (a.min_hourly_rate || 1)),
    };
    out.sort(by[f.sort]);
    return [...out.filter((m) => ex53[m.id]?.featured), ...out.filter((m) => !ex53[m.id]?.featured)];   // 62 · in evidenza per primi
  }
  function render() {
    const out = filtered();
    $("count").textContent = out.length === 1 ? t("1 maker nella zona della mappa") : t("{0} maker nella zona della mappa", out.length);
    $("makers").innerHTML = out.length ? out.map((m) => makerRow(m, live[m.id], resp[m.id])).join("")
      : empty(ic("map", 44), list.length ? t("Nessun maker con questi filtri in questa zona") : t("Nessun maker in questa zona: allarga la mappa"), t("Apri un maker: nella sua pagina carichi il file e vedi subito prezzo e tempi."));
    if (!map) return;
    markers.forEach((mk) => mk.remove());
    markers = out.map((m) => {
      const el = document.createElement("a");
      el.href = `#/m/${m.id}`;
      el.title = m.display_name;
      el.className = "pin" + (live[m.id]?.available ? " on" : "") + (ex53[m.id]?.featured ? " featured" : "");
      return new maplibregl.Marker({ element: el }).setLngLat([m.lng, m.lat]).addTo(map);
    });
    const shown = new Set(out.map((m) => m.id));
    for (const s of sites53.filter((s) => shown.has(s.maker_id))) {
      const el = document.createElement("a");
      el.href = `#/m/${s.maker_id}`;
      el.title = `${s.maker_name} · ${s.name}`;
      el.className = "pin site";
      markers.push(new maplibregl.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(map));
    }
    for (const m of out.filter((m) => ex53[m.id]?.featured)) {
      $("makers").querySelector(`a[href="#/m/${m.id}"]`)?.insertAdjacentHTML("afterbegin", `<span class="chip featured-chip">⭐ ${T("In evidenza")}</span>`);
    }
    const src = map.getSource?.("pp-makers");
    const data = { type: "FeatureCollection", features: out.map((m) => ({ type: "Feature", geometry: { type: "Point", coordinates: [m.lng, m.lat] } })) };
    if (src) src.setData(data);
    else if (f.heat && map.isStyleLoaded()) {
      map.addSource("pp-makers", { type: "geojson", data });
      map.addLayer({ id: "pp-heat", type: "heatmap", source: "pp-makers", paint: { "heatmap-radius": 40, "heatmap-opacity": 0.6 } });
    }
    if (map.getLayer?.("pp-heat")) map.setLayoutProperty("pp-heat", "visibility", f.heat ? "visible" : "none");
  }
  // filtri
  v.querySelectorAll("input[name=tech]").forEach((r) => (r.onchange = () => { f.tech = r.value || null; load(); }));
  $("mat").onchange = (e) => { f.mat = e.target.value || null; load(); };
  $("fp").onchange = (e) => { f.pickup = e.target.checked; load(); };
  $("fs").onchange = (e) => { f.shipping = e.target.checked; load(); };
  $("fn").onchange = (e) => { f.now = e.target.checked; render(); };
  v.querySelectorAll("input[name=sort]").forEach((r) => (r.onchange = () => { f.sort = r.value; render(); }));
  $("reset").onclick = () => explore();
  $("more").onclick = async () => {
    const r = await formBox({ title: t("Altri filtri"), fields: [
      { id: "within", label: t("Pronto entro"), type: "select", value: f.within || "", options: [["", t("Quando vuole")], ...[2, 3, 5, 7].map((d) => [d, t("{0} giorni", d)])],
        hint: t("Stima in base ai lavori in coda e ai giorni pieni del maker (+2 giorni se spedito).") },
      { id: "open", label: t("Aperto ora"), type: "checkbox", value: f.open },
      { id: "printer", label: t("Stampante"), value: f.printer, placeholder: t("Es. Bambu X1C, Prusa MK4"), max: 60 },
      { id: "color", label: t("Colore del filamento"), value: f.color, placeholder: t("Es. rosso, nero, trasparente"), max: 40 },
      { id: "access", label: t("Sede accessibile (ritiro senza barriere)"), type: "checkbox", value: f.access },
      { id: "lang", label: t("Lingua parlata"), type: "select", value: f.lang, options: [["", t("Qualsiasi")], ["en", "English"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["pt", "Português"], ["ro", "Română"], ["ar", "العربية"], ["zh", "中文"], ["uk", "Українська"]] },
      { id: "heat", label: t("Mappa di calore") + " · " + t("Colora le zone con più maker"), type: "checkbox", value: f.heat },
      { id: "save", label: t("Salva questa ricerca"), type: "checkbox", value: false, hint: t("Ti avvisiamo quando un nuovo maker in questa zona corrisponde ai filtri (tecnologia, materiale, ritiro o spedizione).") },
      { id: "label", label: t("Nome (es. Resina ad Arezzo)"), max: 60 }], ok: t("Fatto") });
    if (!r) return;
    Object.assign(f, { within: +r.within || null, open: r.open, printer: r.printer, color: r.color, heat: r.heat, access: r.access, lang: r.lang });
    if (r.save) {
      if (isGuest()) toast(t("Per salvare le ricerche serve un account gratuito."));
      else if (radius > 500) toast(t("Sposta prima la mappa sulla zona che ti interessa."));
      else {
        try { await rpc("saved_search_create", { p_label: r.label || t("La mia ricerca"), p_lat: center.lat, p_lng: center.lng, p_radius: radius, p_technology: f.tech, p_material: f.mat, p_pickup: f.pickup || null, p_shipping: f.shipping || null }); toast(t("Ricerca salvata: ti avvisiamo dei nuovi maker")); }
        catch (e) { toast(errText(e)); }
      }
    }
    if (f.heat && map && !map.getSource("pp-makers") && map.isStyleLoaded()) render();
    await load();
  };
  $("ftoggle").onclick = (e) => { const p = $("fpanel"); p.hidden = !p.hidden; e.currentTarget.setAttribute("aria-expanded", String(!p.hidden)); };
  // Carica STL: il file resta in state.stl e si usa aprendo un maker (come in Crea con l'AI)
  $("upstl").onclick = () => {
    const i = document.createElement("input"); i.type = "file"; i.accept = MODEL_ACCEPT;
    i.onchange = async () => {
      if (!i.files[0]) return;
      try {
        const s = await loadStlFile(i.files[0]);
        state.stl = { name: s.name, file: s.file || i.files[0], original: s.original || null, from: s.from || "", parts: s.parts || 1, pos: s.pos, modified: false, unit: "mm", scale: 100, tiny: Math.max(s.info.x, s.info.y, s.info.z) < 5 };
        toast(t("Modello pronto: scegli un maker per vedere prezzo e tempi"));
        $("makers")?.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (e) { toast(errText(e)); }
    };
    i.click();
  };
  // posizione e ricerca del posto
  const go = (lat, lng, r, zoom) => { center = { lat, lng }; radius = r; map?.flyTo({ center: [lng, lat], zoom }); load(); };
  $("near").onclick = () => {
    if (!navigator.geolocation) return toast(t("Il browser non dà la posizione."));
    toast(t("Cerco la tua posizione…"));
    navigator.geolocation.getCurrentPosition((p) => go(p.coords.latitude, p.coords.longitude, 60, 11), () => toast(t("Posizione non concessa: uso tutta Italia.")));
  };
  $("place").onsubmit = async (ev) => {
    ev.preventDefault();
    const qq = $("pq").value.trim();
    if (!qq) return;
    toast(t("Cerco \"{0}\"…", qq));
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it,sm,va,ch,es&q=${encodeURIComponent(qq)}`, { headers: { "Accept-Language": document.documentElement.lang } }).then((r) => r.json());
      if (!res[0]) return toast(t("Non trovo \"{0}\": prova con città e provincia.", qq));
      go(+res[0].lat, +res[0].lon, 40, 11);
    } catch (_) { toast(t("Non trovo \"{0}\": prova con città e provincia.", qq)); }
  };
  if (map) {
    map.on("moveend", () => {
      const c = map.getCenter(), b = map.getBounds();
      const r = Math.min(900, Math.max(5, (b.getNorth() - b.getSouth()) * 111 / 2 * 1.3));
      if (Math.abs(c.lat - center.lat) + Math.abs(c.lng - center.lng) > 0.05 || Math.abs(r - radius) > radius * 0.4) { center = { lat: c.lat, lng: c.lng }; radius = r; load(); }
    });
    map.on("load", () => { if (f.heat) render(); });
  }
  await load();
}

function makerRow(m, lv, respMin) {
  const rating = m.rating_count ? `★ ${num(m.rating_avg, 1)} (${m.rating_count})` : t("Nuovo");
  const bits = [m.city, m.distance_km != null && m.distance_km < 800 ? km(m.distance_km) : null, rating,
    m.min_hourly_rate != null ? t("da {0} €/h", num(m.min_hourly_rate, 2)) : null,
    respMin != null ? t("risponde di solito in {0}", respText(respMin / 60)) : null].filter(Boolean);
  return `<a class="maker" href="#/m/${esc(m.id)}">${avatar(m.display_name, m.avatar)}
    <div class="grow"><strong translate="no">${esc(m.display_name)}</strong>${m.verified ? " " + chip("✓", "dark") : ""}${lv?.available ? " " + chip("● " + T("Disponibile ora"), "green") : ""}
    <div class="muted small">${esc(bits.join(" · "))}</div>
    ${m.materials?.length ? `<div class="small">${esc(m.materials.slice(0, 6).join(", "))}</div>` : ""}</div></a>`;
}

async function ongoingCard() {
  if (isGuest()) return;
  const reqs = await rpcOr("my_requests", {}, []);
  const r = reqs.find((x) => x.role === "customer" && ["accepted", "printing", "ready"].includes(x.status));
  if (!r) return;
  const steps = ["sent", "offered", "accepted", "printing", "ready", "completed"];
  $("ongoing").innerHTML = `<a class="card row" href="#/chat/${esc(r.id)}" style="text-decoration:none"><span style="font-size:28px">🧊</span><span class="grow">
    <strong translate="no">${esc(r.file_name)}</strong><br><span class="small muted">${esc(r.other_name)} · ${T("fase {0} di {1}", steps.indexOf(r.status) + 1, steps.length)}</span>
    <progress max="${steps.length}" value="${steps.indexOf(r.status) + 1}"></progress></span></a>`;
}

// ================================================================ Cerca un oggetto
export async function searchObjects() {
  setTitle(t("Cerca un oggetto"));
  const qs = new URLSearchParams(location.hash.split("?")[1] || "").get("q") || "";
  view().innerHTML = `<h1>${T("Cerca un oggetto")}</h1>
    <p class="muted">${T("Cerchiamo nelle vetrine, nelle foto dei lavori e nelle descrizioni dei maker.")}</p>
    <form class="searchbar" id="f"><input type="search" id="q" placeholder="${T("Es. portachiavi, ricambio lavatrice, vaso")}" required minlength="2" value="${esc(qs)}">
    <button class="btn">${T("Cerca")}</button></form><div id="ps-box"></div><div class="list" id="res" style="margin-top:14px"></div>`;
  const run = async () => {
    const res = $("res");
    res.innerHTML = loading(t("Cerco…"));
    let lat = 42.5, lng = 12.5, r = 900;
    try {
      const hits = await rpc("search_objects", { p_query: $("q").value, p_lat: lat, p_lng: lng, p_radius_km: r });
      res.innerHTML = hits.length ? hits.map((h) => `<a class="maker" href="#/m/${esc(h.maker_id)}">
        ${h.photo_path ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(h.photo_path))}" alt="">` : avatar(h.display_name, h.avatar_path)}
        <div class="grow"><strong translate="no">${esc(h.title || h.display_name)}</strong>
        <div class="muted small"><span translate="no">${esc([h.display_name, h.city].filter(Boolean).join(" · "))}</span> · ${h.match === "shop" ? T("In vetrina") : h.match === "gallery" ? T("Già stampato") : T("Nella descrizione")}</div></div>
        ${h.price != null ? `<strong>${euro(h.price)}</strong>` : ""}</a>`).join("")
        : empty("🔎", t("Nessun maker trovato. Prova con altre parole."));
    } catch (e) { res.innerHTML = `<p>${esc(errText(e))}</p>`; }
  };
  $("f").onsubmit = (ev) => { ev.preventDefault(); run(); };
  import("./extra55.js").then((x) => x.searchSuggest55($("q"))).catch(() => {});   // 41
  import("../aiphoto.js").then((a) => a.photoSearchButton($("ps-box"), (w) => { $("q").value = w; run(); })).catch(() => {});   // 127 · 40
  if (qs) run();
}

// ================================================================ Pagina del maker
export async function handlePage(h) {
  const id = await rpcOr("maker_by_handle", { p_handle: h.toLowerCase() }, null);
  if (!id || typeof id !== "string") { view().innerHTML = empty("🔗", t("Nessun maker con il link /{0}.", h)); return; }
  await makerPage(id);
}

export async function makerPage(id) {
  id = id.toLowerCase();
  const v = view();
  v.innerHTML = loading(t("Carico il profilo…"));
  const { data: m } = await sb.from("makers").select("*").eq("id", id).maybeSingle();
  if (!m) { v.innerHTML = empty("🙈", t("Profilo non disponibile"), t("Questo maker non è più visibile su PrintPrompt.")); return; }
  const mine = myId() === id;
  setTitle(m.display_name);
  const [stats, badges, printers, shop, reviews, gallery, pairs, services, loyalty, queue, level, follow, colors, busy, criteria, rphotos, rvideos, similar, isFav] = await Promise.all([
    rpcOr("maker_public_stats", { p_maker: id }, {}), rpcOr("maker_badges", { p_maker: id }, []),
    q(sb.from("maker_printers").select("*,model:printer_models(*)").eq("maker_id", id).eq("active", true)).catch(() => []),
    q(sb.from("shop_items").select("*").eq("maker_id", id).eq("active", true).order("created_at", { ascending: false })).catch(() => []),
    rpcOr("maker_reviews", { p_maker: id, p_limit: 30 }, []),
    q(sb.from("maker_gallery").select("photo_path, caption").eq("maker_id", id).order("created_at", { ascending: false }).limit(24)).catch(() => []),
    q(sb.from("finish_pairs").select("before_path, after_path, caption").eq("maker_id", id)).catch(() => []),
    q(sb.from("maker_services").select("name, price, per_piece").eq("maker_id", id)).catch(() => []),
    isGuest() || mine ? null : rpcOr("loyalty_status", { p_maker: id }, null),
    rpcOr("maker_queue", { p_maker: id }, null), rpcOr("maker_level", { p_maker: id }, null),
    rpcOr("follow_state", { p_maker: id }, null),
    q(sb.from("filament_stock").select("material,color,grams").eq("maker_id", id).gt("grams", 0)).catch(() => []),
    q(sb.from("maker_busy_days").select("day").eq("maker_id", id)).catch(() => []),
    rpcOr("maker_criteria", { p_maker: id }, null), rpcOr("maker_review_photos", { p_maker: id }, []), rpcOr("maker_review_videos", { p_maker: id }, []),
    rpcOr("similar_makers", { p_maker: id }, []), fav.get(id),
  ]);
  const badgeText = { fast: "Risponde in fretta", top: "Top maker", pro50: "50+ stampe consegnate", pro10: "10+ stampe consegnate", new: "Nuovo su PrintPrompt" };
  const today = new Date().toISOString().slice(0, 10);
  const awayNow = m.away_to && m.away_to >= today && (!m.away_from || m.away_from <= today);
  const awaySoon = m.away_from && m.away_from > today;
  const flashOn = m.flash_pct > 0 && m.flash_until && new Date(m.flash_until) > new Date();
  const pro = m.pro_until && new Date(m.pro_until) > new Date();
  const busySet = new Set(busy.map((b) => b.day));
  const next14 = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d.toISOString().slice(0, 10); });
  const startIn = (() => { const qd = (queue || 0); let i = 0, free = 0; while (i < 60) { const d = new Date(); d.setDate(d.getDate() + i); if (!busySet.has(d.toISOString().slice(0, 10))) { if (free >= Math.ceil(qd / 2)) return i; free++; } i++; } return i; })();
  const reviewsShown = reviews.filter((r) => !r.hidden || state.me?.is_admin || r.mine);
  const verifiedLine = m.verified ? `<span class="chip dark">✓ ${T("Maker verificato")}</span>` : "";
  v.innerHTML = `
    <div class="row" style="gap:16px;margin-top:8px">${avatar(m.display_name, m.avatar_path, true)}
      <div class="grow"><h1 translate="no">${esc(m.display_name)}${pro ? ' <span class="chip dark">PRO</span>' : ""}</h1>
      <div class="muted">${esc([m.city, stats?.rating_count ? `★ ${num(stats.rating_avg, 1)} (${stats.rating_count})` : t("Nuovo su PrintPrompt"),
        stats?.completed_count ? (stats.completed_count === 1 ? t("1 stampa consegnata") : t("{0} stampe consegnate", stats.completed_count)) : null].filter(Boolean).join(" · "))}</div>
      ${stats?.response_hours != null ? `<div class="small muted">${T("risponde di solito in {0}", respText(stats.response_hours))}</div>` : ""}
      <div class="small muted" id="dstats" data-m="${esc(m.id)}"></div>
      ${stats?.member_since ? `<div class="small muted">${T("su PrintPrompt da {0}", fmtDay(stats.member_since))}</div>` : ""}
      ${level?.level ? `<div class="small">${T("Maker {0}", t(level.level))} · ${level.done === 1 ? T("1 lavoro consegnato") : T("{0} lavori consegnati", level.done || 0)}</div>` : ""}</div>
      <div class="col">
        <button class="btn ghost small" id="fav" aria-label="${isFav ? T("Togli dai preferiti") : T("Aggiungi ai preferiti")}">${isFav ? "♥" : "♡"}</button>
        <button class="btn ghost small" id="share" aria-label="${T("Condividi il profilo")}">↗</button>
        <button class="btn ghost small" id="more" aria-label="${T("Altre azioni")}">⋮</button></div></div>
    <div class="row" style="margin:12px 0">${verifiedLine}
      ${(badges || []).map((b) => badgeText[b] ? chip(T(badgeText[b])) : "").join("")}
      ${m.eco ? chip("🌱 " + T("Usa filamento riciclato o compostabile"), "green") : ""}
      ${m.first_order_pct > 0 ? chip("🎁 " + T("−{0}% sulla prima stampa", m.first_order_pct), "dark") : ""}
      ${m.qty_discount_pct > 0 ? chip(T("−{0}% da {1} pezzi in su", m.qty_discount_pct, m.qty_discount_min || 5)) : ""}
      ${m.edu_discount_pct > 0 ? chip("🎓 " + T("−{0}% per scuole e FabLab verificati", m.edu_discount_pct)) : ""}
      ${m.offers_pickup ? chip(T("Ritiro di persona")) : ""}${m.offers_shipping ? chip(T("Spedizione")) : ""}
      ${queue != null ? chip(queue === 0 ? T("Nessun lavoro in coda") : queue === 1 ? T("1 lavoro in coda") : T("{0} lavori in coda", queue)) : ""}</div>
    ${follow ? `<div class="row"><button class="btn ghost small" id="follow">${follow.following ? T("Segui già") : T("Segui")}</button>
      <span class="small muted">${follow.followers === 1 ? T("1 persona lo segue") : T("{0} persone lo seguono", follow.followers || 0)}</span></div>` : ""}
    ${!m.active ? `<div class="notice">${mine ? T("Sei in pausa: gli altri non ti trovano sulla mappa finché non torni disponibile.") : T("Questo maker al momento è in pausa e non accetta nuove richieste.")}</div>` : ""}
    ${awayNow ? `<div class="notice">🌴 ${T("In ferie: rientra il {0}. Puoi scrivergli: le richieste partono al rientro.", fmtDay(m.away_to))}${m.away_message ? `<br><span translate="no">${esc(m.away_message)}</span>` : ""}</div>`
      : awaySoon ? `<div class="notice">🌴 ${T("In ferie dal {0} al {1}: se ti serve prima, scrivigli ora.", fmtDay(m.away_from), fmtDay(m.away_to))}</div>` : ""}
    ${m.min_price > 0 ? `<p class="small">${T("Ordine minimo {0} €", num(m.min_price))}</p>` : ""}
    ${m.hours ? `<p class="small">🕘 ${T("Risponde di solito: {0}", hoursText(m.hours))}</p>` : ""}
    ${m.warranty_days > 2 || m.urgent_pct > 0 ? `<p class="small">${[m.warranty_days > 2 ? T("Garanzia {0} giorni", m.warranty_days) : "", m.urgent_pct > 0 ? T("Accetta urgenze (+{0}%)", m.urgent_pct) : ""].filter(Boolean).join(" · ")}</p>` : ""}
    ${flashOn ? `<div class="card flash"><strong>🔥 ${esc(m.flash_label || t("Offerta a tempo"))} · −${m.flash_pct}%</strong><br><span class="small" id="flash-left"></span></div>` : ""}
    ${m.loyalty_every > 1 && m.loyalty_pct > 0 ? `<p>🎯 ${T("Fedeltà: ogni {0} stampe, la {0}ª con −{1}%", m.loyalty_every, m.loyalty_pct)}${loyalty?.eligible ? " · <strong>" + T("La tua prossima stampa con lui è quella scontata!") + "</strong>" : loyalty?.done != null ? " · " + T("Sei a {0} su {1}", loyalty.done % m.loyalty_every, m.loyalty_every) : ""}</p>` : ""}
    ${m.gift_enabled ? `<p>🎁 ${Number(m.gift_price) > 0 ? T("Confezione regalo con biglietto: +{0} €", num(m.gift_price)) : T("Confezione regalo con biglietto gratis")}</p>` : ""}
    ${services.length ? `<p>🧰 ${T("Servizi extra: {0}", services.map((s) => `${s.name} ${euro(s.price)}${s.per_piece ? t("/pezzo") : ""}`).join(" · "))}</p>` : ""}
    ${colors.length ? `<p class="small">🎨 ${T("Colori disponibili ora")}: <span translate="no">${esc([...new Set(colors.map((c) => `${c.material} ${c.color}`))].join(", "))}</span></p>` : ""}
    ${m.material_prices && Object.keys(m.material_prices).length ? `<p class="small">${T("Listino: {0}", Object.entries(m.material_prices).map(([k, val]) => `${k} ${num(val, 2)} €/g`).join(" · "))}</p>` : ""}
    ${m.bio ? `<p translate="no">${esc(m.bio)}</p>` : ""}
    <div class="card"><strong>${startIn === 0 ? T("Può iniziare il tuo lavoro oggi (stima)") : startIn === 1 ? T("Può iniziare il tuo lavoro domani (stima)") : T("Può iniziare il tuo lavoro tra circa {0} giorni (stima)", startIn)}</strong>
      <div class="days" style="margin-top:8px">${next14.map((d) => `<span class="day${busySet.has(d) ? " on" : ""}">${esc(new Date(d + "T12:00").toLocaleDateString(locale(), { weekday: "short", day: "numeric" }))}</span>`).join("")}</div>
      ${busySet.size ? `<p class="small muted">${T("In rosso i giorni pieni")}</p>` : ""}</div>
    <div class="row sticky-actions">
      ${mine ? `<span class="chip">${T("Questo è il tuo profilo")}</span><button class="btn ghost" id="embed">🔗 ${T("Pulsante per il tuo sito")}</button>` : m.active && printers.length ? `<a class="btn" href="#/nuova/${esc(id)}">📤 ${T("Richiedi una stampa")}</a><button class="btn ghost" id="ask">💬 ${T("Scrivi al maker")}</button>` : `<span class="chip">${T("Il maker è in pausa")}</span>`}
      <button class="btn ghost" id="cmp">${compareIds().includes(id) ? "✓ " : ""}${T("Confronta")}</button>
      <button class="btn ghost" id="col">📁 ${T("Collezione")}</button></div>
    ${shop.length ? `<h2>${T("Vetrina")}</h2><div class="shop">${shop.map((it) => `<a class="item" href="#/o/${esc(it.id)}">
        ${it.photo_path ? `<img src="${esc(photo(it.photo_path))}" alt="" loading="lazy">` : `<div class="ph"></div>`}
        <div><strong translate="no">${esc(it.title)}</strong><br>${euro(it.price)}</div></a>`).join("")}</div>` : ""}
    ${pairs.length ? `<h2>${T("Rifiniture: prima e dopo")}</h2><div class="row" style="overflow-x:auto;flex-wrap:nowrap;gap:12px;padding-bottom:6px">${pairs.map((x) => `
      <figure class="ba" style="margin:0;flex:none;width:260px"><div style="position:relative;width:260px;height:260px;border-radius:12px;overflow:hidden;background:#eee">
        <img src="${esc(photo(x.after_path))}" alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
        <img src="${esc(photo(x.before_path))}" alt="" loading="lazy" class="ba-before" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;clip-path:inset(0 50% 0 0)"></div>
        <input type="range" min="0" max="100" value="50" style="width:100%">${x.caption ? `<figcaption class="small muted" translate="no">${esc(x.caption)}</figcaption>` : ""}</figure>`).join("")}</div>` : ""}
    ${gallery.length ? `<h2>${T("I suoi lavori")}</h2><div class="photos">${gallery.map((g) => `<img src="${esc(photo(g.photo_path))}" alt="${esc(g.caption || "")}" loading="lazy" data-zoom="${esc(photo(g.photo_path))}">`).join("")}</div>` : ""}
    <h2>${printers.length === 1 ? T("1 stampante") : T("{0} stampanti", printers.length)}</h2>
    ${printers.length ? `<div class="list">${printers.map((p) => `<div class="maker">${p.photo_path ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(p.photo_path))}" alt="${T("Foto della stampante")}" data-zoom="${esc(photo(p.photo_path))}">` : `<div class="avatar">🖨️</div>`}
      <div class="grow"><strong translate="no">${esc(p.nickname || (p.model ? p.model.brand + " " + p.model.model : p.model_id))}</strong>${p.model?.status === "pending" ? " " + chip(T("Modello in attesa di verifica"), "warn") : ""}
      <div class="small muted">${esc((p.materials || []).join(", "))}${p.colors ? " · " + T("Colori: {0}", p.colors) : ""}</div>
      <div class="small">${T("{0} €/ora · {1} €/g", num(p.hourly_rate), num(p.gram_rate, 3))}</div></div>
      ${p.model_id && hasRoute("#/stampante/x") ? `<a class="btn ghost small" href="#/stampante/${esc(p.model_id)}">${T("Scheda tecnica ›")}</a>` : ""}</div>`).join("")}</div>` : `<p class="muted">${T("Nessuna stampante disponibile al momento.")}</p>`}
    ${printers.length ? quoteCardHtml(printers, m) : ""}
    ${Array.isArray(m.faq) && m.faq.length ? `<h2>${T("Domande frequenti")}</h2>${m.faq.map((x) => `<details class="review"><summary><strong translate="no">${esc(x.q)}</strong></summary><p translate="no">${esc(x.a)}</p></details>`).join("")}` : ""}
    <h2>${T("Recensioni")}</h2>
    ${criteria?.count ? `<div class="row">${[["quality", "Qualità"], ["punctuality", "Puntualità"], ["communication", "Comunicazione"]].map(([k, l]) => criteria[k] != null ? chip(`${T(l)} ★ ${num(criteria[k], 1)}`) : "").join("")}</div>` : ""}
    ${rphotos.length ? `<h3>${T("Foto dei clienti")}</h3><div class="photos">${rphotos.map((p) => `<img src="${esc(photo(p.photo_path))}" alt="${T("Foto del cliente")}" loading="lazy" data-zoom="${esc(photo(p.photo_path))}">`).join("")}</div>` : ""}
    ${rvideos.length ? `<h3>${T("Video dei clienti")}</h3><div class="photos">${rvideos.map((x) => `<video src="${esc(photo(x.video_path, "review-videos"))}" controls preload="none" style="width:200px;border-radius:12px"></video>`).join("")}</div>` : ""}
    ${reviewsShown.length ? reviewsShown.map((r) => `<div class="review" data-rid="${esc(r.request_id || "")}"><span class="stars">${stars(r.rating)}</span>
      <strong translate="no"> ${esc(r.author || t("Cliente"))}</strong> <span class="muted small">${esc(fmtDay(r.created_at))}${r.material ? " · " + T("Stampa in {0}", r.material) : ""}</span>${r.hidden ? " " + chip(T("Nascosta")) : ""}
      ${r.comment ? `<p translate="no">${esc(r.comment)}</p>` : ""}${r.reply ? `<p class="small muted">${T("Risposta di {0}", m.display_name)}: <span translate="no">${esc(r.reply)}</span></p>` : ""}
      <div class="row">${mine && !r.reply ? `<button class="btn ghost small" data-act="reply" data-id="${esc(r.request_id)}">${T("Rispondi alla recensione")}</button>` : ""}
      ${state.me?.is_admin ? `<button class="btn ghost small" data-act="hide" data-id="${esc(r.request_id)}|${r.hidden ? 0 : 1}">${r.hidden ? T("Mostra") : T("Nascondi")}</button>` : ""}
      ${!isGuest() && !mine ? `<button class="btn ghost small" data-act="reportReview" data-id="${esc(r.request_id)}">${T("Segnala")}</button>` : ""}</div></div>`).join("")
      : `<p class="muted">${T("Ancora nessuna recensione.")}</p>`}
    ${similar.length ? `<h2>${T("Maker simili vicini")}</h2><div class="list">${similar.slice(0, 6).map((s) => `<a class="maker" href="#/m/${esc(s.id)}">${avatar(s.display_name, s.avatar)}
      <span class="grow"><strong translate="no">${esc(s.display_name)}</strong><br><span class="small muted">${esc([s.city, km(s.distance_km), s.rating_count ? `★ ${num(s.rating_avg, 1)}` : ""].filter(Boolean).join(" · "))}</span></span></a>`).join("")}</div>` : ""}`;

  // interazioni
  if (flashOn) {
    const tick = () => {
      const el = $("flash-left"); if (!el) return;
      const s = Math.max(0, (new Date(m.flash_until) - new Date()) / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), mi = Math.floor((s % 3600) / 60);
      el.textContent = t("Finisce tra {0}: lo sconto è già nella stima della richiesta.", d ? `${d} g ${h} h` : h ? `${h} h ${mi} min` : `${mi} min`);
    };
    tick(); every(30000, tick);
  }
  v.querySelectorAll(".ba").forEach((b) => { const r = b.querySelector("input"), im = b.querySelector(".ba-before"); r.oninput = () => (im.style.clipPath = `inset(0 ${100 - r.value}% 0 0)`); });
  v.querySelectorAll("[data-zoom]").forEach((img) => (img.onclick = () => dialog(`<img src="${esc(img.dataset.zoom)}" alt="" style="width:100%;border-radius:12px"><div class="row end"><button class="btn" data-close-dialog>${T("Chiudi")}</button></div>`, { wide: true })));
  $("fav").onclick = async () => {
    if (needAccount(t("Per salvare i maker preferiti serve un account gratuito."))) return;
    const on = $("fav").textContent === "♡";
    try {
      if (on) await q(sb.from("favorite_makers").insert({ user_id: myId(), maker_id: id }));
      else await q(sb.from("favorite_makers").delete().eq("user_id", myId()).eq("maker_id", id));
      $("fav").textContent = on ? "♥" : "♡";
      toast(on ? t("Aggiunto ai preferiti") : t("Tolto dai preferiti"));
    } catch (e) { toast(errText(e)); }
  };
  $("share").onclick = () => share(t("{0} su PrintPrompt", m.display_name), m.handle ? `${location.origin}/${m.handle}` : `${location.origin}/m/?id=${id}`);
  $("more").onclick = () => reportDialog("maker", id);
  if ($("embed")) $("embed").onclick = () => embedDialog(id, m.handle);
  $("cmp").onclick = () => {
    const ids = compareIds();
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    setCompare(next);
    if (next.length >= 2 && hasRoute("#/confronta")) location.hash = "#/confronta"; else { toast(t("Aggiunto al confronto: aprine un altro")); makerPage(id); }
  };
  $("col").onclick = async () => (await import("./lists.js")).addToCollection("maker", id);
  const ask = $("ask");
  if (ask) ask.onclick = async () => {
    if (needAccount(t("Per scrivere ai maker serve un account gratuito."))) return;
    try { const rid = await rpc("start_inquiry", { p_maker: id }); location.hash = `#/chat/${rid}`; } catch (e) { toast(errText(e)); }
  };
  const fb = $("follow");
  if (fb) fb.onclick = async () => {
    if (needAccount(t("Per seguire un maker serve un account gratuito."))) return;
    try { await rpc("follow_set", { p_maker: id, p_on: !follow.following, p_notify: true }); if (!follow.following) toast(t("Ti avvisiamo quando mette oggetti nuovi in vetrina")); makerPage(id); } catch (e) { toast(errText(e)); }
  };
  import("./extra51.js").then((x) => x.markVerified(v, id)).catch(() => {});
  import("./extra52.js").then((x) => x.makerTrust52(v, id)).catch(() => {});
  import("./extra53.js").then((x) => x.makerExtras53(v, id)).then(() => import("./extra55.js")).then((x) => x.makerExtras55(v, id)).catch(() => {});
  wire(v, {
    reply: async (rid) => {
      const r = await formBox({ title: t("Rispondi alla recensione"), text: t("La risposta è pubblica e compare sotto la recensione nel tuo profilo."), fields: [{ id: "x", label: t("La tua risposta"), type: "textarea", max: 600, required: true }], ok: t("Pubblica") });
      if (!r) return;
      try { await rpc("review_reply", { p_request: rid, p_reply: r.x }); toast(t("Risposta pubblicata")); makerPage(id); } catch (e) { toast(errText(e)); }
    },
    hide: async (key) => { const [rid, h] = key.split("|"); try { await rpc("admin_set_review_hidden", { p_request: rid, p_hidden: h === "1" }); makerPage(id); } catch (e) { toast(errText(e)); } },
    reportReview: (rid) => reportDialog("review", rid),
  });
  wireQuote(printers, m);
}

// Stima del prezzo nella pagina del maker (QuoteCard): con il file STL o con volume e altezza
function quoteCardHtml(printers, m) {
  return `<div class="card" id="quote"><h2>${T("Stima il prezzo")}</h2>
    <div class="row"><button class="btn ghost small" id="qfile">📎 ${T("Carica file STL")}</button><span class="small muted" id="qinfo">${T("Riferimento: un portachiavi ≈ 5 cm³, una tazza ≈ 150 cm³. Per una stima precisa carica il file STL qui sopra.")}</span></div>
    <label for="qp">${T("Stampante")}</label><select id="qp">${printers.map((p) => `<option value="${esc(p.id)}">${esc(p.nickname || (p.model ? p.model.brand + " " + p.model.model : p.model_id))}</option>`).join("")}</select>
    <label for="qm">${T("Materiale")}</label><select id="qm"></select>
    <button class="btn ghost small" id="qphoto">📷 ${T("Stima da una foto")}</button>
    <div class="row"><label>${T("Volume del pezzo: {0} cm³", "")}<input id="qv" inputmode="decimal" value="20" style="width:120px"></label>
      <label>${T("Altezza del pezzo: {0} mm", "")}<input id="qh" inputmode="decimal" value="40" style="width:120px"></label>
      <label>${T("Quantità")}<input id="qq" type="number" min="1" max="50" value="1" style="width:90px"></label></div>
    <div class="row">${m.offers_pickup ? `<label class="chip"><input type="radio" name="qd" value="pickup" checked> ${T("Ritiro di persona")}</label>` : ""}
      ${m.offers_shipping ? `<label class="chip"><input type="radio" name="qd" value="shipping" ${m.offers_pickup ? "" : "checked"}> ${T("Spedizione")}</label>` : ""}</div>
    <div id="qres"></div></div>`;
}
function wireQuote(printers, m) {
  if (!$("quote")) return;
  let fit = null;
  const fill = () => {
    const p = printers.find((x) => x.id === $("qp").value);
    $("qm").innerHTML = (p?.materials || []).map((x) => `<option>${esc(x)}</option>`).join("");
    calc();
  };
  const calc = () => {
    const p = printers.find((x) => x.id === $("qp").value);
    const vol = parseDecimal($("qv").value), h = parseDecimal($("qh").value);
    const shipping = document.querySelector("input[name=qd]:checked")?.value === "shipping";
    const r = p && vol > 0 && quote({ model: p.model, hourlyRate: Number(p.hourly_rate), gramRate: Number(p.gram_rate), material: $("qm").value, volumeCm3: vol, heightMm: h || 0, quantity: +$("qq").value || 1, shipping,
      shipFn: (goods) => { const side = Math.cbrt(vol) * 10; return shipCost(m.ship_rates, fit?.x ?? side, fit?.y ?? side, fit?.z ?? (h || side), +$("qq").value || 1, goods); } });
    const fitLine = fit && p?.model?.build_x ? (() => { const d = [fit.x, fit.y, fit.z].sort((a, b) => b - a), b = [p.model.build_x, p.model.build_y, p.model.build_z].sort((a, c) => c - a);
      return d[0] <= b[0] && d[1] <= b[1] && d[2] <= b[2] ? `<p class="small">✓ ${T("Il tuo modello entra ({0})", sizeLabel(fit.x, fit.y, fit.z))}</p>` : `<p class="small bad">${T("Non entra: il pezzo misura {0}, il piano è {1}. Riduci la scala o dividilo in parti.", sizeLabel(fit.x, fit.y, fit.z), sizeLabel(p.model.build_x, p.model.build_y, p.model.build_z))}</p>`; })() : "";
    $("qres").innerHTML = fitLine + (!r ? `<p class="muted">${T("Per questa stampante mancano i dati per stimare il tempo.")}</p>` : `
      <p class="big">${euro(r.total)}</p><p>${shipping ? T("Pronto in ~{0} gg · a casa tua in ~{1} gg lavorativi", r.readyInDays, r.deliveryInDays) : T("Pronto da ritirare in ~{0} gg lavorativi", r.readyInDays)}</p>
      <details><summary>${T("Come si calcola il prezzo?")}</summary><table class="calc">
        <tr><td>${T("Materiale ({0} g × {1} €)", num(r.grams, 0), num(p.gram_rate, 3))}</td><td>${euro(r.materialCost)}</td></tr>
        <tr><td>${T("Stampa ({0} × {1} €/h)", fmtMinutes(r.minutes), num(p.hourly_rate))}</td><td>${euro(r.machineCost)}</td></tr>
        <tr><td>${T("Preparazione")}</td><td>${euro(r.setupFee)}</td></tr><tr><th>${T("Al maker")}</th><th>${euro(r.subtotal)}</th></tr>
        <tr><td>${T("Servizio PrintPrompt ({0}%)", Math.round(PRICING.COMMISSION * 100))}</td><td>${euro(r.commission)}</td></tr>
        ${shipping ? `<tr><td>${T("Spedizione (Italia)")}</td><td>${r.shipping ? euro(r.shipping) : T("gratis")}</td></tr>` : ""}<tr><th>${T("Totale stimato")}</th><th>${euro(r.total)}</th></tr></table>
        <p class="small muted">${T("Stima indicativa. Il prezzo finale lo conferma il maker dopo aver visto il modello.")}</p></details>`);
  };
  $("qp").onchange = fill;
  ["qm", "qv", "qh", "qq"].forEach((x) => $(x).addEventListener("input", calc));
  document.querySelectorAll("input[name=qd]").forEach((r) => (r.onchange = calc));
  // 127 · 1: misure stimate dall'AI da una foto con una moneta
  $("qphoto").onclick = async () => (await import("../aiphoto.js")).photoQuoteDialog((r) => {
    fit = { x: r.size_x_mm, y: r.size_y_mm, z: r.size_z_mm };
    $("qv").value = String(Math.max(1, Math.round(r.volume_cm3))); $("qh").value = String(Math.max(1, Math.round(r.size_z_mm)));
    $("qinfo").textContent = t("Dalla foto: {0} · {1}", r.object, sizeLabel(r.size_x_mm, r.size_y_mm, r.size_z_mm));
    calc();
  });
  $("qfile").onclick = () => {
    const i = document.createElement("input"); i.type = "file"; i.accept = MODEL_ACCEPT;
    i.onchange = async () => {
      try {
        const s = await loadStlFile(i.files[0]);
        fit = s.info;
        state.stl = { name: s.name, file: s.file || i.files[0], original: s.original || null, from: s.from || "", parts: s.parts || 1, pos: s.pos, modified: false, unit: "mm", scale: 100, tiny: Math.max(s.info.x, s.info.y, s.info.z) < 5 };
        $("qv").value = num(s.info.cm3, 1); $("qh").value = num(s.info.z, 0);
        $("qinfo").textContent = t("Pezzo dal tuo file: {0} cm³ · {1}", num(s.info.cm3, 1), sizeLabel(s.info.x, s.info.y, s.info.z));
        calc();
      } catch (e) { toast(errText(e)); }
    };
    i.click();
  };
  fill();
}

// ================================================================ Oggetto della vetrina
export async function itemPage(id) {
  const { data: it } = await sb.from("shop_items").select("*").eq("id", id.toLowerCase()).maybeSingle();
  if (!it) { view().innerHTML = empty("📦", t("Questo oggetto non è più disponibile.")); return; }
  const { data: m } = await sb.from("makers").select("id, display_name, city, avatar_path").eq("id", it.maker_id).maybeSingle();
  const saved = isGuest() ? null : (await sb.from("shop_favorites").select("item_id").eq("user_id", myId()).eq("item_id", it.id).maybeSingle()).data;
  setTitle(it.title);
  const pics = [it.photo_path, ...(it.photos || [])].filter(Boolean);
  view().innerHTML = `
    ${pics.length ? `<div class="photos">${pics.map((p) => `<img src="${esc(photo(p))}" alt="" style="width:300px;height:240px">`).join("")}</div>` : ""}
    <h1 translate="no">${esc(it.title)}</h1><p class="big">${euro(it.price)}</p>
    ${it.description ? `<p translate="no">${esc(it.description)}</p>` : ""}
    ${it.bundle_items ? `<p>📦 ${T("Contiene: {0}", it.bundle_items)}</p>` : ""}
    ${it.material ? `<p class="muted">${T("Materiale: {0}", it.material)}</p>` : ""}
    ${m ? `<a class="maker" href="#/m/${esc(m.id)}" style="margin:12px 0">${avatar(m.display_name, m.avatar_path)}
      <div class="grow"><strong translate="no">${esc(m.display_name)}</strong><div class="muted small">${esc(m.city || "")} · ${T("vedi la vetrina")}</div></div></a>` : ""}
    <div class="row"><button class="btn" id="buy" ${it.active ? "" : "disabled"}>${it.active ? T("Ordina") : T("Non disponibile")}</button>
      <button class="btn ghost" id="save">${saved ? "♥" : "♡"} ${T("Salva")}</button><button class="btn ghost" id="col">📁 ${T("Collezione")}</button>
      <button class="btn ghost" id="share">${T("Condividi")}</button></div>`;
  $("buy").onclick = () => orderDialog(it);
  import("./extra53.js").then((x) => x.itemExtras53(view(), it)).then(() => import("./extra54.js")).then((x) => x.itemExtras54(view(), it)).catch(() => {});
  $("share").onclick = () => share(it.title, location.href);
  $("col").onclick = async () => (await import("./lists.js")).addToCollection("item", it.id);
  $("save").onclick = async () => {
    if (needAccount()) return;
    const on = $("save").textContent.startsWith("♡");
    try {
      if (on) await q(sb.from("shop_favorites").insert({ user_id: myId(), item_id: it.id, saved_price: it.price }));
      else await q(sb.from("shop_favorites").delete().eq("user_id", myId()).eq("item_id", it.id));
      $("save").textContent = (on ? "♥ " : "♡ ") + t("Salva");
      toast(on ? t("Salvato: ti avvisiamo se il prezzo scende") : t("Tolto dai salvati"));
    } catch (e) { toast(errText(e)); }
  };
}
export function orderDialog(it) {
  const variants = Array.isArray(it.variants) ? it.variants : [];
  const d = dialog(`${[it.photo_path, ...(it.photos || [])].filter(Boolean).length ? `<div class="photos">${[it.photo_path, ...(it.photos || [])].filter(Boolean).map((p) => `<img src="${esc(photo(p))}" alt="" style="width:220px;height:180px">`).join("")}</div>` : ""}
    <h2 translate="no">${esc(it.title)}</h2>${it.description ? `<p translate="no">${esc(it.description)}</p>` : ""}
    ${variants.length ? `<label>${T("Variante")}</label><select id="v">${variants.map((x, i) => `<option value="${i}">${esc(x.name)}${x.extra > 0 ? " +" + euro(x.extra) : ""}</option>`).join("")}</select>` : ""}
    <label>${T("Quantità")}</label><input type="number" id="qty" min="1" max="50" value="1"><p><strong id="tot"></strong></p>
    <p class="small muted">${T("Il maker riceve l'ordine con il prezzo già pronto: lo confermi in chat.")}</p>
    <button class="btn ghost small" id="grp">👥 ${T("Ordine di gruppo (sconto quantità insieme ad amici)")}</button>
    <div class="row end"><button class="btn ghost" id="no">${T("Annulla")}</button><button class="btn" id="ok">${T("Ordina")}</button></div>`);
  const unit = () => Number(it.price) + Number(variants[d.querySelector("#v")?.value ?? -1]?.extra || 0);
  const upd = () => (d.querySelector("#tot").textContent = t("Totale: {0}", euro(unit() * Math.max(1, Number(d.querySelector("#qty").value) || 1))));
  upd();
  d.querySelector("#qty").oninput = upd;
  d.querySelector("#v")?.addEventListener("change", upd);
  d.querySelector("#no").onclick = () => d.close();
  d.querySelector("#grp").onclick = async () => {
    const x = variants[d.querySelector("#v")?.value ?? -1];
    d.close();
    (await import("./order.js")).startGroup(it.id, Math.min(50, Math.max(1, Number(d.querySelector("#qty").value) || 1)), x?.name ?? null);
  };
  d.querySelector("#ok").onclick = async () => {
    if (needAccount(t("Per ordinare serve un account gratuito."))) return d.close();
    try {
      const x = variants[d.querySelector("#v")?.value ?? -1];
      const rid = await rpc("shop_order", { p_item: it.id, p_quantity: Math.min(50, Math.max(1, Number(d.querySelector("#qty").value) || 1)), p_variant: x?.name ?? null });
      d.close();
      location.hash = `#/chat/${rid}`;
    } catch (e) { toast(errText(e)); }
  };
}

// ================================================================ Confronto
export async function compare() {
  setTitle(t("Confronto"));
  const ids = compareIds();
  const v = view();
  if (ids.length < 2) { v.innerHTML = backBar(t("Confronto"), "#/") + empty("⚖️", t("Scegli almeno due maker"), t("Nella pagina di un maker tocca \"Confronta\".")); return; }
  v.innerHTML = backBar(t("Confronto"), "#/") + loading();
  const rows = await Promise.all(ids.map(async (id) => {
    const [mk, st, pr, cr, rm] = await Promise.all([
      sb.from("makers").select("*").eq("id", id).maybeSingle().then((r) => r.data),
      rpcOr("maker_public_stats", { p_maker: id }, {}),
      q(sb.from("maker_printers").select("hourly_rate,materials").eq("maker_id", id).eq("active", true)).catch(() => []),
      rpcOr("maker_criteria", { p_maker: id }, null), rpcOr("makers_response_minutes", { p_ids: [id] }, []),
    ]);
    return { id, mk, st, pr, cr, resp: rm[0]?.minutes };
  }));
  const ok = rows.filter((r) => r.mk);
  const line = (label, f) => `<tr><th>${T(label)}</th>${ok.map((r) => `<td>${f(r)}</td>`).join("")}</tr>`;
  v.innerHTML = `${backBar(t("Confronto"), "#/")}<div style="overflow-x:auto"><table class="calc compare">
    <tr><th></th>${ok.map((r) => `<th><a href="#/m/${esc(r.id)}" translate="no">${esc(r.mk.display_name)}</a></th>`).join("")}</tr>
    ${line("Città", (r) => u(r.mk.city || ""))}
    ${line("Voto", (r) => (r.st?.rating_count ? `★ ${num(r.st.rating_avg, 1)} (${r.st.rating_count})` : T("nessuno")))}
    ${line("Stampe consegnate", (r) => r.st?.completed_count ?? 0)}
    ${line("Risponde in", (r) => (r.resp == null ? "–" : r.resp < 60 ? T("meno di 1 h") : T("circa {0} h", Math.round(r.resp / 60))))}
    ${line("Prezzo da", (r) => (r.pr.length ? `${num(Math.min(...r.pr.map((p) => +p.hourly_rate)))} €/h` : "–"))}
    ${line("Stampanti", (r) => r.pr.length)}
    ${line("Materiali", (r) => esc([...new Set(r.pr.flatMap((p) => p.materials || []))].join(", ")))}
    ${line("Consegna", (r) => [r.mk.offers_pickup ? T("ritiro") : "", r.mk.offers_shipping ? T("spedizione") : ""].filter(Boolean).join(", "))}
    ${line("Qualità", (r) => (r.cr?.quality != null ? `★ ${num(r.cr.quality, 1)}` : "–"))}
    ${line("Puntualità", (r) => (r.cr?.punctuality != null ? `★ ${num(r.cr.punctuality, 1)}` : "–"))}
    ${line("Sconto prima stampa", (r) => (r.mk.first_order_pct ? `−${r.mk.first_order_pct}%` : "–"))}
    ${line("Verificato", (r) => (r.mk.verified ? "✓" : "–"))}
    <tr><th></th>${ok.map((r) => `<td><a class="btn small" href="#/m/${esc(r.id)}">${T("Profilo")}</a></td>`).join("")}</tr></table></div>
    <button class="btn ghost" id="clear">${T("Svuota il confronto")}</button>`;
  $("clear").onclick = () => { setCompare([]); location.hash = "#/"; };
}

// ================================================================ Catalogo stampanti
export async function catalog() {
  setTitle(t("Catalogo stampanti"));
  const v = view();
  v.innerHTML = backBar(t("Catalogo stampanti"), "#/") + loading();
  const all = await q(sb.from("printer_models").select("*").order("brand").order("model")).catch(() => []);
  const visible = all.filter((p) => p.status === "approved" || p.created_by === myId() || state.me?.is_admin);
  const brands = [...new Set(visible.map((p) => p.brand))].sort();
  v.innerHTML = `${backBar(t("Catalogo stampanti"), "#/")}
    <div class="row"><input id="cq" class="grow" type="search" placeholder="${T("Cerca marca o modello")}"><select id="cb" style="width:auto"><option value="">${T("Tutte le marche")}</option>${brands.map((b) => `<option>${esc(b)}</option>`).join("")}</select></div>
    <h2 id="cc"></h2><div class="list" id="cl"></div>`;
  const draw = () => {
    const qq = $("cq").value.trim().toLowerCase(), b = $("cb").value;
    const list = visible.filter((p) => (!b || p.brand === b) && (!qq || `${p.brand} ${p.model}`.toLowerCase().includes(qq)));
    $("cc").textContent = list.length === 1 ? t("1 stampante") : t("{0} stampanti", list.length);
    $("cl").innerHTML = list.length ? list.map((p) => `<a class="maker" href="#/stampante/${esc(p.id)}">${p.image_url ? `<img class="avatar" style="border-radius:10px" src="${esc(photo(p.image_url, "catalog-photos"))}" alt="">` : `<div class="avatar">🖨️</div>`}
      <span class="grow"><strong>${esc(p.brand + " " + p.model)}</strong><br><span class="small muted">${esc(p.technology === "Resina" ? t("Resina") : t("Filamento (FDM)"))} · ${num(p.build_x, 0)}×${num(p.build_y, 0)}×${num(p.build_z, 0)} mm</span></span>
      ${p.status === "pending" ? chip(T("In attesa"), "warn") : p.status === "rejected" ? chip(T("Rifiutata"), "bad") : ""}</a>`).join("")
      : empty("🔎", t("Nessuna stampante trovata"), t("Prova con un'altra parola o togli i filtri."));
  };
  $("cq").oninput = draw; $("cb").onchange = draw;
  draw();
}

export async function printerModel(id) {
  const { data: p } = await sb.from("printer_models").select("*").eq("id", id).maybeSingle();
  if (!p) { view().innerHTML = backBar(t("Stampante"), "#/catalogo") + empty("🖨️", t("Stampante non trovata"), t("Potrebbe essere stata rimossa dal catalogo.")); return; }
  setTitle(p.brand + " " + p.model);
  const resin = p.technology === "Resina";
  const row = (l, val) => (val == null || val === "" ? "" : `<tr><td>${T(l)}</td><td>${esc(val)}</td></tr>`);
  view().innerHTML = `${backBar(p.brand + " " + p.model, "#/catalogo")}
    ${p.image_url ? `<img src="${esc(photo(p.image_url, "catalog-photos"))}" alt="" style="max-width:100%;max-height:320px;border-radius:14px">${p.image_credit ? `<p class="small muted">${esc(p.image_credit)}</p>` : ""}` : ""}
    ${p.status === "pending" ? `<div class="notice">${T("In attesa di verifica: gli altri utenti la vedranno dopo l'approvazione.")}</div>` : ""}
    ${p.description ? `<p>${esc(p.description)}</p>` : ""}
    <table class="calc">${row("Tecnologia", resin ? t("Resina") : t("Filamento (FDM)"))}${row("Cinematica", p.kinematics)}
      ${row("Volume di stampa", `${num(p.build_x, 0)} × ${num(p.build_y, 0)} × ${num(p.build_z, 0)} mm`)}
      ${row("Velocità massima", p.max_speed_mm_s ? p.max_speed_mm_s + " mm/s" : null)}${row("Velocità verticale", p.max_z_speed_mm_h ? p.max_z_speed_mm_h + " mm/h" : null)}
      ${row("Ugello", p.max_nozzle_c ? t("fino a {0} °C", p.max_nozzle_c) : null)}${row("Camera", p.enclosure)}${row("Multicolore", p.multicolor)}</table>
    <h2>${T("Materiali")}</h2><div class="row">${(p.materials || []).map((x) => chip(esc(t(x)))).join("")}</div>
    <div class="card"><h2>${T("Stima del tempo di stampa")}</h2>
      <div class="row"><label>${T("Volume del pezzo: {0} cm³", "")}<input id="ev" inputmode="decimal" value="20" style="width:110px"></label>
      <label>${T("Altezza del pezzo: {0} mm", "")}<input id="eh" inputmode="decimal" value="40" style="width:110px"></label></div><p id="er"></p>
      <p class="small muted">${resin ? T("Stima indicativa: pezzo pieno, supporti 10%, 6 min di preparazione.") : T("Stima indicativa: pareti 30%, riempimento 15%, supporti 10%, 6 min di preparazione.")}</p></div>
    ${p.source_url ? `<p class="small">${T("Fonte dei dati: {0}", "")}<a href="${esc(p.source_url)}" target="_blank" rel="noopener">${esc(new URL(p.source_url).host)}</a></p>` : ""}`;
  const calc = () => {
    const r = quote({ model: p, hourlyRate: 0, gramRate: 0, material: resin ? "Resina standard" : "PLA", volumeCm3: parseDecimal($("ev").value) || 0, heightMm: parseDecimal($("eh").value) || 0 });
    $("er").innerHTML = r ? `<strong>${fmtMinutes(r.minutes)}</strong> · ${num(r.grams, 0)} g${resin ? " " + T("di resina") : ""}` : T("Dati insufficienti per stimare questa stampante.");
  };
  $("ev").oninput = calc; $("eh").oninput = calc;
  calc();
}

// 12 · Tempi di consegna reali: "di solito consegna in N giorni" (dagli ultimi 12 mesi)
new MutationObserver(() => {
  const el = document.getElementById("dstats");
  if (!el || el.dataset.done) return;
  el.dataset.done = "1";
  rpcOr("maker_delivery_stats", { p_maker: el.dataset.m }, null).then((x) => {
    if (x?.median_days != null) el.textContent = "🚚 " + t("di solito consegna in {0} giorni (su {1} lavori)", num(Math.max(1, +x.median_days), 0), x.count);
  });
}).observe(document.body, { childList: true, subtree: true });
