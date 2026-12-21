import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from "@zip.js/zip.js";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ offline: true });
  p.setDefaultTimeout(8000);
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  const network = [];
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  await p.goto(pathToFileURL("dist/index.html").href);
  const doc = await PDFDocument.create(),
    page = doc.addPage();
  doc
    .getForm()
    .createTextField("Name")
    .addToPage(page, { x: 70, y: 400, width: 170, height: 22 });
  await p.setInputFiles("#files", {
    name: "private.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await p.click("#rotate");
  await p.waitForSelector("#sheet");
  for (const kind of ["pdf", "zip", "protected"]) {
    await p.click("#share");
    await p.selectOption("#shareFormat", kind);
    const password = "Correct-test-429!";
    if (kind === "protected") {
      await p.fill("#zipPassword", password);
      await p.fill("#zipConfirm", "not-matching-password");
      await p.click("#prepareShare");
      await p.waitForSelector("#shareStatus:not(:empty)");
      assert(await p.isHidden("#shareDownload"));
      await p.fill("#zipConfirm", password);
    }
    await p.click("#prepareShare");
    await p.waitForSelector("#shareDownload");
    assert.equal(await p.inputValue("#zipPassword"), "");
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#shareDownload"),
    ]);
    const data = fs.readFileSync(await download.path());
    let bytes = data;
    const canShare = await p.evaluate(
      ([name, bytes]) => {
        const file = new File([new Uint8Array(bytes)], name, {
          type: name.endsWith(".pdf") ? "application/pdf" : "application/zip",
        });
        return !!(navigator.share && navigator.canShare?.({ files: [file] }));
      },
      [download.suggestedFilename(), Array.from(data)],
    );
    assert.equal(await p.isVisible("#sendFile"), canShare);
    if (kind !== "pdf") {
      const reader = new ZipReader(new Uint8ArrayReader(data), {
        useWebWorkers: false,
      });
      const entries = await reader.getEntries();
      assert.equal(entries.length, 1);
      const item = entries[0];
      assert.equal(item.encrypted, kind === "protected");
      assert.match(item.filename, /\.pdf$/);
      if (kind === "protected") {
        assert(!item.zipCrypto);
        assert(!item.filename.includes("private"));
        if (process.env.PDFEDITOR_ZIP_TEST)
          await download.saveAs(process.env.PDFEDITOR_ZIP_TEST);
      }
      bytes = await item.getData(new Uint8ArrayWriter(), {
        password: kind === "protected" ? password : undefined,
        checkSignature: true,
      });
      await reader.close();
    }
    const result = await PDFDocument.load(bytes);
    assert.equal(result.getPage(0).getRotation().angle, 90);
    assert.equal(result.getForm().getFields().length, 1);
    await p.click("#closeShare");
    assert(await p.isVisible(".edited"));
    console.log("Offline share download passed:", kind);
  }
  assert.deepEqual(network, []);
} finally {
  await b.close();
}
