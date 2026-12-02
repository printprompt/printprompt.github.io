// Idee 121+: pezzi di interfaccia condivisi (confronto offerte, ecc.).
import { sb, t, T, esc, num, km, fmtDay, fmtWhen, rpc, dialog, toast, errText, parseDecimal, notify } from "./core.js";

/** 3 · Confronto delle offerte affiancate, con i "migliori" per prezzo, tempi, distanza e voto. */
export function offerCompare(offers) {
  if (!offers || offers.length < 2) return "";
  const min = (f) => Math.min(...offers.map(f).filter((x) => x != null && !Number.isNaN(x)));
  const max = (f) => Math.max(...offers.map(f).filter((x) => x != null && !Number.isNaN(x)));
  const day = (o) => new Date(o.ready_date).getTime();
  const best = { price: min((o) => +o.price), day: min(day), km: min((o) => o.distance_km), rate: max((o) => (o.rating_count ? +o.rating_avg : null)) };
  const mark = (on, label) => (on ? ` <span class="cmp-best" title="${esc(label)}">${esc(label)}</span>` : "");
  const rows = [...offers].sort((a, b) => a.price - b.price).map((o) => `<tr>
    <th scope="row" translate="no">${esc(o.maker_name)}</th>
    <td>${num(+o.price)} €${mark(+o.price === best.price, "🏆 " + t("prezzo"))}</td>
    <td>${esc(fmtDay(o.ready_date))}${mark(day(o) === best.day, "⚡ " + t("prima"))}</td>
    <td>${o.distance_km != null ? esc(km(o.distance_km)) + mark(o.distance_km === best.km, "📍 " + t("vicino")) : "–"}</td>
    <td>${o.rating_count ? `★ ${num(+o.rating_avg, 1)} <span class="muted">(${o.rating_count})</span>${mark(+o.rating_avg === best.rate, "⭐ " + t("voto"))}` : T("Nuovo")}</td></tr>`).join("");
  return `<div class="cmp-wrap"><table class="cmp-table"><caption>${T("Confronto delle offerte")}</caption>
    <thead><tr><th scope="col">${T("Maker")}</th><th scope="col">${T("Prezzo")}</th><th scope="col">${T("Pronta")}</th><th scope="col">${T("Distanza")}</th><th scope="col">${T("Voto")}</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

// ---------------------------------------------------------------------------
// 28 · Controllo qualità con foto del calibro
// ---------------------------------------------------------------------------

/** Sotto quanto la differenza è "giusta" (mm). */
export const QC_TOL = 0.3;

export function qcRows(measures) {
  return (measures || []).map((x) => {
    const diff = x.e != null ? +x.m - +x.e : null;
    const ok = diff == null || Math.abs(diff) <= QC_TOL;
    return `<tr><th scope="row">${esc(x.l || t("Misura"))}</th><td>${x.e != null ? num(+x.e, 2) + " mm" : "–"}</td><td>${num(+x.m, 2)} mm</td>
      <td>${diff == null ? "" : ok ? `<span class="qc-ok">✓ ${T("ok")}</span>` : `<span class="qc-off">⚠️ ${(diff > 0 ? "+" : "") + num(diff, 2)} mm</span>`}</td></tr>`;
  }).join("");
}

async function uploadPhoto(me, file) {
  let body = file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (bmp) {
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    body = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
  }
  const path = `${me}/chat/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from("request-files").upload(path, body, { contentType: "image/jpeg" });
  if (error) throw error;
  return path;
}

/** Riquadro del controllo qualità nella richiesta. [opts]: { id, me, maker, status, reload } */
export async function qcCard(box, opts) {
  if (!box) return;
  const { id, me, maker, status, reload } = opts;
  const { data: qc } = await sb.from("request_qc").select("*").eq("request_id", id).maybeSingle();
  const canEdit = maker && ["printing", "ready"].includes(status);
  if (!qc && !canEdit) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="card qc"><h3>📏 ${T("Controllo qualità")}</h3>
    ${qc ? `${qc.photo_path ? `<img class="qc-photo" alt="${T("Foto del pezzo con le misure")}">` : ""}
      ${qc.measures?.length ? `<table class="cmp-table"><thead><tr><th scope="col">${T("Misura")}</th><th scope="col">${T("Attesa")}</th><th scope="col">${T("Misurata")}</th><th scope="col"></th></tr></thead><tbody>${qcRows(qc.measures)}</tbody></table>
        <p class="small muted">${T("Differenze fino a {0} mm sono normali nella stampa 3D.", num(QC_TOL, 1))}</p>` : ""}
      ${qc.note ? `<p translate="no">“${esc(qc.note)}”</p>` : ""}<p class="small muted">${T("Controllato {0}", fmtWhen(qc.created_at))}</p>`
      : `<p class="small muted">${T("Prima della consegna misura il pezzo con il calibro e manda una foto: il cliente vede che è giusto.")}</p>`}
    ${canEdit ? `<button class="btn ${qc ? "ghost " : ""}small" id="qc-do">${qc ? T("Aggiorna il controllo") : T("Fai il controllo qualità")}</button>` : ""}</div>`;
  if (qc?.photo_path) {
    sb.storage.from("request-files").createSignedUrl(qc.photo_path, 3600).then(({ data }) => {
      const img = box.querySelector(".qc-photo"); if (img && data?.signedUrl) img.src = data.signedUrl;
    }).catch(() => {});
  }
  const btn = box.querySelector("#qc-do");
  if (!btn) return;
  btn.onclick = () => {
    const rows = [...(qc?.measures || []), {}, {}, {}].slice(0, 3);
    const d = dialog(`<h2>📏 ${T("Controllo qualità")}</h2>
      <p class="small">${T("Fotografa il pezzo con il calibro sulla misura più importante e scrivi le misure: quelle del disegno e quelle che leggi.")}</p>
      <label for="qc-f">${T("Foto con il calibro")}</label><input type="file" id="qc-f" accept="image/*" capture="environment">
      ${rows.map((r, i) => `<div class="row qc-row"><input id="qc-l${i}" placeholder="${T("Misura (es. Lunghezza)")}" maxlength="40" value="${esc(r.l || "")}">
        <input id="qc-e${i}" inputmode="decimal" placeholder="${T("Attesa mm")}" value="${r.e != null ? esc(num(+r.e, 2)) : ""}">
        <input id="qc-m${i}" inputmode="decimal" placeholder="${T("Misurata mm")}" value="${r.m != null ? esc(num(+r.m, 2)) : ""}"></div>`).join("")}
      <label for="qc-n">${T("Nota per il cliente (facoltativa)")}</label><textarea id="qc-n" maxlength="300" rows="2">${esc(qc?.note || "")}</textarea>
      <p class="bad small" id="qc-err" hidden></p>
      <div class="row end"><button class="btn ghost" data-close>${T("Annulla")}</button><button class="btn" id="qc-send">${T("Invia al cliente")}</button></div>`);
    d.querySelector("[data-close]").onclick = () => d.close();
    d.querySelector("#qc-send").onclick = async (e) => {
      const b = e.currentTarget, err = d.querySelector("#qc-err");
      const measures = [];
      for (let i = 0; i < 3; i++) {
        const m = parseDecimal(d.querySelector("#qc-m" + i).value), ex = d.querySelector("#qc-e" + i).value.trim();
        if (!d.querySelector("#qc-m" + i).value.trim()) continue;
        if (!(m > 0)) { err.hidden = false; err.textContent = t("Scrivi le misure in millimetri, es. 52,1."); return; }
        measures.push({ l: d.querySelector("#qc-l" + i).value.trim(), e: ex ? parseDecimal(ex) : null, m });
      }
      const file = d.querySelector("#qc-f").files[0];
      if (!file && !measures.length) { err.hidden = false; err.textContent = t("Aggiungi la foto o almeno una misura."); return; }
      b.disabled = true; b.textContent = t("Invio…");
      try {
        const path = file ? await uploadPhoto(me, file) : null;
        await rpc("request_qc_save", { p_id: id, p_photo: path, p_measures: measures, p_note: d.querySelector("#qc-n").value.trim() });
        notify(id); d.close(); toast(t("Controllo qualità inviato al cliente")); reload?.();
      } catch (ex) { err.hidden = false; err.textContent = errText(ex); b.disabled = false; b.textContent = t("Invia al cliente"); }
    };
  };
}

// ---------------------------------------------------------------------------
// 52 · Richieste riservate con accordo di riservatezza (come RiservateUi.kt)
// ---------------------------------------------------------------------------
export const NDA_VERSION = "v1";
export const ndaPoints = () => [t("Uso il file solo per stampare questa richiesta."), t("Non lo condivido, non lo pubblico e lo cancello dopo la consegna."),
  t("Non pubblico foto del pezzo senza il permesso del cliente."), t("Chi lavora con me rispetta le stesse regole.")];

/** Riquadro nella richiesta. [opts]: { id, customer, reload } */
export async function ndaCard(box, { id, customer, reload }) {
  if (!box) return;
  let s = null;
  try { s = await rpc("request_nda_status", { p_id: id }); } catch (_) {}
  if (!s?.confidential) { box.innerHTML = ""; return; }
  const ok = !!s.accepted_at;
  box.innerHTML = `<div class="card nda${!ok && !customer ? " nda-open" : ""}"><h3>🔒 ${T("Richiesta riservata")}</h3>
    ${ok ? `<p>✓ ${T("Il maker ha accettato l'accordo di riservatezza {0}.", fmtWhen(s.accepted_at))}</p>`
      : customer ? `<p>${T("Il maker vede misure e materiale, ma apre il file solo dopo aver accettato l'accordo.")}</p>`
      : `<p>${T("Il cliente chiede riservatezza. Per aprire il file accetta questo accordo:")}</p><ol>${ndaPoints().map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
        <label class="check"><input type="checkbox" id="nda-ok"> <span>${T("Ho letto e accetto l'accordo di riservatezza")}</span></label>
        <button class="btn" id="nda-go" disabled>${T("Accetto")}</button>`}</div>`;
  const cb = box.querySelector("#nda-ok"), go = box.querySelector("#nda-go");
  if (!cb) return;
  cb.onchange = () => (go.disabled = !cb.checked);
  go.onclick = async () => {
    go.disabled = true;
    try { await rpc("request_nda_accept", { p_id: id, p_version: NDA_VERSION }); notify(id); toast(t("Accordo accettato: ora puoi aprire il file")); reload?.(); }
    catch (e) { toast(errText(e)); go.disabled = false; }
  };
}

// ---------------------------------------------------------------------------
// 22 · Timelapse della stampa (come TimelapseUi.kt dell'app)
// ---------------------------------------------------------------------------
const sampleFrames = (all, max = 60) => (all.length <= max ? all : Array.from({ length: max }, (_, i) => all[Math.floor((i * (all.length - 1)) / (max - 1))]));
export async function timelapseCard(box, id) {
  if (!box) return;
  let frames = [];
  try { frames = (await rpc("timelapse_frames", { p_id: id })) || []; } catch (_) {}
  if (frames.length < 3) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="card"><h3>🎞 ${T("Timelapse della stampa")}</h3><p class="small">${T("{0} fotogrammi dalla telecamera del maker: rivedi tutta la stampa in pochi secondi.", frames.length)}</p>
    <button class="btn" id="tl-go">▶ ${T("Guarda il timelapse")}</button><div id="tl-view" hidden><img id="tl-img" class="tl-img" alt="">
    <input type="range" id="tl-pos" min="0" value="0" style="width:100%"><button class="btn ghost small" id="tl-play">⏸ ${T("Pausa")}</button></div></div>`;
  box.querySelector("#tl-go").onclick = async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    const pick = sampleFrames(frames), urls = [];
    for (let i = 0; i < pick.length; i++) {
      b.textContent = t("Carico {0} di {1}…", i + 1, pick.length);
      try { const { data } = await sb.storage.from("request-files").createSignedUrl(pick[i].path, 3600); if (data?.signedUrl) urls.push(data.signedUrl); } catch (_) {}
    }
    if (!urls.length) { b.disabled = false; b.textContent = "▶ " + t("Guarda il timelapse"); return toast(t("Foto non disponibile")); }
    await Promise.all(urls.map((u) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = u; })));
    b.hidden = true;
    const view = box.querySelector("#tl-view"), img = box.querySelector("#tl-img"), range = box.querySelector("#tl-pos"), play = box.querySelector("#tl-play");
    view.hidden = false; range.max = String(urls.length - 1);
    let pos = 0, on = true;
    const show = () => { img.src = urls[pos]; range.value = String(pos); };
    show();
    const timer = setInterval(() => { if (!on || !document.body.contains(box)) { if (!document.body.contains(box)) clearInterval(timer); return; } pos = (pos + 1) % urls.length; show(); }, 160);
    range.oninput = () => { on = false; play.textContent = "▶ " + t("Riproduci"); pos = +range.value; show(); };
    play.onclick = () => { on = !on; play.textContent = on ? "⏸ " + t("Pausa") : "▶ " + t("Riproduci"); };
  };
}
