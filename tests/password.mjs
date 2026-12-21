import { chromium } from "playwright-core";
import { init } from "@embedpdf/pdfium";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const m = await init({
  wasmBinary: fs.readFileSync("node_modules/@embedpdf/pdfium/dist/pdfium.wasm"),
});
m.PDFiumExt_Init();
const mem = m.pdfium;
function withDoc(data, password, action) {
  const ptr = mem._malloc(data.length);
  mem.HEAPU8.set(data, ptr);
  const doc = m.FPDF_LoadMemDocument(ptr, data.length, password);
  try {
    return action(doc);
  } finally {
    if (doc) m.FPDF_CloseDocument(doc);
    mem._free(ptr);
  }
}
const d = await PDFDocument.create();
d.addPage().drawText("Protected file", { x: 40, y: 710 });
d.addPage().drawText("Page two", { x: 40, y: 710 });
const plain = await d.save();
function fixture(name, password, permissions) {
  return withDoc(plain, "", (doc) => {
    const w = m.PDFiumExt_OpenFileWriter();
    assert(m.EPDF_SetEncryption(doc, password, "test-owner-123", permissions));
    assert(m.PDFiumExt_SaveAsCopy(doc, w));
    const size = m.PDFiumExt_GetFileWriterSize(w),
      ptr = mem._malloc(size);
    m.PDFiumExt_GetFileWriterData(w, ptr, size);
    const buffer = Buffer.from(mem.HEAPU8.slice(ptr, ptr + size));
    mem._free(ptr);
    m.PDFiumExt_CloseFileWriter(w);
    return { name, buffer, mimeType: "application/pdf" };
  });
}
const pass = "My test pass 42!",
  file = fixture("protected.pdf", pass, -4);
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ offline: true });
  p.setDefaultTimeout(6000);
  p.on("pageerror", console.error);
  const requests = [];
  p.on("request", (r) => {
    if (/^http/.test(r.url())) requests.push(r.url());
  });
  await p.goto(pathToFileURL("dist/index.html").href);
  const enter = async (value) => {
    await p.fill("#pdfPassword", value);
    await p.press("#pdfPassword", "Enter");
  };
  await p.setInputFiles("#files", file);
  await p.waitForSelector("#passwordDialog[open]");
  assert((await p.innerText("#passwordDialog")).includes(file.name));
  await enter("not the password");
  await p.waitForSelector("#passwordError:not(:empty)");
  assert.equal(await p.inputValue("#pdfPassword"), "");
  assert.equal(await p.locator(".doc-tab").count(), 0);
  await enter(pass);
  await p.waitForSelector("#sheet");
  assert.equal(await p.inputValue("#pdfPassword"), "");
  assert.equal(await p.locator("#pages option").count(), 2);
  await p.click("#rotate");
  await p.waitForSelector("#sheet");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#save"),
  ]);
  const out = fs.readFileSync(await download.path());
  withDoc(out, "", (doc) => assert(!doc));
  withDoc(out, pass, (doc) => {
    assert(doc);
    assert.equal(m.FPDF_GetPageCount(doc), 2);
    const page = m.FPDF_LoadPage(doc, 0);
    assert.equal(m.FPDFPage_GetRotation(page), 1);
    m.FPDF_ClosePage(page);
  });
  await p.click("#share");
  await p.click("#prepareShare");
  const [shared] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#shareDownload"),
  ]);
  const copy = fs.readFileSync(await shared.path());
  withDoc(copy, "", (doc) => assert(!doc));
  withDoc(copy, pass, (doc) => assert(doc));
  await p.click("#closeShare");
  await p.setInputFiles("#files", file);
  await p.click("#passwordCancel");
  await p.waitForSelector("#passwordDialog", { state: "hidden" });
  assert.equal(await p.locator(".doc-tab").count(), 1);
  await p.setInputFiles(
    "#files",
    fixture("restricted.pdf", "view-only", -3904),
  );
  await enter("view-only");
  await p.waitForSelector('.doc-tab:has-text("restricted.pdf")');
  await p.waitForSelector("#sheet");
  assert(await p.isHidden("#save"));
  assert(await p.isHidden("#editingTools"));
  await p.selectOption("#pages", "1");
  await p.waitForSelector("#sheet");
  await p.setInputFiles("#files", fixture("no-prompt.pdf", "", -3904));
  await p.waitForSelector('.doc-tab:has-text("no-prompt.pdf")');
  assert(await p.isHidden("#passwordDialog"));
  await p.locator(".doc-tab").first().click();
  assert(await p.isVisible("#save"));
  assert.deepEqual(requests, []);
  console.log(
    "PDF password retry, protected export, cancel, restricted viewing and empty password passed offline",
  );
} finally {
  await b.close();
}
