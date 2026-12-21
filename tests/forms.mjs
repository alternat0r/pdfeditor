import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ offline: true });
  p.setDefaultTimeout(6000);
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await p.goto(pathToFileURL("dist/index.html").href);
  const doc = await PDFDocument.create(),
    first = doc.addPage([600, 800]),
    second = doc.addPage([600, 800]),
    form = doc.getForm();
  const old = form.createTextField("Name");
  old.addToPage(first, { x: 40, y: 720, width: 200, height: 24 });
  old.setText("Old value");
  const radio = form.createRadioGroup("Priority");
  radio.addOptionToPage("Normal", second, {
    x: 50,
    y: 720,
    width: 18,
    height: 18,
  });
  radio.addOptionToPage("High", second, {
    x: 100,
    y: 720,
    width: 18,
    height: 18,
  });
  radio.select("Normal");
  const open = async (name, bytes) => {
    await p.setInputFiles("#files", {
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(bytes),
    });
    await p.locator(".doc-tab").filter({ hasText: name }).waitFor();
    await p.waitForSelector("#sheet");
  };
  const download = async (id = "#save", hidden) => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      hidden ? p.dispatchEvent(id, "click") : p.click(id),
    ]);
    return fs.readFileSync(await d.path());
  };
  await open("intake.pdf", await doc.save());
  const original = await PDFDocument.load(await download());
  assert.equal(
    original.getForm().getFields().length,
    2,
    "export must preserve the AcroForm catalog",
  );
  await p.click("#forms");
  const field = (name) =>
    p.locator(`.fieldTarget[data-name="${name}"]`).first();
  const apply = async () => {
    await p.click("#applyField");
    await p.waitForSelector("#fieldDialog", { state: "hidden" });
    await p.waitForSelector("#sheet");
  };
  await field("Name").click();
  assert.equal(await p.inputValue("#fieldValue"), "Old value");
  await p.fill("#fieldValue", "Amina");
  await p.fill("#fieldName", "Full name");
  await p.check("#fieldRequired");
  await apply();
  await field("Full name").waitFor();
  await p.click("#undo");
  await field("Name").waitFor();
  await p.click("#redo");
  await field("Full name").waitFor();
  const create = async (type, name, y) => {
    await p.click("#" + type);
    await p.click("#sheet", { position: { x: 100, y } });
    await p.fill("#fieldName", name);
  };
  await create("newText", "Address", 220);
  await p.fill("#fieldValue", "Main Street");
  await apply();
  await create("newCheck", "Consent", 320);
  await p.check("#fieldChecked");
  await apply();
  await create("newChoice", "City", 420);
  await p.fill("#fieldOptions", "London\nParis");
  await p.selectOption("#fieldChoice", { label: "Paris" });
  await apply();
  await p.click("#formText");
  await p.click("#sheet", { position: { x: 400, y: 235 } });
  await p.fill("#inlineText", "Office");
  await p.press("#inlineText", "Enter");
  await p.click("#tick");
  await p.click("#sheet", { position: { x: 410, y: 320 } });
  await p.waitForSelector("#sheet");
  await p.selectOption("#pages", "1");
  await p.click("#editFields");
  await field("Priority").click();
  await p.selectOption("#fieldChoice", { label: "High" });
  await apply();
  const bytes = await download(),
    result = await PDFDocument.load(bytes),
    f = result.getForm();
  assert.equal(f.getTextField("Full name").getText(), "Amina");
  assert(f.getTextField("Full name").isRequired());
  assert.equal(f.getTextField("Address").getText(), "Main Street");
  assert(f.getCheckBox("Consent").isChecked());
  assert.deepEqual(f.getDropdown("City").getSelected(), ["Paris"]);
  assert.equal(f.getRadioGroup("Priority").getSelected(), "High");
  await p.click("#finishForms");
  const split = await PDFDocument.load(await download("#split", true));
  assert.deepEqual(
    split
      .getForm()
      .getFields()
      .map((x) => x.getName()),
    ["Priority"],
  );
  await open("reopened.pdf", bytes);
  await p.click("#forms");
  await field("Address").click();
  await p.click("#deleteField");
  await p.waitForSelector("#fieldDialog", { state: "hidden" });
  await p.waitForSelector("#sheet");
  const final = await PDFDocument.load(await download());
  assert(!final.getForm().getFieldMaybe("Address"));
  assert.equal(final.getForm().getFields().length, 4);
  const plain = await PDFDocument.create();
  plain.addPage([500, 700]);
  await open("plain.pdf", await plain.save());
  await p.click("#forms");
  await p.click("#newText");
  const box = await p.locator("#sheet").boundingBox();
  await p.mouse.move(box.x + 90, box.y + 100);
  await p.mouse.down();
  await p.mouse.move(box.x + 390, box.y + 155, { steps: 4 });
  await p.mouse.up();
  await p.fill("#fieldName", "Author");
  await p.fill("#fieldValue", "Jo");
  await apply();
  const author = await field("Author").boundingBox();
  assert(Math.abs(author.width - 300) < 2 && Math.abs(author.height - 55) < 2);
  await p.click("#finishForms");
  await p.click("#rotate");
  await p.click("#forms");
  await field("Author").click();
  await p.fill("#fieldValue", "Lee");
  await apply();
  const savedPlain = await download();
  const updated = await PDFDocument.load(savedPlain);
  assert.equal(updated.getForm().getTextField("Author").getText(), "Lee");
  await p.setInputFiles("#appendFiles", {
    name: "duplicate.pdf",
    mimeType: "application/pdf",
    buffer: savedPlain,
  });
  await p.waitForFunction(
    () => document.getElementById("pages").options.length === 2,
  );
  const merged = await PDFDocument.load(await download());
  assert.deepEqual(
    merged
      .getForm()
      .getFields()
      .map((x) => x.getName()),
    ["Author", "Author_2"],
  );
  console.log(
    "Offline form creation, editing, undo/redo, export, extraction, reopen, deletion, rotation and merge passed",
  );
} finally {
  await browser.close();
}
