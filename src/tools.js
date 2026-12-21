import { convert } from "./convert.js";
import { downloadFile } from "./share.js";
import { passwordProtector } from "./protected-pdf.js";
const $ = (id) => document.getElementById(id);

export function setupTools({ current, exportPdf, loadView, protect }) {
  let working = false;
  for (const button of document.querySelectorAll("[data-convert]"))
    button.onclick = async () => {
      if (working) return;
      working = true;
      const tab = current(),
        say = (text) => {
          if (tab === current()) $("msg").textContent = text;
        };
      try {
        say("Converting…");
        // Convert what is on screen, including edits. The copy used here is
        // never encrypted, so it can be read again.
        const bytes = await exportPdf(tab.list, { ...tab, protect: null }),
          view = await loadView(bytes);
        const file = await convert(
          view,
          button.dataset.convert,
          tab.name,
          (n) => say(`Converting page ${n} of ${view.numPages}…`),
        );
        downloadFile(file);
        say(`${file.name} downloaded.`);
        await view.loadingTask.destroy();
      } catch (error) {
        console.error(error);
        say(
          error.message.startsWith("No text")
            ? error.message
            : "Could not convert this PDF.",
        );
      } finally {
        working = false;
      }
    };

  const dialog = $("protectDialog"),
    password = $("newPassword"),
    confirmation = $("confirmPassword"),
    status = $("protectError");
  let tab;
  $("protect").onclick = () => {
    tab = current();
    status.textContent = "";
    $("removePassword").hidden = !tab.protect;
    dialog.showModal();
    password.focus();
  };
  $("cancelProtect").onclick = () => dialog.close();
  dialog.onclose = () => {
    password.value = confirmation.value = "";
  };
  $("removePassword").onclick = () => {
    protect(tab, null);
    dialog.close();
  };
  $("protectForm").onsubmit = async (e) => {
    e.preventDefault();
    const value = password.value;
    // PDF passwords are limited to 127 bytes.
    const problem =
      value.length < 6
        ? "Use at least 6 characters."
        : new TextEncoder().encode(value).length > 127
          ? "This password is too long."
          : value !== confirmation.value
            ? "The passwords do not match."
            : "";
    status.textContent = problem;
    if (problem) return;
    try {
      protect(tab, await passwordProtector(value));
      dialog.close();
    } catch (error) {
      console.error(error);
      status.textContent = "Could not set the password.";
    }
  };
}
