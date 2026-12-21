import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ offline: true });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await p.goto(pathToFileURL("dist/index.html").href);
  const doc = await PDFDocument.create();
  for (let i = 1; i <= 8; i++)
    doc.addPage().drawText("Section " + i, { x: 50, y: 700 });
  const printed = await browser.newPage();
  await printed.setContent(
    Array.from(
      { length: 8 },
      (_, i) =>
        `<div style="break-after:page;font:28px Arial;color:#067">Section ${i + 1}</div>`,
    ).join(""),
  );
  for (const [name, buffer] of [
    ["simple.pdf", Buffer.from(await doc.save())],
    ["print.pdf", await printed.pdf()],
  ]) {
    await p.setInputFiles("#files", {
      name,
      mimeType: "application/pdf",
      buffer,
    });
    await p.locator(".doc-tab").filter({ hasText: name }).waitFor();
    await p.selectOption("#pages", "2");
    await p.click("[data-mode=Edit]");
    await p.locator(".pdf-run").first().click();
    await p.fill("#editExisting", "Section 2");
    await p.click(
      name === "print.pdf" ? ".fallback" : ".run-editor [type=submit]",
    );
    await p.waitForSelector('.edited .doc-tab:has-text("' + name + '")');
    for (const n of [2, 3, 7, 0, 1, 4, 5, 6, 2]) {
      await p.selectOption("#pages", String(n));
      await p.waitForFunction(
        () =>
          document.querySelector(".pdf-run") ||
          document
            .querySelector("#msg")
            .textContent.includes("Unable to render"),
      );
      assert.notEqual(await p.innerText("#msg"), "Unable to render this page.");
      assert.equal(
        (await p.locator(".pdf-run").allTextContents())
          .join("")
          .replaceAll(" ", ""),
        "Section" + (n === 2 ? 2 : n + 1),
      );
    }
    await p.click("#overview");
    await p.waitForFunction(
      () => document.querySelectorAll(".preview canvas").length === 5,
    );
    await p.click("#nextGroup");
    await p.waitForFunction(
      () => document.querySelectorAll(".preview canvas").length === 3,
    );
    await p.locator(".thumb").last().click();
    await p.waitForSelector(".thumb[aria-current=page] canvas");
    await p.waitForSelector("#sheet");
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#save"),
    ]);
    const bufferOut = fs.readFileSync(await download.path());
    assert.equal((await PDFDocument.load(bufferOut)).getPageCount(), 8);
    await p.setInputFiles("#files", {
      name: "saved-" + name,
      mimeType: "application/pdf",
      buffer: bufferOut,
    });
    await p
      .locator(".doc-tab")
      .filter({ hasText: "saved-" + name })
      .waitFor();
    await p.selectOption("#pages", "7");
    await p.click("[data-mode=Edit]");
    await p.waitForSelector(".pdf-run");
    assert.equal(
      (await p.locator(".pdf-run").allTextContents())
        .join("")
        .replaceAll(" ", ""),
      "Section8",
    );
    assert.deepEqual(errors, []);
    console.log(
      name,
      "all pages render after middle-page edit; previews, export and reopen passed",
    );
  }
} finally {
  await browser.close();
}
