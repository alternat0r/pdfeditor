// Runs every browser test in turn against the built app. Start from the project root.
for (const name of [
  "editor",
  "render",
  "forms",
  "links",
  "share",
  "refresh",
  "install",
  "password",
  "menu",
  "pages",
  "update",
  "promote",
  "tabs",
  "backup",
])
  await import(`./${name}.mjs`);
