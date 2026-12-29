import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createServer } from "node:http";
let release = 1;
const server = createServer((req, res) => {
  const name = req.url.slice("/pdfeditor/".length) || "index.html";
  if (!/^[\w.-]+$/.test(name) || !fs.existsSync("dist/" + name)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    name.endsWith(".png")
      ? "image/png"
      : name.endsWith(".webmanifest")
        ? "application/manifest+json"
        : name.endsWith(".js")
          ? "application/javascript"
          : "text/html",
  );
  res.setHeader("Cache-Control", "no-store");
  // Each release gives sw.js different bytes, as a real update does.
  res.end(
    fs.readFileSync("dist/" + name) +
      (name === "sw.js" ? `\n// release ${release}` : ""),
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const b = await chromium.launch({ channel: "chrome" });
try {
  const url = `http://127.0.0.1:${server.address().port}/pdfeditor/`;
  const p = await b.newPage();
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const controlled = async () => {
    await p.goto(url);
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await p.reload();
    await p.waitForFunction(() => navigator.serviceWorker.controller);
  };
  const publish = async () => {
    release++;
    await p.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
    });
  };
  await controlled();
  assert(await p.locator("#updateBar").isHidden());
  await p.evaluate(() =>
    navigator.serviceWorker.getRegistration().then((r) => r.update()),
  );
  assert(
    await p.locator("#updateBar").isHidden(),
    "Alert shown without an update",
  );
  assert(await p.locator("#updateTop").isHidden());

  await publish();
  await p.waitForSelector("#updateBar:not([hidden])");
  assert.match(await p.innerText("#updateBar"), /new version/i);
  assert(
    (await p.locator("#updateBar").boundingBox()).y <
      (await p.locator("header").boundingBox()).y,
    "The alert belongs above the navbar",
  );
  assert(await p.locator("#updateTop").isVisible());
  const top = await p.locator("#updateTop").boundingBox();
  assert(top.y < 80, "The button belongs in the top bar");
  await p.click("#updateLater");
  assert(await p.locator("#updateBar").isHidden());
  assert(
    await p.locator("#updateTop").isVisible(),
    "The button stays after Later",
  );

  // With a PDF open, Refresh asks first.
  await controlled();
  const doc = await PDFDocument.create();
  doc.addPage([400, 500]);
  await p.setInputFiles("#files", {
    name: "x.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await p.waitForSelector("#sheet");
  await publish();
  await p.waitForSelector("#updateBar:not([hidden])");
  await p.click("#updateNow");
  await p.waitForSelector("#refreshDialog[open]");
  await p.click("#stay");
  assert(await p.locator("#sheet").isVisible());

  // With nothing open, Refresh reloads straight away and the page is current.
  await controlled();
  await p.evaluate(() => (window.beforeReload = true));
  await publish();
  await p.waitForSelector("#updateBar:not([hidden])");
  await Promise.all([p.waitForEvent("load"), p.click("#updateNow")]);
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  // The new version has taken over, so nothing is left waiting.
  await p.waitForFunction(
    async () => !(await navigator.serviceWorker.getRegistration()).waiting,
  );
  assert.equal(await p.evaluate(() => window.beforeReload), undefined);
  await p.waitForSelector("#updateBar", { state: "hidden" });
  assert.deepEqual(errors, []);
  console.log("Update alert, later, refresh with and without open PDFs passed");
} finally {
  await b.close();
  server.close();
}
