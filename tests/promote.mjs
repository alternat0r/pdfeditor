import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
const LINK = "https://alternat0r.github.io/pdfeditor/";
try {
  // Computer: a dialog with the link.
  const p = await b.newPage({ offline: true });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(pathToFileURL("dist/index.html").href);
  await p.evaluate(() => {
    window.written = [];
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (t) => window.written.push(t) },
    });
    navigator.share = async () => assert(false, "Desktop should not use share");
  });
  await p.click("#shareApp");
  await p.waitForSelector("#shareAppDialog[open]");
  assert.equal(await p.inputValue("#shareAppLink"), LINK);
  await p.click("#copyAppLink");
  assert.deepEqual(await p.evaluate(() => window.written), [LINK]);
  assert.match(await p.innerText("#copyAppLink"), /Copied/);
  for (const id of ["shareAppEmail", "shareAppWhatsApp", "shareAppTelegram"])
    assert.match(
      decodeURIComponent(await p.getAttribute("#" + id, "href")),
      /alternat0r\.github\.io\/pdfeditor\//,
    );
  await p.click("#closeShareApp");
  assert(await p.locator("#shareAppDialog").isHidden());

  // Phone: the system share sheet.
  const m = await b.newPage({ offline: true, isMobile: true, hasTouch: true });
  m.setDefaultTimeout(5000);
  await m.addInitScript(() => {
    window.shared = [];
    navigator.share = async (data) => window.shared.push(data);
  });
  await m.goto(pathToFileURL("dist/index.html").href);
  await m.tap("#shareApp");
  const [shared] = await m.evaluate(() => window.shared);
  assert.equal(shared.url, LINK);
  assert(await m.locator("#shareAppDialog").isHidden());
  assert.deepEqual(errors, []);
  console.log("Share pdfeditor button passed on computer and phone");
} finally {
  await b.close();
}
