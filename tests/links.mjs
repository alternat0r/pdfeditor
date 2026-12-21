import { chromium } from "playwright-core";
import { PDFDocument, PDFName as N } from "pdf-lib";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ offline: true });
  p.setDefaultTimeout(6000);
  p.on("pageerror", console.error);
  await p.goto(pathToFileURL("dist/index.html").href);
  const doc = await PDFDocument.create();
  for (let n = 1; n <= 3; n++)
    doc.addPage([500, 650]).drawText(`Page ${n}`, { x: 40, y: 600 });
  const open = async (name, bytes) => {
    await p.setInputFiles("#files", {
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(bytes),
    });
    await p.locator(".doc-tab").filter({ hasText: name }).waitFor();
    await p.waitForSelector("#sheet");
  };
  const download = async () => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#save"),
    ]);
    return fs.readFileSync(await d.path());
  };
  await open("links.pdf", await doc.save());
  await p.click("#link");
  async function add(kind, value, y) {
    await p.click("#sheet", { position: { x: 100, y } });
    await p.selectOption("#linkKind", kind);
    if (kind === "page") await p.selectOption("#linkPage", value);
    else await p.fill("#linkTarget", value);
    await p.click("#applyLink");
  }
  await add("web", "javascript:alert(1)", 180);
  await p.waitForSelector("#linkError:not(:empty)");
  await p.click("#cancelLink");
  await add("web", "https://example.com/path?a=1&b=2", 200);
  await add("email", "reader@example.com", 285);
  await add("phone", "+1 (202) 555-0123", 370);
  await add("page", "2", 455);
  await p.waitForSelector(".linkHotspot");
  assert.equal(await p.locator(".linkHotspot").count(), 4);
  await p.locator(".linkHotspot").last().click();
  assert.equal(await p.inputValue("#pages"), "2");
  await p.dispatchEvent("#left", "click");
  await p.selectOption("#pages", "0");
  await p.waitForSelector(".linkHotspot");
  await p.locator(".linkHotspot").last().click();
  assert.equal(await p.inputValue("#pages"), "1");
  const bytes = await download(),
    pdf = await PDFDocument.load(bytes),
    anns = pdf.getPage(0).node.Annots();
  assert.equal(anns.size(), 4);
  const uris = anns
    .asArray()
    .slice(0, 3)
    .map((ref) =>
      pdf.context
        .lookup(ref)
        .lookup(N.of("A"))
        .lookup(N.of("URI"))
        .decodeText(),
    );
  assert.deepEqual(uris, [
    "https://example.com/path?a=1&b=2",
    "mailto:reader@example.com",
    "tel:+12025550123",
  ]);
  assert.equal(anns.lookup(3).lookup(N.of("Dest")).get(0), pdf.getPage(1).ref);
  await open("saved.pdf", bytes);
  await p.click("#link");
  await p.waitForSelector(".linkHotspot");
  assert.equal(await p.locator(".linkHotspot").count(), 4);
  await p.locator(".linkHotspot").last().click();
  assert.equal(await p.inputValue("#pages"), "1");
  const twice = await PDFDocument.load(await download());
  assert.equal(
    twice.getPage(0).node.Annots().lookup(3).lookup(N.of("Dest")).get(0),
    twice.getPage(1).ref,
    "Re-exported links must point to a real page",
  );
  console.log(
    "URL, mailto, tel, page links, unsafe input rejection, reorder and reopen passed",
  );
} finally {
  await browser.close();
}
