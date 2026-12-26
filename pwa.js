"use strict";

const installButton = document.getElementById("installApp");
const installHelp = document.getElementById("installHelp");
let installPrompt = null;
const installed = () => window.matchMedia("(display-mode: standalone)").matches || !!navigator.standalone;
if (installed()) installButton.hidden = true;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
});
installButton.addEventListener("click", async () => {
  if (!installPrompt) {
    installHelp.showModal();
    return;
  }
  const prompt = installPrompt;
  installPrompt = null;
  try {
    await prompt.prompt();
    const result = await prompt.userChoice;
    if (result.outcome === "accepted") installButton.hidden = true;
  } catch (_) {
    installHelp.showModal();
  }
});
document.getElementById("closeInstall").addEventListener("click", () => installHelp.close());
document.getElementById("closeInstall2").addEventListener("click", () => installHelp.close());

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.warn("Modo offline indisponível:", error.message);
    });
  });
}
