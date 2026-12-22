import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from "@zip.js/zip.js";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ offline: true });
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(pathToFileURL("dist/index.html").href);
  const menu = async (name, entry) => {
    await p.click(`#menubar > button:has-text("${name}")`);
    await p.locator(`#menu${name} button`, { hasText: entry }).click();
  };
  // Page i is (300 + 10 i) wide, so every page can be told apart.
  const make = async (count, start = 0) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < count; i++) doc.addPage([300 + (start + i) * 10, 400]);
    return Buffer.from(await doc.save());
  };
  const widths = async (data) =>
    (await PDFDocument.load(data))
      .getPages()
      .map((x) => Math.round(x.getWidth()));
  const download = async (action) => {
    const [file] = await Promise.all([p.waitForEvent("download"), action()]);
    return {
      name: file.suggestedFilename(),
      data: fs.readFileSync(await file.path()),
    };
  };
  const unzip = async (data) => {
    const reader = new ZipReader(new Uint8ArrayReader(data), {
        useWebWorkers: false,
      }),
      out = {};
    for (const entry of await reader.getEntries())
      out[entry.filename] = await entry.getData(new Uint8ArrayWriter());
    return out;
  };

  // Merge several files before any document is open.
  await menu("File", "Merge several");
  assert(await p.locator("#runMerge").isDisabled());
  await p.setInputFiles("#mergeInput", {
    name: "a.pdf",
    mimeType: "application/pdf",
    buffer: await make(2, 0),
  });
  await p.waitForSelector("#mergeList li");
  await p.setInputFiles("#mergeInput", [
    { name: "b.pdf", mimeType: "application/pdf", buffer: await make(1, 5) },
    {
      name: "bad.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("nope"),
    },
  ]);
  await p.waitForFunction(() =>
    /not a valid/.test(document.getElementById("mergeError").textContent),
  );
  assert.equal(await p.locator("#mergeList li").count(), 2);
  await p.click('[aria-label="Move up b.pdf"]');
  await p.click("#runMerge");
  await p.waitForSelector('.doc-tab:has-text("merged.pdf")');
  await p.waitForSelector("#sheet");
  const merged = await download(() => p.click("#save"));
  assert.deepEqual(await widths(merged.data), [350, 300, 310]);

  // Extract and split from a six page document.
  await p.setInputFiles("#files", {
    name: "six.pdf",
    mimeType: "application/pdf",
    buffer: await make(6),
  });
  await p.waitForSelector('.doc-tab:has-text("six.pdf")');
  await menu("Page", "Extract pages");
  await p.fill("#extractPages", "2-3, 6");
  await p.selectOption("#extractOutput", "file");
  const extracted = await download(() => p.click("#runPageTool"));
  assert.equal(extracted.name, "six-extract.pdf");
  assert.deepEqual(await widths(extracted.data), [310, 320, 350]);

  await menu("Page", "Extract pages");
  await p.fill("#extractPages", "7");
  await p.click("#runPageTool");
  assert.match(await p.innerText("#pageToolError"), /between 1 and 6/);
  await p.fill("#extractPages", "4-");
  await p.selectOption("#extractOutput", "tab");
  await p.click("#runPageTool");
  await p.waitForSelector('.doc-tab:has-text("six-extract.pdf")');
  await p.waitForSelector("#sheet");
  const tab = await download(() => p.click("#save"));
  assert.deepEqual(await widths(tab.data), [330, 340, 350]);

  await p.click('.doc-tab:has-text("six.pdf")');
  await menu("Page", "Split PDF");
  await p.selectOption("#splitMode", "every");
  await p.fill("#splitEvery", "4");
  assert.match(await p.innerText("#splitSummary"), /2 PDFs/);
  const every = await download(() => p.click("#runPageTool"));
  assert.equal(every.name, "six-split.zip");
  const parts = await unzip(every.data);
  assert.deepEqual(Object.keys(parts), [
    "six-pages-1-4.pdf",
    "six-pages-5-6.pdf",
  ]);
  assert.deepEqual(await widths(parts["six-pages-5-6.pdf"]), [340, 350]);

  await menu("Page", "Split PDF");
  await p.selectOption("#splitMode", "ranges");
  await p.fill("#splitRanges", "1-2, 5");
  const ranges = await unzip(
    (await download(() => p.click("#runPageTool"))).data,
  );
  assert.deepEqual(Object.keys(ranges), [
    "six-pages-1-2.pdf",
    "six-page-5.pdf",
  ]);
  assert.deepEqual(await widths(ranges["six-page-5.pdf"]), [340]);

  await menu("Page", "Split PDF");
  await p.selectOption("#splitMode", "ranges");
  await p.fill("#splitRanges", "4-2");
  await p.click("#runPageTool");
  assert.match(await p.innerText("#pageToolError"), /backwards/);
  await p.click("#cancelPageTool");
  assert.deepEqual(errors, []);
  console.log("Merge several files, extract pages and split PDF passed");
} finally {
  await b.close();
}
