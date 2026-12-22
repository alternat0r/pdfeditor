import {
  BlobReader,
  BlobWriter,
  TextReader,
  TextWriter,
  ZipReader,
  ZipWriter,
} from "@zip.js/zip.js";
import { downloadFile } from "./share.js";
import { savedAssets, addSavedAsset } from "./library.js";
const $ = (id) => document.getElementById(id);
const KEY = "pdfeditor.backup",
  THEME = "pdfeditor.theme",
  TELEGRAM_LIMIT = 45 * 1024 * 1024; // Bot uploads stop at 50 MB. Stay under.
const defaults = {
  auto: false,
  every: 60,
  settings: true,
  assets: true,
  recent: true,
  local: true,
  telegram: false,
  keep: 10,
  token: "",
  chat: "",
  password: "",
  last: {},
};
const NAME = /^pdfeditor-backup-(\d{4}-\d\d-\d\d-\d{4})(-part\d+)?\.zip$/;

function load() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...defaults };
  }
}
function folderDb(action, write = false) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("pdfeditor-backup", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("handles");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("handles", write ? "readwrite" : "readonly"),
        result = action(tx.objectStore("handles"));
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}
const stamp = (date = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`;
};
const readTheme = () => {
  try {
    return localStorage.getItem(THEME);
  } catch {
    return null;
  }
};

// What goes into a backup, read from where the app keeps it.
async function collect(config, recent) {
  const data = { settings: null, assets: [], files: [] };
  if (config.settings)
    data.settings = { theme: readTheme(), keepRecent: recent.keeping() };
  if (config.assets)
    try {
      data.assets = (await savedAssets()).map(({ blob, kind }) => ({
        blob,
        kind,
      }));
    } catch {}
  if (config.recent) data.files = recent.files();
  return data;
}
// Backups only run when something changed since the last good one.
function fingerprint(data) {
  return JSON.stringify([
    data.settings,
    data.assets.map((a) => [a.kind, a.blob.size]),
    data.files.map((f) => [f.name, f.size, f.lastModified]),
  ]);
}
// One ZIP, or several when a size limit applies. Entry names are numbered, and
// the real names live in manifest.json, so a password hides them as well.
async function archives(data, password, limit = Infinity) {
  const items = [
    ...data.assets.map((a) => ({ type: "asset", kind: a.kind, blob: a.blob })),
    ...data.files.map((f) => ({ type: "pdf", name: f.name, blob: f })),
  ];
  const parts = [[]],
    skipped = [];
  let size = 0;
  for (const item of items) {
    if (item.blob.size > limit) {
      skipped.push(item.name || item.kind);
      continue;
    }
    if (size + item.blob.size > limit && parts.at(-1).length) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1).push(item);
    size += item.blob.size;
  }
  const when = new Date(),
    options = password
      ? { password, encryptionStrength: 3, zipCrypto: false }
      : {},
    files = [];
  for (const [i, part] of parts.entries()) {
    const writer = new ZipWriter(new BlobWriter("application/zip"), {
        useWebWorkers: false,
      }),
      manifest = {
        app: "pdfeditor",
        created: when.toISOString(),
        part: i + 1,
        parts: parts.length,
        assets: [],
        recent: [],
      };
    const counts = { pdf: 0, asset: 0 };
    for (const item of part) {
      const number = String(++counts[item.type]).padStart(3, "0");
      if (item.type === "pdf") {
        const path = `recent/${number}.pdf`;
        manifest.recent.push({
          path,
          name: item.name,
          lastModified: item.blob.lastModified,
        });
        await writer.add(path, new BlobReader(item.blob), options);
      } else {
        const path = `assets/${number}.png`;
        manifest.assets.push({ path, kind: item.kind });
        await writer.add(path, new BlobReader(item.blob), options);
      }
    }
    if (i === 0 && data.settings)
      await writer.add(
        "settings.json",
        new TextReader(JSON.stringify(data.settings)),
        options,
      );
    await writer.add(
      "manifest.json",
      new TextReader(JSON.stringify(manifest)),
      options,
    );
    files.push(
      new File(
        [await writer.close()],
        `pdfeditor-backup-${stamp(when)}${parts.length > 1 ? `-part${i + 1}` : ""}.zip`,
        { type: "application/zip" },
      ),
    );
  }
  return { files, skipped };
}

const canPickFolder = () => typeof window.showDirectoryPicker === "function";
async function folder(ask) {
  const handle = await folderDb((s) => s.get("folder")).catch(() => null);
  if (!handle) return null;
  const mode = { mode: "readwrite" };
  let state = (await handle.queryPermission?.(mode)) ?? "granted";
  if (state !== "granted" && ask)
    state = (await handle.requestPermission?.(mode)) ?? "granted";
  return state === "granted" ? handle : { handle, denied: true };
}
async function writeFolder(handle, files, keep) {
  for (const file of files) {
    const target = await handle.getFileHandle(file.name, { create: true }),
      out = await target.createWritable();
    await out.write(file);
    await out.close();
  }
  if (!keep) return;
  // Older backups go. A multi-part backup is kept or removed as a whole.
  const found = new Map();
  for await (const [name] of handle.entries()) {
    const m = NAME.exec(name);
    if (m) found.set(m[1], [...(found.get(m[1]) || []), name]);
  }
  const old = [...found.keys()].sort().reverse().slice(keep);
  for (const when of old)
    for (const name of found.get(when))
      await handle.removeEntry(name).catch(() => {});
}
async function telegram(config, files) {
  for (const [i, file] of files.entries()) {
    const form = new FormData();
    form.append("chat_id", config.chat.trim());
    form.append(
      "caption",
      `pdfeditor backup${files.length > 1 ? ` (part ${i + 1} of ${files.length})` : ""}`,
    );
    form.append("document", file, file.name);
    await call(config, "sendDocument", form);
  }
}
async function call(config, method, body) {
  let reply;
  try {
    reply = await fetch(
      `https://api.telegram.org/bot${config.token.trim()}/${method}`,
      { method: "POST", body },
    );
  } catch {
    throw Error("Could not reach Telegram. Check your connection.");
  }
  const json = await reply.json().catch(() => ({}));
  if (!json.ok)
    throw Error(
      json.description
        ? `Telegram says: ${json.description}`
        : "Telegram did not accept the request.",
    );
}

export function setupBackup({ recent, notify }) {
  let config = load(),
    running = false,
    saveTimer;
  const dialog = $("backupDialog"),
    status = $("backupStatus"),
    fields = {
      auto: "backupAuto",
      every: "backupEvery",
      settings: "backupSettings",
      assets: "backupAssets",
      recent: "backupRecent",
      local: "backupLocal",
      telegram: "backupTelegram",
      keep: "backupKeep",
      token: "backupToken",
      chat: "backupChat",
      password: "backupPassword",
    };
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(config));
    } catch {}
  };
  function show() {
    for (const [key, id] of Object.entries(fields)) {
      const el = $(id);
      if (el.type === "checkbox") el.checked = config[key];
      else el.value = String(config[key]);
    }
    $("backupLocalFields").hidden = !config.local;
    $("backupTelegramFields").hidden = !config.telegram;
    $("backupSchedule").hidden = !config.auto;
    $("folderUnsupported").hidden = canPickFolder();
    $("pickFolder").hidden = !canPickFolder();
    $("backupKeepField").hidden = !canPickFolder();
    $("backupTelegramWarn").hidden = !!config.password;
    const parts = [];
    for (const [key, label] of [
      ["local", "Folder"],
      ["telegram", "Telegram"],
    ]) {
      const r = config.last[key];
      if (r)
        parts.push(
          `${label}: ${r.ok ? "backed up" : "failed"} ${new Date(r.time).toLocaleString()}${r.message ? `. ${r.message}` : ""}`,
        );
    }
    $("backupLast").textContent = parts.length
      ? parts.join("\n")
      : "No backup has run yet.";
  }
  async function showFolder() {
    const f = await folder(false);
    $("folderName").textContent = f?.denied
      ? `${f.handle.name} (permission needed)`
      : f
        ? f.name
        : canPickFolder()
          ? "No folder chosen"
          : "";
  }
  dialog.oninput = dialog.onchange = (e) => {
    const key = Object.keys(fields).find((k) => fields[k] === e.target.id);
    if (!key) return;
    const el = e.target;
    config[key] =
      el.type === "checkbox"
        ? el.checked
        : ["every", "keep"].includes(key)
          ? Number(el.value)
          : el.value;
    show();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 200);
  };
  $("pickFolder").onclick = async () => {
    try {
      const handle = await window.showDirectoryPicker({ mode: "readwrite" });
      await folderDb((s) => s.put(handle, "folder"), true);
      status.textContent = "";
      await showFolder();
    } catch (error) {
      if (error.name !== "AbortError")
        status.textContent = "Could not use that folder.";
    }
  };
  $("testTelegram").onclick = async () => {
    status.textContent = "Sending a test message…";
    try {
      const form = new FormData();
      form.append("chat_id", config.chat.trim());
      form.append("text", "pdfeditor: Telegram backup is connected.");
      await call(config, "sendMessage", form);
      status.textContent = "Test message sent. Check Telegram.";
    } catch (error) {
      status.textContent = error.message;
    }
  };

  // Runs one backup. `manual` allows asking for permission and always runs.
  async function run(manual) {
    if (running) return;
    const targets = [
      config.local && "local",
      config.telegram && "telegram",
    ].filter(Boolean);
    if (!targets.length) {
      if (manual) status.textContent = "Choose where to send the backup first.";
      return;
    }
    if (!(config.settings || config.assets || config.recent)) {
      if (manual) status.textContent = "Choose what to back up first.";
      return;
    }
    if (
      targets.includes("telegram") &&
      !(config.token.trim() && config.chat.trim())
    ) {
      if (manual)
        status.textContent = "Enter the Telegram bot token and chat ID first.";
      return;
    }
    running = true;
    $("backupNow").disabled = true;
    try {
      const data = await collect(config, recent),
        print = fingerprint(data);
      const unchanged =
        !manual &&
        config.last.print === print &&
        targets.every((t) => config.last[t]?.ok);
      config.last.checked = Date.now();
      if (unchanged) return persist();
      if (manual) status.textContent = "Backing up…";
      const results = {};
      const done = (key, ok, message = "") =>
        (results[key] = { ok, time: Date.now(), message });
      if (targets.includes("local"))
        try {
          const { files } = await archives(data, config.password);
          const target = canPickFolder() ? await folder(manual) : null;
          if (target && !target.denied) {
            await writeFolder(target, files, config.keep);
            done("local", true, `Saved in ${target.name}.`);
          } else if (!canPickFolder()) {
            for (const file of files) downloadFile(file);
            done("local", true, "Downloaded as a ZIP.");
          } else if (manual) {
            for (const file of files) downloadFile(file);
            done(
              "local",
              true,
              target
                ? "Folder access was not allowed, so the ZIP was downloaded."
                : "No folder chosen, so the ZIP was downloaded.",
            );
          } else
            done(
              "local",
              false,
              target
                ? "Allow access to the folder: open Backup and choose Back up now."
                : "Choose a backup folder.",
            );
        } catch (error) {
          console.error(error);
          done("local", false, "Could not write the backup.");
        }
      if (targets.includes("telegram"))
        try {
          const { files, skipped } = await archives(
            data,
            config.password,
            TELEGRAM_LIMIT,
          );
          await telegram(config, files);
          done(
            "telegram",
            true,
            skipped.length
              ? `Too large for Telegram, not sent: ${skipped.join(", ")}.`
              : "",
          );
        } catch (error) {
          done("telegram", false, error.message);
        }
      Object.assign(config.last, results);
      if (targets.every((t) => results[t]?.ok)) config.last.print = print;
      const failed = targets.filter((t) => !results[t]?.ok);
      persist();
      if (dialog.open) show();
      if (manual) {
        status.textContent = failed.length
          ? "Some backups did not finish. See below."
          : "Backup finished.";
      } else if (failed.length)
        notify(
          `Automatic backup did not finish: ${failed.map((t) => results[t].message).join(" ")}`,
        );
    } finally {
      running = false;
      $("backupNow").disabled = false;
    }
  }
  $("backupNow").onclick = () => run(true);

  // The browser only runs this while pdfeditor is open, so check once a minute.
  function due() {
    if (!config.auto) return false;
    const last = config.last,
      newest = Math.max(
        ...[last.local?.time, last.telegram?.time, last.checked].filter(
          Boolean,
        ),
        0,
      ),
      failed = [config.local && "local", config.telegram && "telegram"]
        .filter(Boolean)
        .some((t) => last[t] && !last[t].ok);
    return (
      Date.now() - newest >=
      (failed ? Math.min(config.every, 15) : config.every) * 60000
    );
  }
  const tick = () => due() && !running && run(false);
  setInterval(tick, 60000);
  addEventListener("online", tick);
  setTimeout(tick, 4000);

  // Restore from one or more backup ZIPs.
  $("restoreBackup").onclick = () => $("restoreInput").click();
  $("restoreInput").onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    const counts = { assets: 0, pdfs: 0, settings: false };
    try {
      const existing = await savedAssets().catch(() => []);
      for (const file of files) {
        status.textContent = `Reading ${file.name}…`;
        const reader = new ZipReader(new BlobReader(file), {
            useWebWorkers: false,
          }),
          entries = new Map(
            (await reader.getEntries()).map((en) => [en.filename, en]),
          ),
          password = config.password || undefined,
          read = (name, writer) =>
            entries.get(name).getData(writer, { password });
        if (!entries.has("manifest.json")) throw Error("not a backup");
        const manifest = JSON.parse(
          await read("manifest.json", new TextWriter()),
        );
        if (manifest.app !== "pdfeditor") throw Error("not a backup");
        if (entries.has("settings.json")) {
          const s = JSON.parse(await read("settings.json", new TextWriter()));
          if (s.theme === "dark" || s.theme === "light") {
            try {
              localStorage.setItem(THEME, s.theme);
            } catch {}
            document.documentElement.dataset.theme = s.theme;
          }
          if (s.keepRecent) recent.keep();
          counts.settings = true;
        }
        for (const a of manifest.assets) {
          const blob = await read(a.path, new BlobWriter("image/png"));
          if (
            !existing.some(
              (x) => x.kind === a.kind && x.blob.size === blob.size,
            )
          ) {
            await addSavedAsset(blob, a.kind);
            existing.push({ kind: a.kind, blob });
            counts.assets++;
          }
        }
        const pdfs = [];
        for (const r of manifest.recent) {
          const blob = await read(r.path, new BlobWriter("application/pdf"));
          pdfs.push(
            new File([blob], r.name, {
              type: "application/pdf",
              lastModified: r.lastModified,
            }),
          );
        }
        recent.add(pdfs.reverse());
        counts.pdfs += pdfs.length;
        await reader.close();
      }
      const bits = [];
      if (counts.settings) bits.push("settings");
      if (counts.assets)
        bits.push(
          `${counts.assets} saved signature or image${counts.assets === 1 ? "" : "s"}`,
        );
      if (counts.pdfs)
        bits.push(`${counts.pdfs} recent PDF${counts.pdfs === 1 ? "" : "s"}`);
      status.textContent = bits.length
        ? `Restored ${bits.join(", ")}.`
        : "That backup had nothing new to restore.";
    } catch (error) {
      console.error(error);
      status.textContent = /password|encrypt/i.test(error.message)
        ? "This backup is protected. Type its password in the password box, then choose the file again."
        : "That file is not a pdfeditor backup.";
    }
  };

  $("backup").onclick = () => {
    config = load();
    status.textContent = "";
    show();
    showFolder();
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  $("closeBackup").onclick = () => dialog.close();
  dialog.onclose = persist;
}
