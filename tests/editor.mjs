import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const preview = path.join(os.tmpdir(), "pdfeditor-preview.png");
assert(fs.existsSync("dist/index.html"), "missing portable editor");
const b = await chromium.launch({ channel: "chrome" });
try {
  const offline = await b.newContext({ offline: true });
  const p = await offline.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", console.error);
  p.on("dialog", (d) => d.dismiss());
  const requests = [];
  p.on("request", (r) => {
    if (/^http/.test(r.url())) requests.push(r.url());
  });
  await p.goto(pathToFileURL("dist/index.html").href);
  assert.equal(await p.title(), "pdfeditor");
  assert.equal(
    await p.locator("#offline").getAttribute("download"),
    "pdfeditor.html",
  );
  await p.emulateMedia({ colorScheme: "light" });
  await p.reload();
  assert.equal(
    await p
      .locator(
        "button:not(:has(svg)), label[for]:not(:has(svg)), a:not(:has(svg))",
      )
      .count(),
    0,
  );
  await p.click("#theme");
  await p.reload();
  assert.equal(
    await p.evaluate(() => getComputedStyle(document.body).colorScheme),
    "dark",
  );
  await p.setViewportSize({ width: 360, height: 780 });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.setViewportSize({ width: 1280, height: 800 });
  const doc = await PDFDocument.create();
  doc.addPage([400, 500]).drawText("Original", { x: 20, y: 440 });
  const file = {
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
  await p.setInputFiles("#files", [file, { ...file, name: "second.pdf" }]);
  await p.waitForSelector("#sheet");
  const fitted = () =>
    p.evaluate(
      () =>
        document.querySelector("#stage").clientWidth -
        document.querySelector("#sheet").offsetWidth,
    );
  assert.equal(await fitted(), 32);
  await p.setViewportSize({ width: 1600, height: 800 });
  assert.equal(await fitted(), 32);
  await p.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await p.locator(".doc-tab").count(), 2);
  await p.hover("#rotate");
  await p.waitForSelector("[role=tooltip]");
  assert.match(await p.innerText("[role=tooltip]"), /Rotate/);
  await p.keyboard.press("Escape");
  assert(await p.isHidden("[role=tooltip]"));
  await p.hover(".close-tab");
  await p.waitForSelector("[role=tooltip]");
  assert.match(await p.innerText("[role=tooltip]"), /Close test.pdf/);
  await p.click("#rotate");
  assert(
    await p.evaluate(
      () =>
        document.querySelector("#editor").getBoundingClientRect().bottom < 115,
    ),
  );
  await p.waitForSelector("#sheet");
  await p.fill("#zoom", "137");
  await p.press("#zoom", "Enter");
  await p.waitForFunction(
    () => document.querySelector("#sheet")?.offsetWidth === 685,
  );
  await p.click("#zoomIn");
  assert.equal(await p.inputValue("#zoom"), "147%");
  await p.click("#zoomOut");
  assert.equal(await p.inputValue("#zoom"), "137%");
  await p.locator(".doc-tab").nth(1).click();
  assert(await p.isDisabled("#undo"));
  assert.equal(await p.inputValue("#zoom"), "Fit");
  await p.locator(".close-tab").first().click();
  await p.waitForSelector("#closeDialog[open]");
  await p.click("#keepTab");
  assert.equal(await p.locator(".doc-tab").count(), 2);
  await p.locator(".doc-tab").first().click();
  assert.equal(await p.inputValue("#zoom"), "137%");
  await p.click("#undo");
  await p.locator(".close-tab").nth(1).click();
  assert.equal(await p.locator(".doc-tab").count(), 1);
  await p.click("#fit");
  await p.setInputFiles("#appendFiles", file);
  await p.waitForSelector('#pages option[value="1"]', { state: "attached" });
  await p.selectOption("#pages", "0");
  await p.click("#undo");
  assert(await p.isDisabled("#undo"));
  await p.click("#redo");
  await p.selectOption("#pages", "0");
  await p.waitForSelector("#sheet");
  await p.click("#sheet", { position: { x: 90, y: 280 } });
  assert.equal(await p.evaluate(() => document.activeElement.id), "inlineText");
  await p.keyboard.type("Cancel");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("#inlineText").count(), 0);
  await p.click("#sheet", { position: { x: 90, y: 280 } });
  await p.keyboard.type("Reviewed");
  assert.equal(await p.inputValue("#color"), "#000000");
  assert.equal(
    await p.locator("#inlineText").evaluate((el) => getComputedStyle(el).color),
    "rgb(0, 0, 0)",
  );
  const grip = await p.locator("#moveDraft").boundingBox();
  await p.mouse.move(grip.x + 10, grip.y + 10);
  await p.mouse.down();
  await p.mouse.move(grip.x + 110, grip.y + 10);
  await p.mouse.up();
  assert.equal(await p.evaluate(() => document.activeElement.id), "inlineText");
  await p.keyboard.press("Enter");
  const ink = () =>
    p.evaluate(() => {
      const c = document.querySelector("#sheet"),
        s = c.width / c.offsetWidth;
      return [190, 490].map((x) =>
        c
          .getContext("2d")
          .getImageData(x * s, 240 * s, 90 * s, 44 * s)
          .data.some((v, i) => i % 4 === 0 && v < 30),
      );
    });
  assert.deepEqual(await ink(), [true, false]);
  const bounds = await p.locator("#sheet").boundingBox();
  await p.mouse.move(bounds.x + 210, bounds.y + 260);
  await p.mouse.down();
  await p.mouse.move(bounds.x + 510, bounds.y + 260, { steps: 4 });
  await p.mouse.up();
  await p.waitForSelector("#sheet");
  assert.deepEqual(await ink(), [false, true]);
  await p.click("#undo");
  await p.waitForSelector("#sheet");
  assert.deepEqual(await ink(), [true, false]);
  await p.click("#redo");
  await p.waitForSelector("#sheet");
  assert.deepEqual(await ink(), [false, true]);
  assert(await p.isEnabled("#undo"));
  const clickText = () => p.click("#sheet", { position: { x: 510, y: 260 } });
  await clickText();
  assert.equal(await p.inputValue("#inlineText"), "Reviewed");
  await p.fill("#inlineText", "Revised");
  await p.press("#inlineText", "Enter");
  await clickText();
  assert.equal(await p.inputValue("#inlineText"), "Revised");
  await p.click("#deleteDraft");
  assert.deepEqual(await ink(), [false, false]);
  await p.click("#undo");
  await p.waitForSelector("#sheet");
  assert.deepEqual(await ink(), [false, true]);
  await p.click("#sheet", { position: { x: 90, y: 360 } });
  await p.keyboard.type("Approved");
  for (const id of ["rotate", "right", "remove", "undo", "redo", "undo"])
    await p.dispatchEvent("#" + id, "click");
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#save")]);
  const data = fs.readFileSync(await d.path());
  const out = await PDFDocument.load(data);
  assert.deepEqual(
    out.getPages().map((x) => x.getRotation().angle),
    [0, 90],
  );
  assert.deepEqual(requests, []);
  console.log("Offline export passed", data.length);
  await p.setInputFiles("#appendFiles", { ...file, buffer: data });
  await p.selectOption("#pages", "3");
  await p.waitForFunction(
    () =>
      document.querySelector("#sheet")?.width >
      document.querySelector("#sheet")?.height,
  );
  await p.locator("#sheet").screenshot({ path: preview });
  for (const tool of ["Pen", "Highlight", "Image"]) {
    if (tool === "Image") await p.setInputFiles("#image", preview);
    else await p.click(`[data-mode=${tool}]`);
    if (tool === "Image")
      await p.waitForSelector("text=Drag a box to place your image");
    const box = await p.locator("#sheet").boundingBox();
    await p.mouse.move(box.x + 100, box.y + 80);
    await p.mouse.down();
    await p.mouse.move(box.x + 240, box.y + 140, { steps: 8 });
    await p.mouse.up();
  }
  // A placed picture shows corner handles that resize it, keeping its shape.
  const frame = async () => {
    await p.waitForSelector("#sheet");
    await p.waitForTimeout(400);
    return p.evaluate(() => {
      const c = document.querySelector("#sheet"),
        d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data,
        k = c.getBoundingClientRect().width / c.width;
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1,
        y1 = -1;
      for (let i = 0; i < d.length; i += 4)
        if (d[i] < 40 && d[i + 1] > 110 && d[i + 1] < 155 && d[i + 2] > 235) {
          const x = (i / 4) % c.width,
            y = Math.floor(i / 4 / c.width);
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      return { x0: x0 * k, y0: y0 * k, x1: x1 * k, y1: y1 * k };
    });
  };
  const before = await frame();
  assert(before.x1 > before.x0, "handles are drawn");
  // Each corner handle shows its own resize cursor.
  const at0 = await p.locator("#sheet").boundingBox();
  for (const [x, y, cursor] of [
    [before.x0 + 4, before.y0 + 4, "nwse-resize"],
    [before.x1 - 4, before.y0 + 4, "nesw-resize"],
    [before.x0 + 4, before.y1 - 4, "nesw-resize"],
    [before.x1 - 4, before.y1 - 4, "nwse-resize"],
  ]) {
    await p.mouse.move(at0.x + x, at0.y + y, { steps: 3 });
    assert.equal(
      await p.evaluate(() => document.querySelector("#sheet").style.cursor),
      cursor,
    );
  }
  await p.mouse.move(at0.x + 2, at0.y + 2, { steps: 3 });
  assert.equal(
    await p.evaluate(() => document.querySelector("#sheet").style.cursor),
    "",
  );
  const sheet = await p.locator("#sheet").boundingBox();
  await p.mouse.move(sheet.x + before.x1 - 3, sheet.y + before.y1 - 3);
  await p.mouse.down();
  await p.mouse.move(sheet.x + before.x1 + 47, sheet.y + before.y1 + 47, {
    steps: 6,
  });
  await p.mouse.up();
  const after = await frame();
  const w0 = before.x1 - before.x0,
    h0 = before.y1 - before.y0;
  const w1 = after.x1 - after.x0,
    h1 = after.y1 - after.y0;
  assert(w1 > w0 + 20, `wider ${w0} -> ${w1}`);
  assert(Math.abs(w1 / h1 - w0 / h0) < 0.08, "shape kept");
  assert(Math.abs(after.x0 - before.x0) < 3, "opposite corner stays");
  // Editing keeps the page where it was scrolled.
  const scrolled = await p.evaluate(() => {
    const stage = document.querySelector("#stage");
    stage.scrollTop = 60;
    return stage.scrollTop;
  });
  assert(scrolled > 20, "the page can be scrolled in this test");
  {
    const here = await frame(),
      box2 = await p.locator("#sheet").boundingBox();
    const x = box2.x + (here.x0 + here.x1) / 2,
      y = box2.y + (here.y0 + here.y1) / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 30, y + 10, { steps: 5 });
    await p.mouse.up();
    await p.waitForTimeout(500);
    assert(
      (await p.evaluate(() => document.querySelector("#stage").scrollTop)) >
        scrolled - 5,
      "page jumped to the top after moving the picture",
    );
  }
  // Delete removes the selected picture, and undo brings it back.
  const marksOn = () =>
    p.evaluate(() => document.querySelector("#sheet") !== null);
  await p.keyboard.press("Delete");
  await p.waitForTimeout(500);
  const gone = await frame();
  assert(gone.x1 < 0, "handles remain after Delete");
  await p.click("#undo");
  await p.waitForTimeout(500);
  assert(await marksOn());
  for (const kind of ["Signature", "Image"]) {
    await p.click("#recent" + kind);
    await p.click("#quickAsset .place");
    assert(
      await p
        .locator("#insert")
        .evaluate((b) => b.classList.contains("active")),
    );
  }
  await p.click("#reuse");
  assert.equal(await p.locator("#recent .asset").count(), 2);
  await p.locator("#recent .store").first().click();
  await p.waitForSelector("#saved .asset");
  await p.locator("#recent .store").last().click();
  await p.waitForFunction(
    () => document.querySelectorAll("#saved .asset").length === 2,
  );
  await p.click("#closeLibrary");
  await p.setInputFiles("#files", { ...file, name: "another.pdf" });
  await p.waitForSelector('.doc-tab:has-text("another.pdf")');
  await p.click("#reuse");
  await p.locator("#recent .place").first().click();
  await p.click("#sheet", { position: { x: 100, y: 120 } });
  assert(await p.isEnabled("#undo"));
  const [single] = await Promise.all([
    p.waitForEvent("download"),
    p.dispatchEvent("#split", "click"),
  ]);
  assert.equal(
    (
      await PDFDocument.load(fs.readFileSync(await single.path()))
    ).getPageCount(),
    1,
  );
  const fresh = await p.context().newPage();
  fresh.setDefaultTimeout(5000);
  await fresh.goto(pathToFileURL("dist/index.html").href);
  await fresh.setInputFiles("#files", file);
  await fresh.click("#reuse");
  for (const kind of ["Signature", "Image"]) {
    await fresh
      .locator("#saved .asset")
      .filter({ hasText: kind })
      .locator(".place")
      .first()
      .click();
    await fresh.click("#sheet", {
      position: { x: 120, y: kind === "Signature" ? 150 : 320 },
    });
    await fresh.click("#reuse");
    await fresh
      .locator("#saved .asset")
      .filter({ hasText: kind })
      .locator(".forget")
      .first()
      .click();
  }
  await fresh.waitForFunction(() => !document.querySelector("#saved .asset"));
  const home = await offline.newPage();
  home.setDefaultTimeout(5000);
  await home.goto(pathToFileURL("dist/index.html").href);
  await home.waitForSelector("#remember:enabled");
  assert.equal(await home.locator(".reopen").count(), 0);
  await home.check("#remember");
  await home.setInputFiles("#files", file);
  await home.waitForSelector("#sheet");
  await home.click(".close-tab");
  await home.waitForSelector(".reopen");
  await home.reload();
  await home.click(".reopen");
  await home.waitForSelector("#sheet");
  await home.click(".close-tab");
  await home.click("#clearRecent");
  await home.waitForSelector("#historyInfo:not([data-saving])");
  await home.reload();
  await home.waitForSelector("#remember:enabled");
  assert.equal(await home.locator(".reopen").count(), 0);
  await home.check("#remember");
  await home.setInputFiles(
    "#files",
    Array.from({ length: 22 }, (_, i) => ({
      ...file,
      name: `recent-${i + 1}.pdf`,
    })),
  );
  await home.waitForSelector("#sheet");
  assert.equal(await home.locator(".reopen").count(), 20);
  assert.match(
    await home.locator(".reopen").first().innerText(),
    /recent-22\.pdf/,
  );
  await home.waitForSelector("#historyInfo:not([data-saving])", {
    state: "attached",
  });
  await home.reload();
  await home.waitForSelector("#remember:enabled");
  assert.equal(await home.locator(".reopen").count(), 20);
  await home.click("#clearRecent");
  await home.waitForSelector("#historyInfo:not([data-saving])");
  console.log("Offline signature and image reuse passed");
  const direct = await offline.newPage();
  direct.setDefaultTimeout(6000);
  direct.on("pageerror", console.error);
  await direct.goto(pathToFileURL("dist/index.html").href);
  const nativeDoc = await PDFDocument.create(),
    nativePage = nativeDoc.addPage([500, 640]);
  nativePage.drawText("Invoice 123", { x: 40, y: 560, size: 20 });
  nativePage.drawText("Keep this line", { x: 40, y: 500, size: 18 });
  await direct.setInputFiles("#files", {
    ...file,
    buffer: Buffer.from(await nativeDoc.save()),
  });
  await direct.click("[data-mode=Edit]");
  const target = direct.locator(".pdf-run").filter({ hasText: "Invoice 123" });
  await target.click();
  assert.equal(await direct.inputValue("#editExisting"), "Invoice 123");
  await direct.fill("#editExisting", "Cancel me");
  await direct.press("#editExisting", "Escape");
  await target.click();
  assert.equal(await direct.inputValue("#editExisting"), "Invoice 123");
  await direct.fill("#editExisting", "Invoice 456");
  await direct.press("#editExisting", "Enter");
  await direct.waitForSelector('.pdf-run:has-text("Invoice 456")');
  await direct.click("#undo");
  await target.waitFor();
  await direct.click("#redo");
  await direct.waitForSelector('.pdf-run:has-text("Invoice 456")');
  const [nativeSave] = await Promise.all([
    direct.waitForEvent("download"),
    direct.click("#save"),
  ]);
  const nativeBytes = fs.readFileSync(await nativeSave.path());
  const nativeResult = await PDFDocument.load(nativeBytes);
  assert.equal(
    nativeResult.context
      .enumerateIndirectObjects()
      .filter(([, obj]) => obj.dict?.toString().includes("/Subtype /Image"))
      .length,
    0,
  );
  await direct.setInputFiles("#files", {
    ...file,
    name: "reopen.pdf",
    buffer: nativeBytes,
  });
  await direct.waitForSelector('.doc-tab:has-text("reopen.pdf")');
  await direct.click("[data-mode=Edit]");
  await direct.waitForSelector('.pdf-run:has-text("Invoice 456")');
  assert.equal(await target.count(), 0);
  await direct.dispatchEvent("#find", "click");
  for (const [phrase, count] of [
    ["Invoice 123", 0],
    ["Invoice 456", 1],
    ["Keep this line", 1],
  ]) {
    await direct.fill("#query", phrase);
    await direct.click("#search");
    await direct.waitForFunction(
      (n) =>
        document
          .getElementById("matchStatus")
          .textContent.startsWith(n + " matches"),
      count,
    );
  }
  await direct.click("#closeFind");
  await direct.locator('.pdf-run:has-text("Keep this line")').click();
  await direct.fill("#editExisting", "");
  await direct.press("#editExisting", "Enter");
  await direct.waitForFunction(
    () => document.querySelectorAll(".pdf-run").length === 1,
  );
  console.log("Native text edit, undo, redo, save, reopen and deletion passed");
  const printed = await offline.newPage();
  await printed.setContent('<p style="font:24px Arial">Sample</p>');
  await direct.setInputFiles("#files", {
    ...file,
    name: "printed.pdf",
    buffer: await printed.pdf(),
  });
  await direct.waitForSelector('.doc-tab:has-text("printed.pdf")');
  await direct.click("[data-mode=Edit]");
  await direct.locator('.pdf-run:has-text("Sample")').first().click();
  await direct.fill("#editExisting", "Updated");
  await direct.click(".fallback");
  await direct.waitForSelector('.pdf-run:has-text("Updated")');
  console.log("Embedded font replacement using Helvetica passed");
  await direct.click("[data-mode=Text]");
  await direct.click("#sheet", { position: { x: 60, y: 240 } });
  await direct.fill("#inlineText", "Selectable");
  await direct.press("#inlineText", "Enter");
  const [textDownload] = await Promise.all([
    direct.waitForEvent("download"),
    direct.click("#save"),
  ]);
  await direct.setInputFiles("#files", {
    ...file,
    name: "added.pdf",
    buffer: fs.readFileSync(await textDownload.path()),
  });
  await direct.waitForSelector('.doc-tab:has-text("added.pdf")');
  await direct.click("[data-mode=Edit]");
  await direct.waitForSelector('.pdf-run:has-text("Selectable")');
  console.log("Added text exported as editable text");
  await fresh.click("#closeLibrary");
  await fresh.dispatchEvent("#blank", "click");
  await fresh.waitForFunction(
    () => document.querySelector("#pages").value === "1",
  );
  const drag = async (x, y, u, v) => {
    const box = await fresh.locator("#sheet").boundingBox();
    await fresh.mouse.move(box.x + x, box.y + y);
    await fresh.mouse.down();
    await fresh.mouse.move(box.x + u, box.y + v, { steps: 5 });
    await fresh.mouse.up();
  };
  const pixel = (x, y) =>
    fresh.evaluate(
      ([x, y]) => {
        const c = document.querySelector("#sheet");
        return Array.from(
          c
            .getContext("2d")
            .getImageData(
              (x * c.width) / c.offsetWidth,
              (y * c.height) / c.offsetHeight,
              1,
              1,
            ).data,
        );
      },
      [x, y],
    );
  for (const shape of ["Rectangle", "Ellipse", "Line", "Arrow"]) {
    await fresh.click("#shapes");
    await fresh.click(`[data-mode=${shape}]`);
    await drag(40, 70, 240, 170);
    await fresh.waitForSelector("#sheet");
    if (shape === "Rectangle") assert.notEqual((await pixel(100, 70))[0], 255);
  }
  await fresh.click("[data-mode=Note]");
  await fresh.click("#sheet", { position: { x: 110, y: 230 } });
  await fresh.fill("#inlineText", "Check this");
  await fresh.press("#inlineText", "Enter");
  assert.deepEqual((await pixel(112, 204)).slice(0, 3), [255, 241, 171]);
  await fresh.dispatchEvent("#find", "click");
  await fresh.fill("#query", "Check this");
  await fresh.click("#search");
  await fresh.fill("#replacement", "Approved note");
  await fresh.click("#replace");
  await fresh.waitForSelector("#finder", { state: "hidden" });
  const red = await fresh.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 20;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 20, 20);
    return c.toDataURL().split(",")[1];
  });
  await fresh.setInputFiles("#image", {
    name: "red.png",
    mimeType: "image/png",
    buffer: Buffer.from(red, "base64"),
  });
  await fresh.waitForSelector("#insert.active");
  await drag(60, 320, 140, 400);
  await fresh.waitForSelector("#sheet");
  await drag(90, 350, 290, 350);
  await fresh.waitForSelector("#sheet");
  assert.deepEqual(await pixel(90, 350), [255, 255, 255, 255]);
  assert.deepEqual(await pixel(290, 350), [255, 0, 0, 255]);
  await fresh.dispatchEvent("#find", "click");
  await fresh.fill("#query", "Original");
  await fresh.click("#search");
  await fresh.waitForSelector("#results option", { state: "attached" });
  await fresh.fill("#replacement", "Changed");
  await fresh.click("#replaceAll");
  await fresh.waitForSelector("#finder", { state: "hidden" });
  const [edited] = await Promise.all([
    fresh.waitForEvent("download"),
    fresh.click("#save"),
  ]);
  const exported = await PDFDocument.load(fs.readFileSync(await edited.path()));
  assert.equal(exported.getPageCount(), 2);
  const { decodePDFRawStream } = await import("pdf-lib");
  const stream = exported.getPage(0).node.Contents();
  const raw = stream.asArray
    ? stream.asArray().map((ref) => exported.context.lookup(ref))
    : [stream];
  const content = raw
    .map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString())
    .join("");
  assert(
    content.includes(Buffer.from("Changed").toString("hex").toUpperCase()),
  );
  assert(
    !content.includes(Buffer.from("Original").toString("hex").toUpperCase()),
  );
  await fresh.setInputFiles("#files", {
    ...file,
    name: "export.pdf",
    buffer: fs.readFileSync(await edited.path()),
  });
  await fresh.waitForSelector('.doc-tab:has-text("export.pdf")');
  await fresh.dispatchEvent("#find", "click");
  await fresh.fill("#query", "Changed");
  await fresh.click("#search");
  await fresh.waitForSelector("#results option", { state: "attached" });
  await fresh.click("#closeFind");
  await fresh.selectOption("#pages", "1");
  await fresh.waitForSelector("#sheet");
  assert.deepEqual(await pixel(290, 350), [255, 0, 0, 255]);
  console.log(
    "Blank page, shapes, annotation, image movement and PDF text replacement passed",
  );
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    const js = req.url === "/pdfeditor/sw.js";
    res.setHeader("Content-Type", js ? "application/javascript" : "text/html");
    res.end(fs.readFileSync(js ? "dist/sw.js" : "dist/index.html"));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const web = await b.newPage();
    await web.goto(`http://127.0.0.1:${server.address().port}/pdfeditor/`);
    await web.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await web.context().setOffline(true);
    await web.reload();
    await web.setInputFiles("#files", file);
    await web.waitForSelector("#sheet");
    const multi = await PDFDocument.create();
    for (let i = 1; i <= 12; i++)
      multi.addPage([300, 400]).drawText("Page " + i, { x: 40, y: 300 });
    await web.setInputFiles("#files", {
      ...file,
      name: "book.pdf",
      buffer: Buffer.from(await multi.save()),
    });
    await web.waitForSelector('.doc-tab:nth-child(1):has-text("book.pdf")');
    assert.equal(await web.locator(".thumb").count(), 12);
    await web.waitForSelector(".thumb canvas");
    await web.locator(".thumb").last().click();
    assert.equal(await web.inputValue("#pages"), "11");
    await web.waitForSelector(".thumb[aria-current=page] canvas");
    await web.click("#togglePages");
    assert(await web.isHidden("#sidebar"));
    await web.click("#togglePages");
    await web.locator(".thumb").first().click();
    await web.click("#overview");
    await web.waitForFunction(
      () => document.querySelectorAll(".preview canvas").length === 5,
    );
    assert(await web.isDisabled("#prevGroup"));
    await web.click("#nextGroup");
    assert.equal(await web.locator(".preview").first().innerText(), "Page 6");
    await web.click("#nextGroup");
    assert.equal(await web.locator(".preview").count(), 2);
    assert(await web.isDisabled("#nextGroup"));
    await web.locator(".doc-tab").first().click();
    assert.equal(await web.locator(".thumb").count(), 1);
    await web.waitForSelector("#sheet");
    await web.locator(".doc-tab").last().click();
    await web.click("#prevGroup");
    await web.locator(".preview").last().click();
    await web.waitForSelector("#sheet");
    assert.equal(await web.inputValue("#pages"), "9");
    await web.locator(".close-tab").last().click();
    await web.locator(".close-tab").first().click();
    await web.waitForSelector("#welcome");
    console.log("Tab isolation and grouped previews passed");
    console.log("Single page and hosted offline reload passed");
  } finally {
    server.close();
  }
} finally {
  await b.close();
}
