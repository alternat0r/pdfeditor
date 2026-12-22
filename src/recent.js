import { createElement, FileText, X, LockKeyhole } from "lucide";
const $ = (id) => document.getElementById(id);
const MAX_RECENT = 20;
export function setupRecent(open) {
  const list = $("historyList"),
    toggle = $("remember"),
    clear = $("clearRecent"),
    info = $("historyInfo");
  document
    .querySelector("label[for=remember]")
    .prepend(createElement(LockKeyhole));
  let files = [],
    db;
  function render() {
    list.replaceChildren();
    clear.hidden = !files.length;
    if (!files.length) list.textContent = "No recent documents.";
    for (const file of files) {
      const row = document.createElement("div"),
        button = document.createElement("button"),
        label = document.createElement("span"),
        size = document.createElement("small"),
        remove = document.createElement("button");
      row.className = "fileEntry";
      button.className = "reopen";
      label.textContent = file.name;
      size.textContent =
        file.size >= 1048576
          ? (file.size / 1048576).toFixed(1) + " MB"
          : Math.ceil(file.size / 1024) + " KB";
      button.append(createElement(FileText), label, size);
      button.onclick = () => open([file]);
      remove.setAttribute(
        "aria-label",
        "Remove " + file.name + " from recent files",
      );
      remove.append(createElement(X));
      remove.onclick = () => {
        files = files.filter((f) => f !== file);
        save();
      };
      row.append(button, remove);
      list.append(row);
    }
  }
  function unavailable() {
    info.textContent =
      "Could not update browser storage. Check your storage settings.";
    toggle.disabled = true;
    render();
  }
  let queue = Promise.resolve();
  function save(clearStorage = false) {
    render();
    if (!db || (!toggle.checked && !clearStorage)) return;
    const snapshot = toggle.checked ? files.slice() : null;
    const write = () =>
      new Promise((resolve, reject) => {
        try {
          const tx = db.transaction("recent", "readwrite");
          tx.onabort = reject;
          tx.oncomplete = resolve;
          const store = tx.objectStore("recent");
          if (snapshot) store.put(snapshot, "files");
          else store.clear();
        } catch (error) {
          reject(error);
        }
      });
    // Start the transaction synchronously so it survives an immediate reload.
    queue = write().catch(unavailable);
    info.dataset.saving = "true";
    const pending = queue;
    pending.then(() => {
      if (pending === queue) delete info.dataset.saving;
    });
    info.textContent = toggle.checked
      ? "Up to 20 original PDFs are stored in this browser profile. Turn off to clear saved copies."
      : "Off. Recent files are kept only until you close or refresh this tab.";
  }
  toggle.onchange = () => {
    if (!toggle.checked) files = [];
    save(true);
  };
  clear.onclick = () => {
    files = [];
    save();
  };
  render();
  try {
    const req = indexedDB.open("pdfeditor-recent", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("recent");
    req.onerror = unavailable;
    req.onsuccess = () => {
      db = req.result;
      const read = db.transaction("recent").objectStore("recent").get("files");
      read.onerror = unavailable;
      read.onsuccess = () => {
        toggle.disabled = false;
        if (read.result) {
          toggle.checked = true;
          files = [...files, ...read.result].slice(0, MAX_RECENT);
          info.textContent =
            "Up to 20 original PDFs are stored in this browser profile. Turn off to clear saved copies.";
        }
        render();
      };
    };
  } catch {
    unavailable();
  }
  const remember = (opened) => {
    for (const file of opened)
      files = [
        file,
        ...files.filter(
          (f) =>
            f.name !== file.name ||
            f.size !== file.size ||
            f.lastModified !== file.lastModified,
        ),
      ].slice(0, MAX_RECENT);
    save();
  };
  // For backup and restore.
  remember.files = () => files.slice();
  remember.keeping = () => toggle.checked;
  remember.keep = () => {
    if (toggle.disabled || toggle.checked) return;
    toggle.checked = true;
    toggle.onchange();
  };
  return remember;
}
