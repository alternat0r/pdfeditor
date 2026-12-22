import fs from "node:fs";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
const result = await build({
  entryPoints: ["src/app.js"],
  bundle: true,
  loader: { ".wasm": "binary" },
  minify: true,
  write: false,
  format: "iife",
  define: { "import.meta.url": "location.href" },
});
// The last number is the count of commits, so every update gets a new version.
const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
let commits = 0;
try {
  commits = +execSync("git rev-list --count HEAD", { encoding: "utf8" });
} catch {
  console.warn("Git history unavailable. Using the version in package.json.");
}
const release = commits ? version.replace(/\d+$/, String(commits)) : version;
const html =
  fs
    .readFileSync("src/shell.html", "utf8")
    .replace("__VERSION__", release)
    .replace(
      "<!--theme-->",
      () => `<style>${fs.readFileSync("src/style.css", "utf8")}</style>`,
    )
    .replace("<!--flora-->", () => fs.readFileSync("src/flora.html", "utf8")) +
  "<script>" +
  result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script") +
  "</script>" +
  [
    "@embedpdf/pdfium/LICENSE",
    "@embedpdf/pdfium/LICENSE.pdfium",
    "@zip.js/zip.js/LICENSE",
  ]
    .map(
      (file) =>
        `<template>${fs
          .readFileSync("node_modules/" + file, "utf8")
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")}</template>`,
    )
    .join("");
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.html", html);
// Shown when the address is shared. Not needed offline, so not cached.
fs.copyFileSync("public/social.png", "dist/social.png");
const assets = [
  "manifest.webmanifest",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
];
const hash = createHash("sha256").update(html);
for (const file of assets) {
  fs.copyFileSync("public/" + file, "dist/" + file);
  hash.update(fs.readFileSync("public/" + file));
}
const key = "pdfeditor-" + hash.digest("hex").slice(0, 12);
fs.writeFileSync(
  "dist/sw.js",
  `const key='${key}',home=new URL('./',location.href).href;
const assets=${JSON.stringify(assets)}.map(file=>new URL(file,home).href);
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll([home,...assets])));
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pdfeditor-')&&k!==key).map(k=>caches.delete(k)))));
self.onmessage=e=>{if(e.data==='skip')self.skipWaiting()};
self.onfetch=e=>{const url=e.request.url;if(e.request.method==='GET'&&[home,home+'index.html',...assets].includes(url))e.respondWith(fetch(e.request).catch(()=>caches.open(key).then(c=>c.match(assets.includes(url)?url:home))))}`,
);
