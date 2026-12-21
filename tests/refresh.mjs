import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ offline: true });
  p.setDefaultTimeout(5000);
  const warnings = [];
  p.on("dialog", async (d) => {
    warnings.push(d.type());
    await d.dismiss();
  });
  await p.goto(pathToFileURL("dist/index.html").href);
  const doc = await PDFDocument.create();
  doc.addPage().drawText("Original", { x: 50, y: 750 });
  const file = {
    name: "one.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
  await p.setInputFiles("#files", [file, { ...file, name: "two.pdf" }]);
  await p.waitForSelector("#sheet");
  await p.keyboard.press("F5");
  await p.waitForSelector("#refreshDialog[open]");
  assert.equal(await p.evaluate(() => document.activeElement.id), "stay");
  await p.keyboard.press("Escape");
  await p.click("#rotate");
  await p.locator(".doc-tab").last().click();
  await p.waitForSelector("#sheet");
  await p.click("#sheet", { position: { x: 140, y: 220 } });
  await p.fill("#inlineText", "draft");
  await p.keyboard.press("Control+r");
  await p.waitForSelector("#refreshDialog[open]");
  const message = await p.innerText("#refreshDialog");
  assert(message.includes("one.pdf") && message.includes("two.pdf"));
  await p.click("#stay");
  assert.equal(await p.inputValue("#inlineText"), "draft");
  await p.press("#inlineText", "Escape");
  await p.click("[data-mode=Edit]");
  await p.click(".pdf-run");
  await p.fill("#editExisting", "pending");
  await p.keyboard.press("Meta+r");
  await p.click("#stay");
  assert.equal(await p.inputValue("#editExisting"), "pending");
  await p.press("#editExisting", "Escape");
  const cdp = await p.context().newCDPSession(p);
  await Promise.all([p.waitForEvent("dialog"), cdp.send("Page.reload")]);
  assert.deepEqual(warnings, ["beforeunload"]);
  assert.equal(await p.locator(".doc-tab").count(), 2);
  await p.waitForSelector("#toast:not([hidden])");
  assert.match(await p.innerText("#toast"), /Not saved yet: .*one\.pdf/);
  await p.keyboard.press("Control+Shift+r");
  await Promise.all([p.waitForEvent("load"), p.click("#refreshNow")]);
  await p.waitForSelector("#welcome");
  assert.deepEqual(warnings, ["beforeunload"]);
  console.log(
    "Refresh confirmation, draft preservation, native fallback and confirmed reload passed",
  );
} finally {
  await b.close();
}
