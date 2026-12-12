// PrintPrompt web: avvio senza script in linea (serve alla Content Security Policy).
try { if (localStorage.getItem("pp_big_text") === "1") document.documentElement.classList.add("big-text"); } catch (e) { /* niente */ }
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});
window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); window.ppInstall = e; });
document.addEventListener("click", function (e) {
  var el = e.target.closest && e.target.closest("[data-skip],[data-reload],[data-close-dialog]");
  if (!el) return;
  if (el.hasAttribute("data-skip")) { e.preventDefault(); var m = document.getElementById("view"); m.tabIndex = -1; m.focus(); }
  else if (el.hasAttribute("data-reload")) location.reload();
  else { var d = el.closest(".dialog"); if (d) d.remove(); }
});
