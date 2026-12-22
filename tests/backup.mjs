import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createServer } from "node:http";
import {
  ZipReader,
  Uint8ArrayReader,
  TextWriter,
  Uint8ArrayWriter,
} from "@zip.js/zip.js";
const server = createServer((req, res) => {
  const name = req.url.slice("/pdfeditor/".length) || "index.html";
  if (!/^[\w.-]+$/.test(name) || !fs.existsSync("dist/" + name)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    name.endsWith(".js")
      ? "application/javascript"
      : name.endsWith(".png")
        ? "image/png"
        : "text/html",
  );
  res.end(fs.readFileSync("dist/" + name));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const b = await chromium.launch({ channel: "chrome" });
try {
  const url = `http://127.0.0.1:${server.address().port}/pdfeditor/`;
  const context = await b.newContext();
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const sent = [];
  await context.route("https://api.telegram.org/**", async (route) => {
    const request = route.request();
    sent.push({ url: request.url(), body: request.postDataBuffer() });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ ok: true, result: {} }),
    });
  });
  // A real directory, kept in the browser's private file system.
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("backups", { create: true });
    };
  });
  const pdf = async (n) => {
    const doc = await PDFDocument.create();
    doc.addPage([300 + n, 400]);
    return Buffer.from(await doc.save());
  };
  const unzip = async (bytes, password) => {
    const reader = new ZipReader(new Uint8ArrayReader(new Uint8Array(bytes)), {
        useWebWorkers: false,
      }),
      out = {};
    for (const entry of await reader.getEntries())
      out[entry.filename] = await entry.getData(
        entry.filename.endsWith(".json")
          ? new TextWriter()
          : new Uint8ArrayWriter(),
        { password },
      );
    return out;
  };
  const folderFiles = () =>
    p.evaluate(async () => {
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("backups", { create: true });
      const names = [];
      for await (const [name] of dir.entries()) names.push(name);
      return names.sort();
    });
  const readFolderFile = (name) =>
    p.evaluate(async (name) => {
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("backups");
      const file = await (await dir.getFileHandle(name)).getFile();
      return Array.from(new Uint8Array(await file.arrayBuffer()));
    }, name);
  const openBackup = async () => {
    await p.click('#menubar > button:has-text("File")');
    await p
      .locator("#menuFile button", { hasText: "Backup and restore" })
      .click();
    await p.waitForSelector("#backupDialog[open]");
  };

  // Something to back up: dark mode, a saved signature, two recent PDFs.
  await p.goto(url);
  await p.evaluate(async () => {
    localStorage.setItem("pdfeditor.theme", "dark");
    const png = await new Promise((r) => {
      const c = document.createElement("canvas");
      c.width = 40;
      c.height = 20;
      c.getContext("2d").fillRect(0, 0, 20, 10);
      c.toBlob(r);
    });
    await new Promise((resolve, reject) => {
      const req = indexedDB.open("pdfeditor-assets", 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore("assets", {
          keyPath: "id",
          autoIncrement: true,
        });
      req.onsuccess = () => {
        const tx = req.result.transaction("assets", "readwrite");
        tx.objectStore("assets").add({ blob: png, kind: "Signature" });
        tx.oncomplete = resolve;
        tx.onerror = reject;
      };
    });
  });
  await p.reload();
  await p.waitForSelector("#remember:enabled");
  await p.check("#remember");
  await p.setInputFiles("#files", [
    {
      name: "alpha-report.pdf",
      mimeType: "application/pdf",
      buffer: await pdf(1),
    },
    {
      name: "beta-notes.pdf",
      mimeType: "application/pdf",
      buffer: await pdf(2),
    },
  ]);
  await p.waitForSelector("#sheet");

  await openBackup();
  assert(await p.locator("#backupSettings").isChecked());
  assert(await p.locator("#backupLocalFields").isVisible());
  assert(await p.locator("#backupTelegramFields").isHidden());
  assert(await p.locator("#backupSchedule").isHidden());
  await p.click("#pickFolder");
  await p.waitForFunction(() =>
    /backups/.test(document.getElementById("folderName").textContent),
  );
  await p.check("#backupTelegram");
  await p.fill("#backupToken", "111:SECRET-TOKEN");
  await p.fill("#backupChat", "42");
  await p.click("#testTelegram");
  await p.waitForFunction(() =>
    /Test message sent/.test(
      document.getElementById("backupStatus").textContent,
    ),
  );
  assert.match(sent[0].url, /\/bot111:SECRET-TOKEN\/sendMessage$/);
  await p.fill("#backupPassword", "pw-1234");
  assert(await p.locator("#backupTelegramWarn").isHidden());
  // Older backups, to check that only the newest few are kept.
  await p.evaluate(async () => {
    const dir = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("backups", { create: true });
    for (let d = 1; d <= 5; d++) {
      const w = await (
        await dir.getFileHandle(`pdfeditor-backup-2020-01-0${d}-0900.zip`, {
          create: true,
        })
      ).createWritable();
      await w.write("old");
      await w.close();
    }
    await (
      await dir.getFileHandle("notes.txt", { create: true })
    )
      .createWritable()
      .then((w) => w.close());
  });
  await p.selectOption("#backupKeep", "3");
  await p.click("#backupNow");
  await p.waitForFunction(() =>
    /Backup finished/.test(document.getElementById("backupStatus").textContent),
  );
  const names = await folderFiles();
  assert.equal(names.length, 4, names.join());
  assert(names.includes("notes.txt"), "Other files stay");
  assert(!names.includes("pdfeditor-backup-2020-01-01-0900.zip"));
  const fresh = names.find(
    (n) => n.startsWith("pdfeditor-backup-") && !n.includes("2020"),
  );
  const zipBytes = await readFolderFile(fresh);
  await assert.rejects(unzip(zipBytes, "wrong"));
  const content = await unzip(zipBytes, "pw-1234");
  assert.deepEqual(Object.keys(content).sort(), [
    "assets/001.png",
    "manifest.json",
    "recent/001.pdf",
    "recent/002.pdf",
    "settings.json",
  ]);
  assert.equal(JSON.parse(content["settings.json"]).theme, "dark");
  assert.deepEqual(
    JSON.parse(content["manifest.json"]).recent.map((r) => r.name),
    ["beta-notes.pdf", "alpha-report.pdf"],
  );
  assert(!JSON.stringify(content["settings.json"]).includes("SECRET"));
  assert.match(
    await p.innerText("#backupLast"),
    /Folder: backed up[\s\S]*Telegram: backed up/,
  );

  const docs = sent.filter((r) => r.url.endsWith("/sendDocument"));
  assert.equal(docs.length, 1);
  const upload = docs[0].body.toString("latin1");
  assert.match(upload, /name="chat_id"\r\n\r\n42/);
  assert.match(
    upload,
    /filename="pdfeditor-backup-\d{4}-\d\d-\d\d-\d{4}\.zip"/,
  );
  assert(
    !upload.includes("alpha-report"),
    "File names stay hidden by the password",
  );
  assert(!upload.includes("SECRET"));

  // Restore into a state where everything was lost, first with the wrong password.
  await p.evaluate(async () => {
    localStorage.setItem("pdfeditor.theme", "light");
    document.documentElement.dataset.theme = "light";
    await new Promise((resolve) => {
      const req = indexedDB.open("pdfeditor-assets", 1);
      req.onsuccess = () => {
        const tx = req.result.transaction("assets", "readwrite");
        tx.objectStore("assets").clear();
        tx.oncomplete = resolve;
      };
    });
  });
  const restore = {
    name: fresh,
    mimeType: "application/zip",
    buffer: Buffer.from(zipBytes),
  };
  await p.fill("#backupPassword", "nope");
  await p.setInputFiles("#restoreInput", restore);
  await p.waitForFunction(() =>
    /protected/.test(document.getElementById("backupStatus").textContent),
  );
  await p.fill("#backupPassword", "pw-1234");
  await p.setInputFiles("#restoreInput", restore);
  await p.waitForFunction(() =>
    /^Restored/.test(document.getElementById("backupStatus").textContent),
  );
  assert.match(
    await p.innerText("#backupStatus"),
    /settings, 1 saved signature or image, 2 recent PDFs/,
  );
  assert.equal(
    await p.evaluate(() => document.documentElement.dataset.theme),
    "dark",
  );
  assert.equal(
    await p.evaluate(() => localStorage.getItem("pdfeditor.theme")),
    "dark",
  );
  await p.setInputFiles("#restoreInput", {
    name: "x.zip",
    mimeType: "application/zip",
    buffer: Buffer.from("junk"),
  });
  await p.waitForFunction(() =>
    /not a pdfeditor backup/.test(
      document.getElementById("backupStatus").textContent,
    ),
  );

  // Automatic backups run when due, and only when something changed.
  await p.check("#backupAuto");
  await p.selectOption("#backupEvery", "15");
  await p.click("#closeBackup");
  const setLast = (ago) =>
    p.evaluate((ago) => {
      const c = JSON.parse(localStorage.getItem("pdfeditor.backup"));
      c.last.checked =
        c.last.local.time =
        c.last.telegram.time =
          Date.now() - ago;
      localStorage.setItem("pdfeditor.backup", JSON.stringify(c));
    }, ago);
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("pdfeditor.backup")).auto,
    ),
    true,
  );
  const count = () =>
    sent.filter((r) => r.url.endsWith("/sendDocument")).length;
  await setLast(20 * 60000);
  await p.reload();
  await p.waitForTimeout(6500);
  assert.equal(count(), 1, "Nothing changed, so no new backup");
  await p.evaluate(() => localStorage.setItem("pdfeditor.theme", "light"));
  await setLast(20 * 60000);
  await p.reload();
  await p.waitForFunction(() => true);
  await new Promise((resolve) => {
    const poll = setInterval(
      () => count() > 1 && (clearInterval(poll), resolve()),
      200,
    );
    setTimeout(resolve, 9000);
  });
  assert.equal(count(), 2, "A change makes the next due backup run");
  await setLast(1 * 60000);
  await p.evaluate(() => localStorage.setItem("pdfeditor.theme", "dark"));
  await p.reload();
  await p.waitForTimeout(6500);
  assert.equal(count(), 2, "Not due yet");
  assert.deepEqual(errors, []);
  console.log(
    "Backup to folder and Telegram, password, keep last, restore and automatic runs passed",
  );
} finally {
  await b.close();
  server.close();
}
