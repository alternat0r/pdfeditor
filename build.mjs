import fs from "node:fs";
import { build } from "esbuild";
import { createHash } from "node:crypto";
const result = await build({
  entryPoints: ["app.js"],
  bundle: true,
  loader: { ".wasm": "binary" },
  minify: true,
  write: false,
  format: "iife",
  define: { "import.meta.url": "location.href" },
});
const html =
  fs
    .readFileSync("shell.html", "utf8")
    .replace(
      "<!--theme-->",
      () => `<style>${fs.readFileSync("style.css", "utf8")}</style>`,
    ) +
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
const key =
  "pdfeditor-" + createHash("sha256").update(html).digest("hex").slice(0, 12);
fs.writeFileSync(
  "dist/sw.js",
  `const key='${key}',home=new URL('./',location.href).href;
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.add(home)));
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pdfeditor-')&&k!==key).map(k=>caches.delete(k)))));
self.onfetch=e=>{if([home,home+'index.html'].includes(e.request.url))e.respondWith(fetch(e.request).catch(()=>caches.open(key).then(c=>c.match(home))))}`,
);
