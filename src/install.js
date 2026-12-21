const $ = (id) => document.getElementById(id);
const installed = matchMedia("(display-mode: standalone)");
const ios =
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent);
const windows = !ios && !android && /Windows/i.test(navigator.userAgent);
const dialog = $("installDialog");
let promptEvent;
function update() {
  $("install").hidden =
    location.protocol === "file:" ||
    installed.matches ||
    navigator.standalone === true;
  $("desktopShortcut").hidden = ios || android;
  $("installApp").hidden = !promptEvent;
  $("installHelp").textContent = ios
    ? "In Safari, tap Share, choose Add to Home Screen, then tap Add."
    : android
      ? "In Chrome, open the ⋮ menu and choose Add to Home screen or Install app."
      : windows
        ? "In Chrome or Edge, choose Install app when available. You can also use the install icon in the address bar."
        : "Look for Install in your browser menu. In Safari on Mac, choose File → Add to Dock.";
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  promptEvent = e;
  update();
});
window.addEventListener("appinstalled", () => {
  promptEvent = null;
  $("install").hidden = true;
  dialog.close();
});
installed.addEventListener("change", update);
update();
$("install").onclick = () => dialog.showModal();
$("closeInstall").onclick = () => dialog.close();
$("installApp").onclick = async () => {
  const event = promptEvent;
  if (!event) return;
  promptEvent = null;
  $("installApp").hidden = true;
  try {
    await event.prompt();
    if ((await event.userChoice).outcome === "accepted") dialog.close();
  } catch {
    update();
  }
};
$("shortcut").onclick = (e) => e.preventDefault();
