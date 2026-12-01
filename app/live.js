// Punto 106 · Stampa in diretta "tipo Uber": percentuale, strato, ora di fine e foto della telecamera.
// I dati li manda il telefono del maker (stampante in rete di casa); qui si leggono e si aggiornano da soli.
import { sb, t, T, esc, fmtTime, fmtWhen, num, onLeave, dialog } from "./core.js";

const ACTIVE = ["preparing", "printing", "paused"];
const LABEL = {
  preparing: "Si prepara", printing: "In stampa", paused: "In pausa",
  finished: "Stampa finita", stopped: "Stampa interrotta", error: "Problema alla stampante",
};
const PILL = { preparing: "st-printing", printing: "st-printing", paused: "st-offered", finished: "st-ready", stopped: "st-cancelled", error: "st-cancelled" };
const STALE_MS = 10 * 60 * 1000;
const POLL_MS = 30 * 1000;

function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

/** "Finisce verso le 15:40" / "Finisce domani verso le 9:10" */
export function etaText(iso, now = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  if (sameDay(d, now)) return t("Finisce verso le {0}", fmtTime(iso));
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  if (sameDay(d, tomorrow)) return t("Finisce domani verso le {0}", fmtTime(iso));
  return t("Finisce il {0} verso le {1}", d.toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "short" }), fmtTime(iso));
}

export function liveHtml(l, now = Date.now()) {
  const active = ACTIVE.includes(l.phase);
  const pct = l.phase === "finished" ? 100 : l.progress != null ? Math.max(0, Math.min(100, +l.progress)) : null;
  const stale = active && l.updated_at && now - new Date(l.updated_at).getTime() > STALE_MS;
  const line = [pct != null ? `<strong>${esc(num(pct, 0))}%</strong>` : "", l.layer != null && l.total_layers ? T("strato {0} di {1}", l.layer, l.total_layers) : ""].filter(Boolean).join(" · ");
  let state = "";
  if (l.phase === "finished") state = T("Stampa finita alle {0}", fmtTime(l.updated_at));
  else if (l.phase === "stopped") state = T("La stampa è stata interrotta: il maker ti scriverà in chat.");
  else if (l.phase === "error") state = T("La stampante ha segnalato un problema: il maker è avvisato.");
  else if (l.phase === "paused") state = T("Il maker ha messo in pausa la stampa.");
  else if (l.ends_at && !stale) state = esc(etaText(l.ends_at));
  return `<div class="card live live-${esc(l.phase)}">
    <div class="row"><h3 class="grow">📡 ${T("Segui la stampa")}</h3><span class="pill ${PILL[l.phase] || ""}">${T(LABEL[l.phase] || "In stampa")}</span></div>
    ${pct != null || active ? `<div class="live-bar${pct == null ? " live-indet" : ""}" role="progressbar" aria-valuemin="0" aria-valuemax="100"${pct != null ? ` aria-valuenow="${Math.round(pct)}"` : ""}><span style="width:${pct != null ? pct : 30}%"></span></div>` : ""}
    ${line ? `<p class="live-line">${line}</p>` : ""}
    ${state ? `<p class="live-state">${state}</p>` : ""}
    ${l.photo_path ? `<button class="live-photo" type="button" aria-label="${T("Ingrandisci la foto")}"><img alt="${T("Foto della stampa")}" data-live="${esc(l.photo_path)}"></button>
      <p class="small muted">${T("Foto delle {0}", fmtTime(l.photo_at))}${l.printer_label ? ` · <span translate="no">${esc(l.printer_label)}</span>` : ""}</p>` : l.printer_label ? `<p class="small muted" translate="no">${esc(l.printer_label)}</p>` : ""}
    ${stale ? `<p class="small live-stale">${T("Il maker non è collegato da un po': gli aggiornamenti riprendono appena torna in rete.")}</p>`
      : active ? `<p class="small muted">${T("Aggiornata {0}", fmtWhen(l.updated_at))}</p>` : ""}
  </div>`;
}

/**
 * Riempie [box] con la stampa in diretta della richiesta e la tiene aggiornata finché la stampa è in corso.
 * Se non c'è (il maker non stampa dall'app) il riquadro resta vuoto.
 */
export async function liveCard(box, requestId, { waiting = false } = {}) {
  if (!box) return;
  let timer = null, photoKey = null, photoUrl = null, signedAt = 0, last = null;
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  onLeave(stop);
  async function load() {
    if (!box.isConnected) { stop(); return; }
    const { data: l, error } = await sb.from("print_live").select("*").eq("request_id", requestId).maybeSingle();
    if (error || !l) { if (!last) box.innerHTML = ""; return; }
    last = l;
    const key = l.photo_path ? l.photo_path + "|" + l.photo_at : null;
    if (key && (key !== photoKey || Date.now() - signedAt > 50 * 60 * 1000)) {
      try {
        const { data } = await sb.storage.from("request-files").createSignedUrl(l.photo_path, 3600);
        if (data?.signedUrl) { photoUrl = data.signedUrl; photoKey = key; signedAt = Date.now(); }
      } catch (_) { /* resta la foto di prima */ }
    }
    box.innerHTML = liveHtml(l);
    const img = box.querySelector("img[data-live]");
    if (img && photoUrl) img.src = photoUrl;
    const btn = box.querySelector(".live-photo");
    if (btn && photoUrl) btn.onclick = () => {
      const d = dialog(`<img src="${esc(photoUrl)}" alt="${T("Foto della stampa")}" style="width:100%;border-radius:12px">
        <p class="small muted">${T("Foto delle {0}", fmtTime(l.photo_at))}</p><div class="row end"><button class="btn ghost" data-close>${T("Chiudi")}</button></div>`, { wide: true });
      d.querySelector("[data-close]").onclick = () => d.close();
    };
    if (!ACTIVE.includes(l.phase)) stop();
    else if (!timer) timer = setInterval(() => { if (!document.hidden) load().catch(() => {}); }, POLL_MS);
  }
  await load().catch(() => {});
  // in corso, oppure il maker può avviarla da un momento all'altro: si aggiorna da sola
  if (!timer && !last && waiting) timer = setInterval(() => { if (!document.hidden) load().catch(() => {}); }, POLL_MS);
}
