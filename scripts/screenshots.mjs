// Takes the documentation screenshots from the built app, using made-up content.
// Run `npm run build` first. Needs Google Chrome.
import { chromium } from "playwright-core";
import { init } from "@embedpdf/pdfium";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fs from "node:fs";
import { pathToFileURL } from "node:url";

async function sample() {
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold),
    ink = rgb(0.1, 0.2, 0.25),
    green = rgb(0.04, 0.41, 0.33);
  for (const [index, title] of [
    "Project proposal",
    "Schedule",
    "Budget",
    "Team",
    "Risks",
    "Approval",
  ].entries()) {
    const page = pdf.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 782, width: 595, height: 60, color: green });
    page.drawText("Sample Company", {
      x: 50,
      y: 805,
      size: 16,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(title, { x: 50, y: 720, size: 28, font: bold, color: ink });
    [
      "This sample document shows what you can do with pdfeditor.",
      "Change existing words, type new text, sign and highlight.",
      "Your file stays on your device the whole time.",
      "",
      "Prepared by: Alex Example",
      "Reference: DEMO-001",
    ].forEach(
      (line, i) =>
        line &&
        page.drawText(line, {
          x: 50,
          y: 675 - i * 26,
          size: 14,
          font,
          color: ink,
        }),
    );
    page.drawText(`Page ${index + 1}`, { x: 280, y: 40, size: 10, font });
  }
  return Buffer.from(await pdf.save());
}
async function encrypt(bytes) {
  const m = await init({
    wasmBinary: fs.readFileSync(
      "node_modules/@embedpdf/pdfium/dist/pdfium.wasm",
    ),
  });
  m.PDFiumExt_Init();
  const memory = m.pdfium,
    input = memory._malloc(bytes.length);
  memory.HEAPU8.set(bytes, input);
  const doc = m.FPDF_LoadMemDocument(input, bytes.length, "");
  m.EPDF_SetEncryption(doc, "demo password", "demo owner", -4);
  const writer = m.PDFiumExt_OpenFileWriter();
  m.PDFiumExt_SaveAsCopy(doc, writer);
  const size = m.PDFiumExt_GetFileWriterSize(writer),
    output = memory._malloc(size);
  m.PDFiumExt_GetFileWriterData(writer, output, size);
  return Buffer.from(memory.HEAPU8.slice(output, output + size));
}

const bytes = await sample(),
  file = { name: "proposal.pdf", mimeType: "application/pdf", buffer: bytes },
  home = pathToFileURL("dist/index.html").href;
const browser = await chromium.launch({ channel: "chrome" });
const shot = async (page, name) => {
  await page.mouse.move(0, page.viewportSize().height - 1);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `docs/images/${name}.png` });
};
async function start(options = {}) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    colorScheme: "light",
    ...options,
  });
  page.setDefaultTimeout(8000);
  await page.goto(home);
  return page;
}
async function openSample(page) {
  await page.setInputFiles("#files", file);
  await page.waitForSelector("#sheet");
}
try {
  let p = await start();
  await shot(p, "home");
  await openSample(p);
  await shot(p, "editor");

  await p.click('#menubar > button:has-text("File")');
  await shot(p, "file-menu");
  await p.keyboard.press("Escape");

  await p.click('#menubar > button:has-text("Tools")');
  await shot(p, "tools-menu");
  await p.keyboard.press("Escape");

  await p.click('#editingTools [data-mode="Edit"]');
  await p.locator(".pdf-run", { hasText: "Project proposal" }).click();
  await shot(p, "edit-text");
  await p.press("#editExisting", "Escape");

  // Positions below are fractions of the displayed page.
  const at = async (x, y) => {
    const box = await p.locator("#sheet").boundingBox();
    return [box.x + box.width * x, box.y + box.width * y];
  };
  const drag = async (points) => {
    await p.mouse.move(...(await at(...points[0])));
    await p.mouse.down();
    for (const point of points.slice(1))
      await p.mouse.move(...(await at(...point)), { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(200);
  };
  await p.click('#editingTools [data-mode="Highlight"]');
  await drag([
    [0.08, 0.315],
    [0.6, 0.34],
  ]);
  await p.click('#editingTools [data-mode="Pen"]');
  await drag([
    [0.55, 0.45],
    [0.59, 0.41],
    [0.6, 0.47],
    [0.65, 0.43],
    [0.68, 0.46],
    [0.73, 0.42],
    [0.82, 0.44],
  ]);
  await p.click('#editingTools [data-mode="Text"]');
  await p.mouse.click(...(await at(0.55, 0.5)));
  await p.keyboard.type("Approved");
  await p.keyboard.press("Enter");
  await shot(p, "annotate");

  await p.click("#overview");
  await p.waitForFunction(
    () => document.querySelectorAll(".preview canvas").length === 5,
  );
  await shot(p, "five-pages");
  await p.click("#overview");
  await p.waitForSelector("#sheet");

  await p.dispatchEvent("#find", "click");
  await p.fill("#query", "sample");
  await p.click("#search");
  await p.waitForSelector("#results option", { state: "attached" });
  await shot(p, "find-replace");
  await p.click("#closeFind");

  await p.click("#share");
  await p.selectOption("#shareFormat", "protected");
  await shot(p, "share");
  await p.click("#closeShare");

  await p.dispatchEvent("#watermark", "click");
  await p.waitForFunction(
    () => document.querySelector("#watermarkPreview").width > 0,
  );
  await shot(p, "watermark");
  await p.click("#cancelWatermark");

  await p.click('#menubar > button:has-text("Page")');
  await p.locator("#menuPage button", { hasText: "Split PDF" }).click();
  await p.selectOption("#splitMode", "ranges");
  await p.fill("#splitRanges", "1-2, 3-4, 5-6");
  await shot(p, "split");
  await p.click("#cancelPageTool");

  await p.click('#menubar > button:has-text("File")');
  await p.locator("#menuFile button", { hasText: "Merge several" }).click();
  await p.setInputFiles("#mergeInput", [
    { ...file, name: "contract.pdf" },
    { ...file, name: "appendix.pdf" },
  ]);
  await p.waitForSelector("#mergeList li:nth-child(3)");
  await shot(p, "merge");
  await p.click("#cancelMerge");

  await p.click('#menubar > button:has-text("File")');
  await p
    .locator("#menuFile button", { hasText: "Backup and restore" })
    .click();
  await p.check("#backupTelegram");
  await p.check("#backupAuto");
  await p.fill("#backupChat", "123456789");
  await p.evaluate(
    () => (document.getElementById("backupDialog").scrollTop = 0),
  );
  await shot(p, "backup");
  await p.click("#closeBackup");

  // Several documents: the tab menu, then side by side.
  await p.setInputFiles("#files", [
    { ...file, name: "contract.pdf" },
    { ...file, name: "contract-v2.pdf" },
    { ...file, name: "appendix.pdf" },
  ]);
  await p.waitForSelector(".doc-tab:has-text('appendix.pdf')");
  await p
    .locator(".document", { hasText: "contract-v2.pdf" })
    .click({ button: "right" });
  await shot(p, "tab-menu");
  await p.keyboard.press("Escape");
  await p.click('#menubar > button:has-text("View")');
  await p
    .locator("#menuView button", { hasText: "Compare side by side" })
    .click();
  await p.waitForFunction(
    () => document.querySelectorAll(".cmpPage canvas").length >= 3,
  );
  await shot(p, "compare");
  await p.click("#cmpClose");
  await p.click("#menubar > button:has-text('File')");
  await p.keyboard.press("Escape");
  p = await start();

  // The alert as it appears when a newer version has been downloaded.
  await p.evaluate(() => (document.getElementById("updateBar").hidden = false));
  await shot(p, "update");
  await p.evaluate(() => (document.getElementById("updateBar").hidden = true));

  await p.click("#theme");
  await shot(p, "dark-mode");
  await p.click("#theme");
  await p.close();

  p = await start();
  await openSample(p);
  await p.click("#forms");
  await p.click("#newText");
  const box = await p.locator("#sheet").boundingBox();
  await p.mouse.click(box.x + 100, box.y + box.width * 0.45);
  await p.waitForSelector("#fieldDialog[open]");
  await shot(p, "forms");
  await p.click("#cancelField");
  await p.click("#finishForms");
  await p.click("#link");
  await p.mouse.click(box.x + 100, box.y + box.width * 0.45);
  await p.waitForSelector("#linkDialog[open]");
  await p.fill("#linkTarget", "example.com");
  await shot(p, "link");
  await p.close();

  p = await start();
  await p.setInputFiles("#files", {
    ...file,
    name: "protected.pdf",
    buffer: await encrypt(bytes),
  });
  await p.waitForSelector("#passwordDialog[open]");
  await shot(p, "password");
  await p.close();

  p = await start({
    viewport: { width: 390, height: 780 },
    isMobile: true,
    hasTouch: true,
  });
  await openSample(p);
  await p.tap("#allTools");
  await shot(p, "mobile");
  console.log("Screenshots saved in docs/images");
} finally {
  await browser.close();
}
