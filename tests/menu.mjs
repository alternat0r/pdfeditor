import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ offline: true });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(pathToFileURL("dist/index.html").href);
  const open = (menu) => p.click(`#menubar > button:has-text("${menu}")`);
  const item = (menu, name) =>
    p.locator(`#menu${menu} button`, { hasText: name });
  await open("File");
  assert(await item("File", "Save PDF").isDisabled());
  assert(await item("File", "Merge").isDisabled());
  const [chooser] = await Promise.all([
    p.waitForEvent("filechooser"),
    item("File", "Open PDF").click(),
  ]);
  const doc = await PDFDocument.create();
  doc.addPage([400, 500]);
  const file = {
    name: "one.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
  await chooser.setFiles(file);
  await p.waitForSelector("#sheet");
  const image = async (type) =>
    Buffer.from(
      (
        await p.evaluate((type) => {
          const c = document.createElement("canvas");
          c.width = 2000;
          c.height = 1000;
          c.getContext("2d").fillRect(0, 0, 100, 100);
          return c.toDataURL(type);
        }, type)
      ).split(",")[1],
      "base64",
    );
  await open("File");
  const [merge] = await Promise.all([
    p.waitForEvent("filechooser"),
    item("File", "Merge").click(),
  ]);
  await merge.setFiles([
    { name: "a.png", mimeType: "image/png", buffer: await image("image/png") },
    {
      name: "b.jpg",
      mimeType: "image/jpeg",
      buffer: await image("image/jpeg"),
    },
    file,
  ]);
  await p.waitForSelector('#pages option[value="3"]', { state: "attached" });
  assert.equal(await p.locator(".doc-tab").count(), 1);
  await open("Page");
  await item("Page", "Rotate").click();
  await p.keyboard.press("Escape");
  await open("File");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    item("File", "Save PDF").click(),
  ]);
  const out = await PDFDocument.load(fs.readFileSync(await download.path()));
  assert.deepEqual(
    out.getPages().map((page) => Math.round(page.getWidth())),
    [400, 842, 842, 400],
  );
  await p.click("#overview");
  await open("Insert");
  await item("Insert", "Highlight").click();
  await p.waitForSelector("#sheet");
  await open("Help");
  const [guide] = await Promise.all([
    p.context().waitForEvent("page"),
    item("Help", "Documentation").click(),
  ]);
  await guide.close();
  await open("Help");
  await item("Help", "About").click();
  await p.waitForSelector("#aboutDialog[open]");
  await p.click("#closeAbout");
  await p.focus('#menubar > button:has-text("File")');
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("ArrowRight");
  await p.waitForSelector("#menuEdit:popover-open");
  await p.keyboard.press("Escape");
  assert(await p.isHidden("#menuEdit"));
  await p.setViewportSize({ width: 320, height: 700 });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await open("Help");
  assert(await item("Help", "About").isVisible());
  await p.setViewportSize({ width: 1280, height: 800 });
  await open("File");
  await p.waitForSelector("#menuFile:popover-open");
  await open("Edit");
  await p.waitForSelector("#menuEdit:popover-open");
  await open("File");
  await p.waitForSelector("#menuFile:popover-open");
  assert.deepEqual(errors, []);
  console.log("Menu bar actions and PDF/image merge passed");
} finally {
  await b.close();
}
