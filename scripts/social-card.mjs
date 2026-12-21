// Draws public/social.png, the picture shown when the website is shared.
// Run `npm run screenshots` first, so it shows the current editor.
import { chromium } from "playwright-core";
import fs from "node:fs";

const data = (path) =>
  "data:image/png;base64," + fs.readFileSync(path).toString("base64");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  await page.setContent(`<style>
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden;
      background: linear-gradient(135deg, #096855, #0c332b); color: #fff;
      font-family: system-ui, sans-serif; }
    header { display: flex; align-items: center; gap: 24px; padding: 44px 64px 0; }
    header img { width: 92px; height: 92px; }
    h1 { margin: 0; font-size: 60px; letter-spacing: -2px; line-height: 1.1; }
    p { margin: 4px 0 0; font-size: 28px; color: #c9f1e2; }
    .shot { display: block; width: 1000px; margin: 40px auto 0;
      border-radius: 14px; box-shadow: 0 20px 60px #0008; }
  </style>
  <header><img src="${data("public/icon-192.png")}">
    <div><h1>pdfeditor</h1>
    <p>Edit, sign, merge and convert PDFs. Free, private and in your browser.</p></div>
  </header>
  <img class="shot" src="${data("docs/images/annotate.png")}">`);
  await page.screenshot({ path: "public/social.png" });
  console.log("Saved public/social.png");
} finally {
  await browser.close();
}
