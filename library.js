import { createElement, BookmarkPlus, Trash2 } from "lucide";
const $ = (id) => document.getElementById(id),
  make = (tag) => document.createElement(tag);
// Only explicitly saved PNGs go into the database. Never store PDF bytes.
function database(action, write = false) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("pdfeditor-assets", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("assets", {
        keyPath: "id",
        autoIncrement: true,
      });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("assets", write ? "readwrite" : "readonly");
      tx.onabort = () => reject(tx.error);
      const result = action(tx.objectStore("assets"));
      tx.oncomplete = () => resolve(result.result);
      db.close();
    };
  });
}
function signature(strokes, paint) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const stroke of strokes)
    for (const [u, v] of stroke.points) {
      x = Math.min(x, u);
      y = Math.min(y, v);
      r = Math.max(r, u);
      b = Math.max(b, v);
    }
  const c = make("canvas"),
    scale = Math.min(4, 2048 / (r - x + 8), 2048 / (b - y + 8));
  c.width = Math.ceil((r - x + 8) * scale);
  c.height = Math.ceil((b - y + 8) * scale);
  const ctx = c.getContext("2d");
  ctx.scale(scale, scale);
  ctx.translate(4 - x, 4 - y);
  for (const stroke of strokes) paint(ctx, stroke);
  return c;
}
function png(source) {
  const c = make("canvas");
  c.width = source.width;
  c.height = source.height;
  c.getContext("2d").drawImage(source, 0, 0);
  return new Promise((resolve, reject) =>
    c.toBlob((blob) =>
      blob ? resolve(blob) : reject(Error("Cannot encode image")),
    ),
  );
}
export function setupLibrary(tabs, paint, choose) {
  const dialog = $("library"),
    recent = $("recent"),
    saved = $("saved"),
    status = $("libraryStatus");
  let generation = 0;
  function card(source, kind, id) {
    const row = make("div"),
      place = make("button"),
      action = make("button"),
      preview = make("canvas");
    row.className = "asset";
    place.className = "place";
    place.title = "Use " + kind;
    const scale = Math.min(320 / source.width, 144 / source.height);
    preview.width = Math.ceil(source.width * scale);
    preview.height = Math.ceil(source.height * scale);
    preview
      .getContext("2d")
      .drawImage(source, 0, 0, preview.width, preview.height);
    place.append(preview, kind);
    place.onclick = () => {
      choose(source);
      dialog.close();
    };
    action.className = id ? "forget" : "store";
    action.append(
      createElement(id ? Trash2 : BookmarkPlus),
      id ? "Remove" : "Save for later",
    );
    action.onclick = async () => {
      action.disabled = true;
      status.textContent = "";
      try {
        if (id) await database((store) => store.delete(id), true);
        else {
          const blob = await png(source);
          await database((store) => store.add({ blob, kind }), true);
          action.textContent = "Saved";
        }
        await refresh();
      } catch {
        action.disabled = false;
        status.textContent =
          "Could not update browser storage. Check available space and permissions.";
      }
    };
    row.append(place, action);
    return row;
  }
  async function refresh() {
    const run = ++generation;
    try {
      const records = await database((store) => store.getAll());
      const cards = await Promise.all(
        records.map(async (item) =>
          card(await createImageBitmap(item.blob), item.kind, item.id),
        ),
      );
      if (run === generation)
        saved.replaceChildren(
          ...(cards.length ? cards : ["Nothing saved yet."]),
        );
    } catch {
      if (run === generation)
        saved.textContent = "Saved items are unavailable in this browser.";
    }
  }
  $("closeLibrary").onclick = () => dialog.close();
  dialog.onclose = () => {
    generation++;
    recent.replaceChildren();
    saved.replaceChildren();
  };
  $("reuse").onclick = () => {
    status.textContent = "";
    recent.replaceChildren();
    saved.textContent = "Loading…";
    const seen = new Set();
    for (const tab of tabs)
      for (const page of tab.list) {
        let strokes = [];
        function flush() {
          if (strokes.length) {
            recent.append(card(signature(strokes, paint), "Signature"));
            strokes = [];
          }
        }
        for (const mark of page.marks) {
          if (mark.mode === "Pen") {
            if (
              strokes.length &&
              String(mark.inverse) !== String(strokes[0].inverse)
            )
              flush();
            strokes.push(mark);
            continue;
          }
          flush();
          if (mark.mode === "Image" && !seen.has(mark.picture)) {
            seen.add(mark.picture);
            recent.append(card(mark.picture, "Image"));
          }
        }
        flush();
      }
    if (!recent.childElementCount)
      recent.textContent = "Draw with Pen / Sign or add an image first.";
    dialog.showModal();
    refresh();
  };
}
