import { createElement, Copy, Mail, MessageCircle, Send, Check } from "lucide";
const $ = (id) => document.getElementById(id);
const LINK = "https://alternat0r.github.io/pdfeditor/",
  TEXT =
    "pdfeditor: a free PDF editor that works offline and keeps your files on your device.";

// The "Share pdfeditor" button on the start page. Phones open their own share
// sheet. Elsewhere a small dialog offers the link to copy or send.
export function setupShareApp() {
  const dialog = $("shareAppDialog"),
    field = $("shareAppLink"),
    copyButton = $("copyAppLink");
  field.value = LINK;
  const encoded = encodeURIComponent(LINK),
    message = encodeURIComponent(`${TEXT} ${LINK}`);
  for (const [id, icon, href] of [
    [
      "shareAppEmail",
      Mail,
      `mailto:?subject=${encodeURIComponent("pdfeditor")}&body=${message}`,
    ],
    ["shareAppWhatsApp", MessageCircle, `https://wa.me/?text=${message}`],
    [
      "shareAppTelegram",
      Send,
      `https://t.me/share/url?url=${encoded}&text=${encodeURIComponent(TEXT)}`,
    ],
  ]) {
    const a = $(id);
    a.href = href;
    a.prepend(createElement(icon, { "aria-hidden": "true" }));
  }
  copyButton.prepend(createElement(Copy, { "aria-hidden": "true" }));
  $("closeShareApp").prepend(createElement(Check, { "aria-hidden": "true" }));
  let timer;
  async function copy() {
    let done = false;
    try {
      await navigator.clipboard.writeText(LINK);
      done = true;
    } catch {
      field.select();
      done = document.execCommand?.("copy") ?? false;
    }
    clearTimeout(timer);
    copyButton.lastChild.textContent = done ? "Copied" : "Press Ctrl+C";
    timer = setTimeout(
      () => (copyButton.lastChild.textContent = "Copy link"),
      2500,
    );
  }
  copyButton.onclick = copy;
  field.onfocus = () => field.select();
  $("closeShareApp").onclick = () => dialog.close();
  $("shareApp").onclick = async () => {
    if (navigator.share && matchMedia("(pointer: coarse)").matches)
      try {
        return await navigator.share({
          title: "pdfeditor",
          text: TEXT,
          url: LINK,
        });
      } catch (error) {
        if (error.name === "AbortError") return; // They closed the sheet.
      }
    copyButton.lastChild.textContent = "Copy link";
    dialog.showModal();
  };
}
