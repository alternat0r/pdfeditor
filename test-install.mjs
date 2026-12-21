import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createServer } from "node:http";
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
  res.end(fs.readFileSync("dist/" + name));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const b = await chromium.launch({ channel: "chrome" });
try {
  const url = `http://127.0.0.1:${server.address().port}/pdfeditor/`;
  const p = await b.newPage({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0",
  });
  p.setDefaultTimeout(7000);
  await p.goto(url);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  assert(await p.isVisible("#install"), "Missing install button");
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Page.enable");
  const manifest = await cdp.send("Page.getAppManifest");
  assert.equal(manifest.url, url + "manifest.webmanifest");
  assert.deepEqual(manifest.errors, []);
  const data = JSON.parse(manifest.data);
  assert.equal(data.display, "standalone");
  assert.equal(new URL(data.start_url, url).href, url);
  for (const icon of data.icons) {
    const png = await (await fetch(new URL(icon.src, url))).arrayBuffer();
    assert.equal(Buffer.from(png).readUInt32BE(16), parseInt(icon.sizes));
  }
  await p.click("#install");
  await p.waitForSelector("#installDialog");
  assert.equal(
    await p.getAttribute("#shortcut", "href"),
    "https://alternat0r.github.io/pdfeditor/",
  );
  assert.equal(await p.getAttribute("#shortcut", "draggable"), "true");
  const doc = await PDFDocument.create();
  doc.addPage([500, 1200]);
  doc.addPage();
  const file = {
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
  for (const width of [320, 390, 768]) {
    const mobile = await b.newPage({
      viewport: { width, height: 720 },
      isMobile: true,
      hasTouch: true,
      userAgent:
        width === 390
          ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
          : "Mozilla/5.0 (Linux; Android 14) Chrome/140.0.0.0 Mobile Safari/537.36",
    });
    mobile.setDefaultTimeout(7000);
    await mobile.goto(url);
    await mobile.tap("#install");
    assert.match(await mobile.innerText("#installDialog"), /home screen/i);
    await mobile.tap("#closeInstall");
    await mobile.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await mobile.context().setOffline(true);
    await mobile.reload();
    await mobile.setInputFiles("#files", [
      file,
      { ...file, name: "other.pdf" },
    ]);
    await mobile.waitForSelector("#sheet");
    assert(
      await mobile.evaluate(
        () =>
          document.body.scrollWidth <= innerWidth &&
          getComputedStyle(document.querySelector("#sheet")).touchAction !==
            "none",
      ),
    );
    await mobile.tap("#sheet", { position: { x: 60, y: 120 } });
    assert(await mobile.isHidden("#inlineText"));
    await mobile.tap("#allTools");
    assert(
      await mobile.evaluate(
        () => document.querySelector("#editor").scrollWidth <= innerWidth,
      ),
    );
    assert.equal(
      await mobile
        .locator("[data-mode=Text]")
        .evaluate((b) => getComputedStyle(b).fontSize),
      "12px",
    );
    await mobile.tap("[data-mode=Text]");
    await mobile.tap("#sheet", { position: { x: 50, y: 135 } });
    await mobile.fill("#inlineText", "test");
    await mobile.press("#inlineText", "Enter");
    assert(await mobile.isVisible(".edited"));
    await mobile.tap("#pan");
    if (await mobile.isHidden("#sidebar")) await mobile.tap("#togglePages");
    await mobile.locator(".thumb").last().tap();
    assert.equal(await mobile.inputValue("#pages"), "1");
    await mobile.close();
    console.log("Mobile offline navigation and editing:", width);
  }
} finally {
  await b.close();
  server.close();
}
