import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1100, height: 700 },
  });
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(pathToFileURL("dist/index.html").href);
  const make = async (count, width) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < count; i++) doc.addPage([width, 400]);
    return Buffer.from(await doc.save());
  };
  const file = async (name, count, width) => ({
    name,
    mimeType: "application/pdf",
    buffer: await make(count, width),
  });
  const titles = () => p.locator(".doc-tab").allTextContents();
  const rightClick = (name) =>
    p.locator(".document", { hasText: name }).click({ button: "right" });
  const choose = (text) =>
    p
      .locator("#tabMenu button", {
        hasText: text === "Close all" ? /^Close all$/ : text,
      })
      .click();

  // Five tabs, opened one at a time.
  for (const n of ["a", "b", "c", "d", "e"]) {
    await p.setInputFiles("#files", await file(`${n}.pdf`, 2, 300));
    await p.waitForSelector(`.doc-tab:has-text("${n}.pdf")`);
  }
  assert.deepEqual(await titles(), [
    "a.pdf",
    "b.pdf",
    "c.pdf",
    "d.pdf",
    "e.pdf",
  ]);

  // Close this only.
  await rightClick("b.pdf");
  assert(
    await p
      .locator("#tabMenu button", { hasText: "Close this only" })
      .isEnabled(),
  );
  await choose("Close this only");
  assert.deepEqual(await titles(), ["a.pdf", "c.pdf", "d.pdf", "e.pdf"]);

  // Close tabs to the right of c.
  await rightClick("c.pdf");
  await choose("Close tabs to the right");
  assert.deepEqual(await titles(), ["a.pdf", "c.pdf"]);

  // The last tab has nothing to its right, and nothing else to close.
  await rightClick("c.pdf");
  assert(
    await p
      .locator("#tabMenu button", { hasText: "Close tabs to the right" })
      .isDisabled(),
  );
  await p.keyboard.press("Escape");

  // Close all but this keeps the chosen tab and shows it.
  await p.setInputFiles("#files", await file("d.pdf", 1, 300));
  await p.waitForSelector('.doc-tab:has-text("d.pdf")');
  await rightClick("c.pdf");
  await choose("Close all but this");
  assert.deepEqual(await titles(), ["c.pdf"]);
  await rightClick("c.pdf");
  assert(
    await p
      .locator("#tabMenu button", { hasText: "Close all but this" })
      .isDisabled(),
  );
  await p.keyboard.press("Escape");

  // Unsaved changes are asked about once for the whole group.
  await p.setInputFiles("#files", await file("x.pdf", 1, 300));
  await p.waitForSelector('.doc-tab:has-text("x.pdf")');
  await p.setInputFiles("#files", await file("y.pdf", 1, 300));
  await p.waitForSelector('.doc-tab:has-text("y.pdf")');
  await p.click("#rotate");
  await p.waitForSelector(".document.edited");
  await rightClick("c.pdf");
  await choose("Close all");
  await p.waitForSelector("#closeDialog[open]");
  assert.match(await p.textContent("#closeMessage"), /y\.pdf/);
  await p.click("#keepTab");
  assert.equal((await titles()).length, 3);
  await rightClick("c.pdf");
  await choose("Close all");
  await p.click("#discardTab");
  await p.waitForSelector("#welcome:not([hidden])");
  assert.equal((await titles()).length, 0);

  // Compare two, then three, documents.
  await p.setInputFiles("#files", await file("one.pdf", 3, 300));
  await p.waitForSelector('.doc-tab:has-text("one.pdf")');
  await p.click('#menubar > button:has-text("View")');
  await p
    .locator("#menuView button", { hasText: "Compare side by side" })
    .click();
  await p.waitForSelector("#compareDialog[open]");
  assert(await p.locator("#cmpHint").isVisible());
  await p.setInputFiles("#cmpFiles", [
    await file("two.pdf", 2, 420),
    await file("three.pdf", 4, 500),
  ]);
  await p.waitForFunction(
    () => document.querySelectorAll(".cmpCol").length === 3,
  );
  assert.equal(await p.inputValue("#cmpCount"), "3");
  assert(await p.locator("#cmpHint").isHidden());
  await p.waitForFunction(
    () => document.querySelectorAll(".cmpPage canvas").length >= 3,
  );
  const names = await p.$$eval(".cmpCol select", (s) =>
    s.map((x) => x.selectedOptions[0].textContent),
  );
  assert.equal(new Set(names).size, 3);
  assert(
    names.includes("one.pdf") &&
      names.includes("two.pdf") &&
      names.includes("three.pdf"),
  );
  const cols = await p.$$eval(".cmpCol", (c) =>
    c.map((x) => Math.round(x.getBoundingClientRect().width)),
  );
  assert(
    cols.every((w) => w > 250),
    cols.join(),
  );
  // Switch down to two columns, and pick a document for the second.
  await p.selectOption("#cmpCount", "2");
  assert.equal(await p.locator(".cmpCol").count(), 2);
  await p.selectOption(".cmpCol:nth-child(2) select", { label: "three.pdf" });
  await p.waitForFunction(
    () => document.querySelectorAll(".cmpCol:nth-child(2) canvas").length >= 1,
  );
  // Scrolling one column moves the other one.
  const tall = await p.$$eval(".cmpScroll", (s) =>
    s.map((x) => x.scrollHeight - x.clientHeight),
  );
  if (tall[1] > 20) {
    await p.$eval(".cmpScroll:nth-of-type(1)", () => {});
    await p.evaluate(() => {
      const s = document.querySelectorAll(".cmpScroll");
      s[1].scrollTop = (s[1].scrollHeight - s[1].clientHeight) / 2;
    });
    await p.waitForFunction(
      () =>
        document.querySelectorAll(".cmpScroll")[0].scrollTop > 0 ||
        document.querySelectorAll(".cmpScroll")[0].scrollHeight <=
          document.querySelectorAll(".cmpScroll")[0].clientHeight,
    );
  }
  await p.keyboard.press("Escape");
  await p.waitForSelector("#compareDialog:not([open])", { state: "attached" });

  // Comparing from the tab menu.
  await rightClick("one.pdf");
  await choose("Compare side by side");
  await p.waitForSelector("#compareDialog[open]");
  assert.equal(await p.locator(".cmpCol").count(), 3);
  await p.click("#cmpClose");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
