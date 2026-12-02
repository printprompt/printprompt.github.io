// PrintPrompt web — 127 · L'AI guarda una foto (come AiFotoUi.kt dell'app):
// 1 · stima da una foto con una moneta · 36 · stampa venuta male? · 40 · cerca con una foto
import { t, T, esc, num, view, $, setTitle, backBar, dialog, toast, errText, isGuest, requireAccount, state, locale } from "./core.js";
import { aiAssist } from "./ai.js";

/** Foto ridotta (lato massimo [max]) in JPEG base64, come la prepara l'app. */
export async function imageB64(file, max = 1024) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("PP: " + t("Non riesco a leggere la foto.")); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return { b64: c.toDataURL("image/jpeg", 0.82).split(",")[1], url: c.toDataURL("image/jpeg", 0.6) };
}
const pick = () => new Promise((res) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => res(i.files?.[0] || null); i.click(); });
export const confidenceLabel = (c) => ({ high: t("stima abbastanza precisa"), medium: t("stima indicativa") })[c] || t("stima molto approssimativa");

// ---------------------------------------------------------------- 1 · Stima da una foto
export function photoQuoteDialog(onUse) {
  if (isGuest()) return toast(t("Crea un account gratuito per usare l'AI."));
  const COINS = [["2e", "2 €"], ["1e", "1 €"], ["50c", "50 cent"], ["card", t("Carta bancomat")], ["", t("Niente")]];
  const dl = dialog(`<h2>📷 ${T("Stima da una foto")}</h2>
    <p class="small">${T("Fotografa l'oggetto dall'alto con una moneta accanto: l'AI la usa come righello e stima misure e volume.")}</p>
    <p><strong>${T("Cosa c'è accanto all'oggetto?")}</strong></p>
    <div class="row wrap">${COINS.map(([k, l], i) => `<label class="chip"><input type="radio" name="coin" value="${k}"${i === 1 ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div>
    <label for="pq-n">${T("Cosa ti serve (facoltativo)")}</label><input id="pq-n" maxlength="200">
    <button class="btn ghost wide" id="pq-f">📷 ${T("Scatta o scegli una foto")}</button>
    <img id="pq-img" class="ai-photo" hidden alt=""><div id="pq-res"></div>
    <div class="row end"><button class="btn ghost" data-no>${T("Chiudi")}</button><button class="btn" id="pq-use" hidden>${T("Usa queste misure")}</button></div>`);
  let last = null;
  dl.querySelector("[data-no]").onclick = () => dl.close();
  dl.querySelector("#pq-use").onclick = () => { if (last) onUse(last); dl.close(); };
  dl.querySelector("#pq-f").onclick = async () => {
    const f = await pick(); if (!f) return;
    const res = dl.querySelector("#pq-res"), img = dl.querySelector("#pq-img"), use = dl.querySelector("#pq-use");
    use.hidden = true; last = null;
    try {
      const p = await imageB64(f); img.src = p.url; img.hidden = false;
      res.innerHTML = `<p class="muted">${T("Guardo la foto…")}</p>`;
      const coin = dl.querySelector("input[name=coin]:checked")?.value || "";
      const r = await aiAssist("photo_quote", { image_b64: p.b64, coin, note: dl.querySelector("#pq-n").value.trim() });
      last = r; use.hidden = false;
      res.innerHTML = `<h3>${esc(r.object)}</h3>${r.printable ? "" : `<p class="bad">⚠️ ${T("L'AI pensa che non sia adatto alla stampa 3D.")}</p>`}
        <p>${T("Misure: {0} × {1} × {2} mm", num(r.size_x_mm, 0), num(r.size_y_mm, 0), num(r.size_z_mm, 0))}<br>${T("Volume di materiale: circa {0} cm³", num(r.volume_cm3, 0))}
        ${r.material ? `<br>${T("Materiale consigliato: {0}", r.material)}` : ""}</p><p class="small muted">${esc(confidenceLabel(r.confidence))}${r.notes ? " · " + esc(r.notes) : ""}</p>`;
    } catch (e) { res.innerHTML = `<p class="bad small">${esc(errText(e))}</p>`; }
  };
}

// ---------------------------------------------------------------- 40 · Cerca con una foto
/** Pulsante sotto la ricerca: l'AI riconosce l'oggetto e propone le parole da cercare. */
export function photoSearchButton(box, onWord) {
  if (!box) return;
  box.innerHTML = `<button class="btn ghost small" id="ps-go">📷 ${T("Cerca con una foto")}</button><div id="ps-out"></div>`;
  const out = box.querySelector("#ps-out");
  box.querySelector("#ps-go").onclick = async (ev) => {
    const b = ev.currentTarget;
    if (isGuest()) return toast(t("Crea un account gratuito per usare l'AI."));
    const f = await pick(); if (!f) return; b.disabled = true; b.textContent = t("Guardo la foto…");
    try {
      const r = await aiAssist("photo_search", { image_b64: (await imageB64(f)).b64 });
      const words = [...new Set((r.keywords || []).map((w) => String(w).trim()).filter(Boolean))].slice(0, 5);
      out.innerHTML = `<p class="small muted">✨ ${esc([t("Sembra: {0}", r.object), r.tip].filter(Boolean).join(" · "))}</p>
        <div class="row wrap">${words.map((w) => `<button class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>`;
      out.querySelectorAll("[data-w]").forEach((c) => (c.onclick = () => onWord(c.dataset.w)));
      if (!words.length) out.innerHTML = `<p class="small">${T("Non ho riconosciuto l'oggetto: prova a scrivere cosa cerchi.")}</p>`;
    } catch (e) { out.innerHTML = `<p class="bad small">${esc(errText(e))}</p>`; }
    b.disabled = false; b.textContent = "📷 " + t("Cerca con una foto");
  };
}

// ---------------------------------------------------------------- 36 · Stampa venuta male?
export async function defectHelpPage() {
  setTitle(t("Stampa venuta male?"));
  if (requireAccount(t("Crea un account gratuito per usare l'AI."))) return;
  view().innerHTML = `${backBar(t("Stampa venuta male?"), "#/profilo")}<div class="narrow">
    <p>${T("Fotografa il pezzo da vicino, con buona luce, e scrivi cosa non va: l'AI ti dice le cause più probabili e cosa cambiare.")}</p>
    <button class="btn ghost wide" id="dh-f">📷 ${T("Scatta o scegli una foto")}</button><img id="dh-img" class="ai-photo" hidden alt="">
    <div class="row wrap"><label class="chip"><input type="radio" name="tech" value="fdm" checked> ${T("Filamento (FDM)")}</label><label class="chip"><input type="radio" name="tech" value="resin"> ${T("Resina")}</label></div>
    <label for="dh-m">${T("Materiale")}</label><select id="dh-m">${["PLA", "PETG", "ABS", "ASA", "TPU", "NYLON"].map((m) => `<option>${m}</option>`).join("")}</select>
    <label for="dh-t">${T("Cosa non va? (facoltativo)")}</label><textarea id="dh-t" maxlength="400" rows="2" placeholder="${T("Es. fili tra le parti, angoli che si alzano, strati spostati")}"></textarea>
    <button class="btn wide" id="dh-go" disabled>✨ ${T("Trova il problema")}</button><div id="dh-res" style="margin-top:12px"></div></div>`;
  let photo = null;
  document.querySelectorAll("input[name=tech]").forEach((r) => (r.onchange = () => { $("dh-m").disabled = r.value === "resin" && r.checked; }));
  $("dh-f").onclick = async () => {
    const f = await pick(); if (!f) return;
    try { photo = await imageB64(f); $("dh-img").src = photo.url; $("dh-img").hidden = false; $("dh-go").disabled = false; $("dh-res").innerHTML = ""; }
    catch (e) { toast(errText(e)); }
  };
  $("dh-go").onclick = async () => {
    if (!photo) return;
    const b = $("dh-go"), res = $("dh-res"), resin = document.querySelector("input[name=tech]:checked")?.value === "resin";
    b.disabled = true; b.textContent = t("Guardo la foto…");
    try {
      const r = await aiAssist("defect_help", { image_b64: photo.b64, description: $("dh-t").value.trim(), technology: resin ? "resin" : "fdm", material: resin ? "Resina" : $("dh-m").value });
      res.innerHTML = `<h3>${r.verdict === "diagnosed" ? "🔎" : "❔"} ${esc(r.summary)}</h3>${r.check_first ? `<p>👉 ${T("Controlla per prima cosa: {0}", r.check_first)}</p>` : ""}
        ${(r.causes || []).map((c) => `<div class="card"><strong>${esc(c.problem)}</strong><p class="small">${T("Causa probabile: {0}", c.cause)}</p><p class="small">${T("Cosa fare: {0}", c.fix)}</p>${c.settings ? `<p class="small muted">⚙️ ${esc(c.settings)}</p>` : ""}</div>`).join("")}
        <p class="small muted">${T("Lo fa l'AI da una foto: può sbagliare. Cambia una cosa alla volta e fai una prova piccola.")}</p>`;
    } catch (e) { res.innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
    b.disabled = false; b.textContent = "✨ " + t("Trova il problema");
  };
}

// ---------------------------------------------------------------- 55 · Assistente vocale (come VoceUi.kt dell'app)
const VOICE_GO = { explore: "#/", create: "#/crea", requests: "#/richieste", chat: "#/chat", open_request: "#/aperte/nuova", calculator: "#/calcola",
  defect_help: "#/difetti", maintenance: "#/maker/manutenzione", spools: "#/maker/magazzino", guides: "#/aiuto" };
const voiceLabel = (a) => ({ explore: t("Apri Esplora"), create: t("Apri Crea"), requests: t("Apri le richieste"), chat: t("Apri le chat"), open_request: t("Pubblica una richiesta aperta"),
  calculator: t("Calcola il prezzo"), defect_help: t("Stampa venuta male?"), maintenance: t("Manutenzione stampanti"), spools: t("Magazzino filamenti"), guides: t("Guide") })[a];

export async function voicePage() {
  setTitle(t("Assistente vocale"));
  if (requireAccount(t("Crea un account gratuito per usare l'AI."))) return;
  const isMaker = !!state.maker;
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let speakOn = true;
  view().innerHTML = `${backBar(t("Assistente vocale"), "#/profilo")}<div class="narrow voice">
    <p class="muted">${T("Tocca il microfono e chiedi, per esempio: \"Quanto costa stampare un portachiavi?\" o \"Dove vedo i miei ordini?\". Rispondo a voce e ti porto nel posto giusto.")}</p>
    <label class="check"><input type="checkbox" id="vc-speak" checked> <span>🔊 ${T("Voce attiva")}</span></label>
    <div id="vc-log" class="voice-log"></div>
    <form class="searchbar" id="vc-f"><input id="vc-q" maxlength="300" placeholder="${T("…oppure scrivi la domanda")}" autocomplete="off">
      <button type="button" class="btn ghost" id="vc-mic" ${Rec ? "" : "hidden"} aria-label="${T("Parla")}">🎤</button><button class="btn">${T("Invia")}</button></form>
    ${Rec ? "" : `<p class="small muted">${T("Questo browser non riconosce la voce: scrivi la domanda (le risposte si possono ascoltare).")}</p>`}</div>`;
  const log = $("vc-log");
  const say = (txt) => { if (!speakOn || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = locale(); speechSynthesis.speak(u); };
  $("vc-speak").onchange = (e) => { speakOn = e.target.checked; if (!speakOn) window.speechSynthesis?.cancel(); };
  const ask = async (q) => {
    q = String(q || "").trim(); if (q.length < 2) return;
    const turn = document.createElement("div"); turn.className = "voice-turn";
    turn.innerHTML = `<p class="voice-q">🗣 ${esc(q)}</p><div class="card voice-a"><p class="muted">${T("Ci penso…")}</p></div>`;
    log.append(turn); turn.scrollIntoView({ block: "end" });
    const a = turn.querySelector(".voice-a");
    try {
      const r = await aiAssist("voice", { question: q, is_maker: isMaker });
      const go = VOICE_GO[r.action] && (isMaker || !["maintenance", "spools"].includes(r.action)) ? VOICE_GO[r.action] : null;
      a.innerHTML = `<p>${esc(r.reply)}</p><div class="row"><button class="btn ghost small" data-say>🔊 ${T("Riascolta")}</button>${go ? `<a class="btn small" href="${go}">${esc(voiceLabel(r.action))}</a>` : ""}</div>`;
      a.querySelector("[data-say]").onclick = () => { const was = speakOn; speakOn = true; say(r.reply); speakOn = was; };
      say(r.reply);
    } catch (e) { a.innerHTML = `<p class="bad">${esc(errText(e))}</p>`; }
  };
  $("vc-f").onsubmit = (ev) => { ev.preventDefault(); const q = $("vc-q").value; $("vc-q").value = ""; ask(q); };
  if (Rec) $("vc-mic").onclick = () => {
    window.speechSynthesis?.cancel();
    const rec = new Rec(); rec.lang = locale(); rec.interimResults = false; rec.maxAlternatives = 1;
    const b = $("vc-mic"); b.classList.add("listening");
    rec.onresult = (e) => ask(e.results?.[0]?.[0]?.transcript);
    rec.onerror = () => toast(t("Non ho capito: riprova."));
    rec.onend = () => b.classList.remove("listening");
    try { rec.start(); } catch (_) { b.classList.remove("listening"); }
  };
}
