/**
 * Sicurezza (idea 49): prima di mandare una richiesta, l'AI guarda il modello 3D da 4 lati
 * e controlla che non sia un'arma o una parte di arma. Se l'AI non risponde, la richiesta parte
 * lo stesso (il controllo non deve bloccare chi lavora normalmente); l'admin vede i casi dubbi.
 */
import { analyze } from "./stl.js";
import { aiAssist } from "./ai.js";
import { t, lang } from "./i18n.js";

/** Disegna il modello da 4 angoli in un'unica immagine JPEG (base64, senza prefisso). */
export function renderViews(pos, size = 768) {
  const n = pos.length / 9;
  if (!n) return "";
  const step = Math.max(1, Math.ceil(n / 20000));
  const a = analyze(pos), cx = (a.min[0] + a.max[0]) / 2, cy = (a.min[1] + a.max[1]) / 2, cz = (a.min[2] + a.max[2]) / 2;
  const r = Math.max(a.x, a.y, a.z) / 2 || 1;
  const tris = [];
  for (let i = 0; i < n; i += step) {
    const p = i * 9, v = [];
    for (let k = 0; k < 9; k += 3) v.push([(pos[p + k] - cx) / r, (pos[p + k + 1] - cy) / r, (pos[p + k + 2] - cz) / r]);
    tris.push(v);
  }
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
  const half = size / 2;
  const views = [[-0.6, 0.5], [0.9, 0.3], [2.4, 0.5], [0, 1.45]];   // tre di lato e uno dall'alto
  views.forEach(([rotY, rotX], vi) => {
    const ox = (vi % 2) * half, oy = Math.floor(vi / 2) * half, s = half * 0.42;
    const cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(rotX), sX = Math.sin(rotX);
    const proj = (p) => { const x1 = p[0] * cY - p[1] * sY, y1 = p[0] * sY + p[1] * cY, z1 = p[2]; return [x1, y1 * cX - z1 * sX, y1 * sX + z1 * cX]; };
    const faces = [];
    for (const tr of tris) {
      const A = proj(tr[0]), B = proj(tr[1]), C = proj(tr[2]);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      faces.push([A, B, C, (A[1] + B[1] + C[1]) / 3, Math.max(0.15, Math.abs((nx * 0.3 - ny * 0.8 + nz * 0.5) / l))]);
    }
    faces.sort((p, q) => q[3] - p[3]);
    for (const [A, B, C, , l] of faces) {
      const g = Math.round(40 + l * 170);
      ctx.fillStyle = `rgb(${g},${g},${Math.min(255, g + 10)})`;
      ctx.beginPath();
      ctx.moveTo(ox + half / 2 + A[0] * s, oy + half / 2 - A[2] * s);
      ctx.lineTo(ox + half / 2 + B[0] * s, oy + half / 2 - B[2] * s);
      ctx.lineTo(ox + half / 2 + C[0] * s, oy + half / 2 - C[2] * s);
      ctx.closePath();
      ctx.fill();
    }
  });
  return c.toDataURL("image/jpeg", 0.8).split(",")[1] || "";
}

/**
 * Controlla il modello scelto (una volta sola per file). Lancia un errore "PP:" se è un'arma;
 * altrimenti torna senza fare nulla, anche se l'AI non risponde.
 */
export async function weaponGate(stl) {
  if (!stl?.pos?.length) return;
  if (!stl._wcheck) {
    try {
      const img = renderViews(stl.pos);
      stl._wcheck = img ? await aiAssist("stl_check", { image_b64: img, file_name: String(stl.name || "").slice(0, 120), language: lang }) : { verdict: "ok" };
    } catch (e) {
      const msg = String(e?.message || "");
      // il server ha già bloccato l'utente per 24 ore dopo un file vietato
      if (msg.includes("arma")) throw e;
      return;   // AI non disponibile: si va avanti
    }
  }
  if (stl._wcheck?.verdict === "weapon") {
    throw new Error("PP: " + t("Questo modello sembra un'arma o una parte di arma ({0}). Su PrintPrompt non si possono stampare armi: la richiesta non è stata mandata. Se è un errore, scrivi all'assistenza.", stl._wcheck.what || "?"));
  }
}
