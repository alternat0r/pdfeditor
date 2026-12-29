import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ZipReader, Uint8ArrayReader, TextWriter } from "@zip.js/zip.js";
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
  assert(await item("File", "Merge PDF or image").isDisabled());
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
    item("File", "Merge PDF or image").click(),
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
  await open("Help");
  await item("Help", "About").click();
  assert.match(await p.innerText("#version"), /^Version \d+\.\d+\.\d+$/);
  await p.click("#closeAbout");

  const text = await PDFDocument.create();
  for (const label of ["Widget", "Gadget"]) {
    const page = text.addPage([500, 500]);
    page.drawText("Item <&>", { x: 40, y: 440, size: 18 });
    page.drawText("Price", { x: 300, y: 440, size: 18 });
    page.drawText(label, { x: 40, y: 400 });
    page.drawText("1,250", { x: 300, y: 400 });
  }
  await p.setInputFiles("#files", {
    ...file,
    name: "table.pdf",
    buffer: Buffer.from(await text.save()),
  });
  await p.waitForSelector('.doc-tab:has-text("table.pdf")');
  await p.waitForSelector("#sheet");
  const output = async (name) => {
    await open("Tools");
    const [saved] = await Promise.all([
      p.waitForEvent("download"),
      item("Tools", name).click(),
    ]);
    return {
      name: saved.suggestedFilename(),
      data: fs.readFileSync(await saved.path()),
    };
  };
  const unzip = async (data) => {
    const reader = new ZipReader(new Uint8ArrayReader(data), {
        useWebWorkers: false,
      }),
      files = {};
    for (const entry of await reader.getEntries())
      files[entry.filename] = await entry.getData(new TextWriter());
    return files;
  };
  const txt = await output("Convert to Text");
  assert.equal(txt.name, "table.txt");
  assert.match(txt.data.toString(), /Item <&>\tPrice\r\nWidget\t1,250/);
  const docx = await unzip((await output("Convert to Word")).data);
  assert.match(docx["word/document.xml"], /Item &lt;&amp;&gt;/);
  assert.match(docx["word/document.xml"], /w:type="page"/);
  const xlsx = await unzip((await output("Convert to Excel")).data);
  assert.match(xlsx["xl/worksheets/sheet2.xml"], /Gadget/);
  assert.match(xlsx["xl/worksheets/sheet1.xml"], /<c r="B2"><v>1250<\/v>/);
  const images = await output("Convert to JPG");
  assert.equal(images.name, "table-jpg.zip");
  assert.deepEqual(Object.keys(await unzip(images.data)), [
    "table-page-1.jpg",
    "table-page-2.jpg",
  ]);

  const protect = async (a, b) => {
    await open("Tools");
    await item("Tools", "Password protect").click();
    await p.fill("#newPassword", a);
    await p.fill("#confirmPassword", b);
    await p.click("#applyProtect");
  };
  await protect("secret 123", "different");
  assert.match(await p.innerText("#protectError"), /match/);
  await p.click("#cancelProtect");
  await protect("secret 123", "secret 123");
  await p.waitForSelector("#protectDialog", { state: "hidden" });
  assert.match(await p.innerText("#protectBadge"), /Protected/);
  assert.match(await p.innerText("#toast"), /Password set/);
  assert(
    await p
      .locator("#protectBadge")
      .evaluate((b) => b.classList.contains("attention")),
  );
  const save = async () => {
    const [saved] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#save"),
    ]);
    return fs.readFileSync(await saved.path());
  };
  const locked = await save();
  await assert.rejects(PDFDocument.load(locked), /encrypted/);
  assert.match(locked.toString("latin1"), /\/AESV3/);
  // Conversion still works while a password is set.
  assert.equal((await output("Convert to Text")).name, "table.txt");
  await p.setInputFiles("#files", {
    ...file,
    name: "locked.pdf",
    buffer: locked,
  });
  await p.fill("#pdfPassword", "secret 123");
  await p.press("#pdfPassword", "Enter");
  await p.waitForSelector('.doc-tab:has-text("locked.pdf")');
  await p.waitForSelector("#sheet");
  await open("Tools");
  await item("Tools", "Password protect").click();
  await p.click("#removePassword");
  await PDFDocument.load(await save());
  await p.locator(".doc-tab").first().click();
  await p.waitForSelector("#sheet");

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
  await p.locator(".doc-tab").first().click();
  await p.click("#rotate");
  const tabs = await p.locator(".doc-tab").count();
  await p.locator(".close-tab").first().click();
  await p.waitForSelector("#closeDialog[open]");
  await p.click("#discardTab");
  assert.equal(await p.locator(".doc-tab").count(), tabs - 1);
  await p.locator(".doc-tab").first().click();
  await p.waitForSelector("#sheet");
  await p.click("#protectBadge");
  await p.click("#removePassword");
  await open("Tools");
  await item("Tools", "watermark").click();
  await p.waitForFunction(
    () => document.querySelector("#watermarkPreview").width > 0,
  );
  await p.selectOption("#watermarkScope", "range");
  await p.fill("#watermarkRange", "9");
  await p.click("#applyWatermark");
  assert.match(await p.innerText("#watermarkError"), /Enter pages/);
  await p.selectOption("#watermarkScope", "all");
  await p.selectOption("#watermarkPosition", "tile");
  await p.click("#applyWatermark");
  await p.waitForSelector("#watermarkDialog", { state: "hidden" });
  assert.match(await p.innerText("#toast"), /Watermark added/);
  const imageCount = async () => {
    const [saved] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#save"),
    ]);
    const pdf = await PDFDocument.load(fs.readFileSync(await saved.path()));
    return pdf.context
      .enumerateIndirectObjects()
      .filter(([, o]) => o.dict?.toString().includes("/Subtype /Image")).length;
  };
  assert((await imageCount()) > 0);
  await p.click("#undo");
  // Printing is replaced, so no system window opens during the test.
  await p.evaluate(() => {
    window.print = () =>
      (window.printed = document.querySelectorAll("#printArea img").length);
  });
  await p.keyboard.press("Control+p");
  await p.waitForFunction(() => window.printed);
  assert.equal(
    await p.evaluate(() => window.printed),
    await p.locator("#pages option").count(),
  );
  await p.emulateMedia({ media: "print" });
  assert(await p.isHidden("header"));
  assert(await p.isVisible("#printArea img >> nth=0"));
  await p.emulateMedia({ media: "screen" });
  await p.evaluate(() => dispatchEvent(new Event("afterprint")));
  const long = await PDFDocument.create();
  for (let i = 0; i < 4; i++) long.addPage([300, 400]);
  await p.setInputFiles("#files", {
    ...file,
    name: "long.pdf",
    buffer: Buffer.from(await long.save()),
  });
  await p.waitForSelector('.doc-tab:has-text("long.pdf")');
  await p.waitForSelector("#sheet");
  const names = () =>
    p.evaluate(() =>
      [...document.querySelectorAll(".thumb")].map(
        (t, i) => (t.page.testName ??= i),
      ),
    );
  const before = await names();
  assert(await p.isHidden("#resetOrder"));
  await p
    .locator(".thumb")
    .first()
    .dragTo(p.locator(".thumb").nth(2), { targetPosition: { x: 60, y: 170 } });
  assert.deepEqual((await names()).slice(0, 3), [
    before[1],
    before[2],
    before[0],
  ]);
  await p.click("#resetOrder");
  assert.deepEqual(await names(), before);
  assert(await p.isHidden("#resetOrder"));
  await p.keyboard.press("F12");
  await p.waitForTimeout(300);
  assert(await p.evaluate(() => !document.fullscreenElement));
  await open("View");
  await item("View", "Full screen").click();
  await p.waitForFunction(() => document.fullscreenElement);
  await p.evaluate(() => document.exitFullscreen());
  await p.waitForFunction(() => !document.fullscreenElement);
  assert.deepEqual(errors, []);
  console.log("Menu bar actions and PDF/image merge passed");
} finally {
  await b.close();
}
