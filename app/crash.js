// PrintPrompt web — 118 · Errori del sito nel registro "Crash" dell'Admin (come CrashReporter nell'app).
// Si registrano solo gli errori dei nostri file (non estensioni del browser, non la rete che cade),
// al massimo 5 per pagina e uno per tipo; il database ne tiene al massimo 30 al giorno per persona.
import { sb, state } from "./core.js";

const seen = new Set();
let sent = 0;
const NOISE = /Failed to fetch|NetworkError|Load failed|AbortError|ResizeObserver loop|The operation was aborted|^PP: /i;

function browser() {
  const ua = navigator.userAgent;
  const m = ua.match(/(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/);
  const name = !m ? "Browser" : m[1] === "Edg" ? "Edge" : m[1] === "OPR" ? "Opera" : m[1] === "Version" ? "Safari" : m[1];
  return `${name} ${m ? m[2] : ""}`.trim();
}
function report(err) {
  if (!err || !state.session || sent >= 5) return;
  const name = String(err.name || "Error").slice(0, 200), message = String(err.message || err).slice(0, 1000);
  const stack = String(err.stack || "");
  if (NOISE.test(message) || !stack.includes(location.origin)) return;   // solo i nostri file
  const frame = stack.split("\n").find((l) => l.includes(location.origin)) || "";
  const where = frame.replace(/^\s*at\s+/, "").replace(location.origin, "").replace(/\?[^:)]*/, "").replace(/:\d+\)?$/, "").replace(/^.*\(/, "").trim();
  const signature = `${name}: ${where || message.slice(0, 80)}`.slice(0, 300);
  if (seen.has(signature)) return;
  seen.add(signature); sent++;
  const mobile = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
  sb.from("crash_reports").insert({
    happened_at: new Date().toISOString(), app_version: "web", android_version: browser().slice(0, 40),
    device: `${mobile ? "Telefono" : "Computer"} · ${navigator.platform || ""}`.slice(0, 80), thread: "web",
    exception: name, message, signature, stacktrace: `${location.hash}\n${stack}`.slice(0, 20000),
  }).then(() => {}, () => {});
}
export function initCrashReports() {
  window.addEventListener("error", (e) => report(e.error || { name: "Error", message: e.message, stack: `${e.message}\n    at ${e.filename}:${e.lineno}:${e.colno}` }));
  window.addEventListener("unhandledrejection", (e) => report(e.reason));
}
