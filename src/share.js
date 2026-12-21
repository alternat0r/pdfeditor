import { BlobReader, BlobWriter, ZipWriter } from "@zip.js/zip.js";
const $ = (id) => document.getElementById(id);

export function downloadFile(file) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function prepare(pages, name, format, password, exportPdf) {
  const pdf = new Blob([await exportPdf(pages)], { type: "application/pdf" });
  const base =
    name.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") +
    "-edited";
  if (format === "pdf")
    return new File([pdf], base + ".pdf", { type: pdf.type });
  const encrypted = format === "protected";
  if (encrypted && !password) throw Error("Missing password");
  const writer = new ZipWriter(new BlobWriter("application/zip"), {
    useWebWorkers: false,
  });
  // ZIP headers expose entry names, even with AES. Avoid including the original file name.
  await writer.add(
    encrypted ? "document.pdf" : base + ".pdf",
    new BlobReader(pdf),
    encrypted ? { password, encryptionStrength: 3, zipCrypto: false } : {},
  );
  return new File(
    [await writer.close()],
    encrypted ? "protected-document.zip" : base + ".zip",
    { type: "application/zip" },
  );
}
export function setupShare(snapshot, exportPdf) {
  const dialog = $("shareDialog"),
    form = $("shareForm"),
    format = $("shareFormat"),
    password = $("zipPassword"),
    confirm = $("zipConfirm"),
    status = $("shareStatus"),
    send = $("sendFile"),
    download = $("shareDownload"),
    prepareButton = $("prepareShare");
  let current,
    file,
    version = 0;
  function reset() {
    version++;
    file = null;
    password.value = confirm.value = "";
    status.textContent = "";
    send.hidden = download.hidden = true;
    format.disabled = false;
    prepareButton.hidden = prepareButton.disabled = false;
    $("zipFields").hidden = format.value !== "protected";
  }
  $("share").onclick = () => {
    current = snapshot();
    if (!current.pages.length) return;
    format.value = "pdf";
    reset();
    $("shareName").textContent =
      current.name + (current.tab.protect ? " · PDF password required" : "");
    dialog.showModal();
  };
  $("closeShare").onclick = () => dialog.close();
  dialog.onclose = () => {
    reset();
    current = null;
    $("shareName").textContent = "";
  };
  format.onchange = reset;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (prepareButton.disabled || file) return;
    const protectedZip = format.value === "protected";
    if (protectedZip && password.value.trim().length < 12) {
      status.textContent = "Use a password with at least 12 characters.";
      password.focus();
      return;
    }
    if (protectedZip && password.value !== confirm.value) {
      status.textContent = "The passwords do not match.";
      confirm.focus();
      return;
    }
    const run = ++version;
    status.textContent = "Preparing the edited document…";
    format.disabled = prepareButton.disabled = true;
    const pending = prepare(
      current.pages,
      current.name,
      format.value,
      protectedZip ? password.value : undefined,
      (
        (tab) => (pages) =>
          exportPdf(pages, tab)
      )(current.tab),
    );
    password.value = confirm.value = "";
    $("zipFields").hidden = true;
    try {
      const result = await pending;
      if (run !== version || !dialog.open) return;
      file = result;
      prepareButton.hidden = true;
      download.hidden = false;
      format.disabled = false;
      const supported =
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] });
      send.hidden = !supported;
      status.textContent =
        file.name +
        " is ready. " +
        (supported
          ? "Choose Share to pick an app."
          : "Direct sharing is not available for this file. Download it and attach it in your preferred app.");
    } catch {
      if (run === version) {
        reset();
        status.textContent = "Could not prepare the file. Nothing was shared.";
      }
    }
  };
  // Keep navigator.share on its own click: encryption may outlast the browser activation window.
  send.onclick = async () => {
    if (!file) return;
    const run = version;
    send.disabled = true;
    try {
      await navigator.share({ files: [file] });
      if (run === version) dialog.close();
    } catch (error) {
      if (run === version)
        status.textContent =
          error.name === "AbortError"
            ? "Sharing canceled."
            : "This app cannot share the file. Download it instead.";
    } finally {
      send.disabled = false;
    }
  };
  download.onclick = () => {
    if (file) downloadFile(file);
  };
}
