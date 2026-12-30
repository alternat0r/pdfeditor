import "./ui.js";
import "./menu.js";
import { setupTools } from "./tools.js";
import { setupPageTools } from "./page-tools.js";
import { printPages } from "./print.js";
import { paintWatermark, setupWatermark } from "./watermark.js";
import { isImage, imageToPdf } from "./image-page.js";
import { openDocument } from "./protected-pdf.js";
import { setupShare, downloadFile } from "./share.js";
import {
  readLinks,
  mountLinks,
  placeLink,
  writeLinks,
  drawLinks,
  syncPageLabels,
} from "./links.js";
import { mountFields, placeField } from "./forms.js";
import { copyWithForms } from "./copy-forms.js";
import { mountTextEditor } from "./native-text.js";
import { setupFind } from "./find.js";
import { setupLibrary } from "./library.js";
import {
  createElement,
  FileText,
  Move,
  X,
  Trash2,
  Columns2,
  ArrowRightToLine,
  CircleX,
  Files,
} from "lucide";
import { setupCompare } from "./compare.js";
import { setupRecent } from "./recent.js";
import { setupUpdate } from "./update.js";
import { setupShareApp } from "./share-app.js";
import { setupBackup } from "./backup.js";
import { getDocument } from "pdfjs-dist";
import { WorkerMessageHandler } from "pdfjs-dist/build/pdf.worker.mjs";
import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib";
globalThis.pdfjsWorker = { WorkerMessageHandler };
const $ = (id) => document.getElementById(id),
  canvas = () => document.createElement("canvas");
if (location.protocol === "file:") $("offline").hidden = true;

let list = [],
  at = 0,
  version = 0,
  mode = "Text",
  picture,
  busy = false;
const tabs = [];
const rememberFiles = setupRecent(open);
const rememberMark = setupLibrary(tabs, paint, (asset) => {
  picture = asset;
  select("Image");
  $("hint").textContent =
    "Click to place or drag to size · drag a corner later to resize";
});
let active,
  past = [],
  future = [];
const state = () => ({ list, at });
function newTab({ pages, protect, readOnly }) {
  const tab = {
    protect,
    readOnly,
    name: pages[0].name,
    list: pages,
    saved: pages,
    at: 0,
    past: [],
    future: [],
    zoom: "Fit",
    mode:
      readOnly || matchMedia("(pointer: coarse), (max-width: 760px)").matches
        ? "Pan"
        : "Text",
    color: "#000000",
    size: "18",
  };
  const row = document.createElement("div"),
    button = document.createElement("button"),
    close = document.createElement("button"),
    label = document.createElement("span");
  row.className = "document";
  button.className = "doc-tab";
  close.className = "close-tab";
  tab.title = tab.name;
  for (let i = 2; tabs.some((t) => t.title === tab.title); i++)
    tab.title = `(${i}) ${tab.name}`;
  label.textContent = button.title = tab.title;
  button.append(createElement(FileText), label);
  close.append(createElement(X));
  close.setAttribute("aria-label", "Close " + tab.title);
  close.title = "Close " + tab.title;
  button.onclick = () => activate(tab);
  close.onclick = () => closeTab(tab);
  row.append(button, close);
  row.oncontextmenu = (e) => {
    e.preventDefault();
    showTabMenu(tab, e.clientX, e.clientY);
  };
  $("tabs").append(row);
  tabs.push(tab);
  return Object.assign(tab, { row, button });
}
function dirty(tab) {
  return tab.saved !== tab.list;
}
function markChanges(tab) {
  tab.row.classList.toggle("edited", dirty(tab));
}
function activate(tab) {
  if (tab === active) return;
  $("inlineText")?.blur();
  if (active)
    Object.assign(active, {
      at,

      mode,
      picture,
      color: $("color").value,
      size: $("size").value,
    });
  active = tab;
  for (const t of tabs)
    t.button.setAttribute("aria-pressed", String(t === active));
  if (!tab) {
    version++;
    list = [];
    past = [];
    future = [];
    picture = null;
    at = 0;
    $("stage").replaceChildren();
    clearThumbnails();
    $("editor").hidden = $("save").hidden = $("share").hidden = true;
    showProtection();
    $("welcome").hidden = false;
    $("name").textContent = $("msg").textContent = "";
    return;
  }
  ({ list, at, past, future, picture } = tab);
  for (const key of ["zoom", "color", "size"]) $(key).value = tab[key];
  select(tab.mode);
  render();
  tab.row.scrollIntoView({ block: "nearest", inline: "nearest" });
}
const closeDialog = $("closeDialog");
let closing = [];
function closeTab(tab) {
  closeTabs([tab]);
}
// Closes several tabs at once, asking first if any have unsaved changes.
function closeTabs(targets) {
  const unsaved = targets.filter(dirty);
  if (!unsaved.length) return removeTabs(targets);
  closing = targets;
  $("closeMessage").textContent =
    unsaved.length === 1
      ? `${unsaved[0].title} has changes you haven't saved. Closing it discards them.`
      : `${unsaved.length} documents have changes you haven't saved (${unsaved
          .map((t) => t.title)
          .join(", ")}). Closing them discards the changes.`;
  closeDialog.showModal();
  $("keepTab").focus();
}
$("keepTab").onclick = () => closeDialog.close();
$("discardTab").onclick = () => {
  closeDialog.close();
  removeTabs(closing);
};
function removeTabs(targets) {
  const wasActive = targets.includes(active),
    at = tabs.indexOf(active);
  for (const tab of targets) {
    const i = tabs.indexOf(tab);
    if (i < 0) continue;
    tabs.splice(i, 1);
    tab.row.remove();
  }
  if (!wasActive) return;
  activate(
    tabs.slice(Math.min(at, tabs.length - 1))[0] ?? tabs[tabs.length - 1],
  );
}
const removeTab = (tab) => removeTabs([tab]);
// Right click (or long press) on a document tab.
const tabMenu = document.createElement("div");
tabMenu.id = "tabMenu";
tabMenu.className = "menu";
tabMenu.popover = "auto";
tabMenu.setAttribute("role", "menu");
tabMenu.setAttribute("aria-label", "Document tab");
document.body.append(tabMenu);
function showTabMenu(tab, x, y) {
  const i = tabs.indexOf(tab),
    others = tabs.filter((t) => t !== tab),
    right = tabs.slice(i + 1),
    items = [
      ["Close this only", X, () => closeTabs([tab]), true],
      ["Close all but this", CircleX, () => closeTabs(others), others.length],
      [
        "Close tabs to the right",
        ArrowRightToLine,
        () => closeTabs(right),
        right.length,
      ],
      ["Close all", Files, () => closeTabs(tabs.slice()), tabs.length > 1],
      null,
      [
        "Compare side by side…",
        Columns2,
        () => {
          activate(tab);
          $("compare").click();
        },
        true,
      ],
    ];
  tabMenu.replaceChildren();
  for (const item of items) {
    if (!item) {
      tabMenu.append(document.createElement("hr"));
      continue;
    }
    const [text, mark, run, enabled] = item,
      button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.disabled = !enabled;
    button.append(createElement(mark, { "aria-hidden": "true" }), text);
    button.onclick = () => {
      tabMenu.hidePopover();
      run();
    };
    tabMenu.append(button);
  }
  tabMenu.showPopover();
  tabMenu.style.left = Math.max(6, Math.min(innerWidth - 246, x)) + "px";
  tabMenu.style.top =
    Math.max(6, Math.min(innerHeight - tabMenu.offsetHeight - 6, y)) + "px";
  tabMenu.querySelector("button:enabled")?.focus();
}
tabMenu.addEventListener("keydown", (e) => {
  const buttons = [...tabMenu.querySelectorAll("button:enabled")],
    at = buttons.indexOf(document.activeElement),
    step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  buttons[(at + step + buttons.length) % buttons.length]?.focus();
});
const refreshDialog = $("refreshDialog");
function hasDraft() {
  return !!document.querySelector(
    "#inlineText,#editExisting,#fieldDialog[open],#linkDialog[open]",
  );
}
let approvedReload = false,
  stayTimer;
window.addEventListener("pagehide", () => clearTimeout(stayTimer));
window.addEventListener("beforeunload", (e) => {
  if (approvedReload) {
    approvedReload = false;
    return;
  }
  if (tabs.some(dirty) || hasDraft()) {
    e.preventDefault();
    e.returnValue = true;
    // Browsers fix the wording of their own prompt. If the user stays, say
    // which files still need saving.
    clearTimeout(stayTimer);
    stayTimer = setTimeout(() => {
      const names = tabs.filter(dirty).map((tab) => tab.title);
      notify(
        names.length
          ? `Not saved yet: ${names.join(", ")}. Choose Save PDF to keep your changes.`
          : "Finish what you're typing, then choose Save PDF to keep it.",
      );
    }, 300);
  }
});
// Browser chrome can only use beforeunload. Handle cancellable keyboard shortcuts here.
window.addEventListener(
  "keydown",
  (e) => {
    if (!tabs.length || e.isComposing || e.altKey || !e.cancelable) return;
    if (
      e.key !== "F5" &&
      !(
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "r" || e.code === "KeyR")
      )
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    askRefresh();
  },
  true,
);
function askRefresh() {
  if (refreshDialog.open) return;
  const unsaved = tabs.filter(
    (tab) => dirty(tab) || (tab === active && hasDraft()),
  );
  $("refreshMessage").textContent = unsaved.length
    ? "Refreshing closes all open PDFs. You’ll lose unsaved changes in:"
    : "Refreshing will close all open PDFs. Your original files won’t change.";
  $("refreshList").replaceChildren(
    ...unsaved.map((tab) => {
      const item = document.createElement("li");
      item.textContent = tab.title;
      return item;
    }),
  );

  refreshDialog.showModal();
  $("stay").focus();
}
// Nothing open means nothing to lose, so an update can reload straight away.
setupUpdate(() => (tabs.length ? askRefresh() : reloadNow()));
$("stay").onclick = () => refreshDialog.close();
$("refreshNow").onclick = reloadNow;
function reloadNow() {
  approvedReload = true;
  location.reload();
  setTimeout(() => {
    approvedReload = false;
    if (refreshDialog.open) refreshDialog.close();
  }, 1500);
}
function change(next, index = at, refresh = render) {
  if (list.length) past.push(state());
  future.length = 0;
  list = syncPageLabels(next);
  active.list = list;
  markChanges(active);
  at = index;
  refresh();
}
function history(from, to) {
  if (!from.length) return;
  to.push(state());
  ({ list, at } = from.pop());
  active.list = list;
  markChanges(active);
  render();
}
$("undo").onclick = () => history(past, future);
$("redo").onclick = () => history(future, past);
$("pages").onchange = (e) => {
  at = +e.target.value;
  render();
};
const zoom = $("zoom");
function setZoom(percent) {
  const next =
    percent === null
      ? "Fit"
      : Math.max(10, Math.min(500, Math.round(percent))) + "%";
  zoom.value = next;
  if (next === active.zoom) return;
  active.zoom = next;
  render();
}
zoom.onfocus = () => zoom.select();
zoom.onblur = () => {
  const value = zoom.value.trim().replace(/%$/, "");
  if (!value || /^fit$/i.test(value)) setZoom(null);
  else if (Number.isFinite(Number(value))) setZoom(Number(value));
  else zoom.value = active.zoom;
};
zoom.onkeydown = (e) => {
  if (e.key === "Escape") zoom.value = active.zoom;
  if (["Escape", "Enter"].includes(e.key)) zoom.blur();
};
for (const [key, step] of [
  ["zoomIn", 10],
  ["zoomOut", -10],
])
  $(key).onclick = () =>
    setZoom(
      (parseInt(active.zoom) ||
        (active.pageWidth
          ? Math.round((100 * fitWidth()) / active.pageWidth)
          : 100)) + step,
    );
const fitWidth = () => Math.max(1, $("stage").clientWidth - 32);
$("fit").onclick = () => setZoom(null);
function move(d) {
  const a = list.slice();
  a.splice(at + d, 0, ...a.splice(at, 1));
  change(a, at + d);
}
$("left").onclick = () => move(-1);
$("right").onclick = () => move(1);
$("remove").onclick = () =>
  change(
    list.filter((_, i) => i !== at),
    Math.min(at, list.length - 2),
  );
function update(fields) {
  change(list.map((p, i) => (i === at ? { ...p, ...fields } : p)));
}
$("rotate").onclick = () => update({ angle: (list[at].angle + 90) % 360 });
const loadView = (data, password) =>
  getDocument({
    data,
    password,
    isEvalSupported: false,
    useWasm: false,
    useWorkerFetch: false,
  }).promise;
setupFind(
  () => list,
  loadView,
  (next, index) => {
    active.grid = false;
    if (next === list) {
      at = index;
      render();
    } else change(next, index);
  },
);
$("blank").onclick = async () => {
  const page = list[at];
  $("blank").disabled = true;
  try {
    const pdf = await page.view.getPage(page.n + 1),
      vp = pdf.getViewport({ scale: 1, rotation: page.angle });
    const src = await PDFDocument.create();
    src.addPage([vp.width, vp.height]);
    const view = await loadView(await src.save());
    if (page !== list[at]) return;
    const next = list.slice();
    next.splice(at + 1, 0, {
      src,
      view,
      n: 0,
      angle: 0,
      uid: Symbol(),
      name: page.name,
      marks: [],
    });
    select("Text");
    change(next, at + 1);
  } catch {
    $("msg").textContent = "Unable to insert a blank page.";
  } finally {
    $("blank").disabled = false;
  }
};
$("shapes").onclick = () => $("shapeMenu").showModal();
$("closeShapes").onclick = () => $("shapeMenu").close();
function select(tool) {
  $("pan").setAttribute("aria-pressed", String(tool === "Pan"));
  if (tool !== "Link")
    document.querySelectorAll(".linkArea").forEach((el) => el.remove());
  if (mode === "Link" && tool !== "Link") $("msg").textContent = "";

  if (mode.startsWith("Form") && !tool.startsWith("Form"))
    $("msg").textContent = "";
  $("editor").classList.toggle("formMode", tool.startsWith("Form"));
  if (tool !== "FormEdit")
    document.querySelectorAll(".fieldTarget").forEach((el) => el.remove());
  if (tool.startsWith("Form") && tool !== "FormEdit")
    $("msg").textContent =
      tool === "FormText"
        ? "Click to type on the page."
        : ["FormInput", "FormCheck", "FormChoice"].includes(tool)
          ? "Click or drag a box to place a fillable field."
          : "Click the page to place the symbol.";
  if (mode === "Edit" && tool !== "Edit") {
    document.querySelector(".edit-layer")?.remove();
    $("msg").textContent = "";
  }
  mode = tool;
  if (tool === "Link")
    $("msg").textContent =
      "Click to add a link, or drag over existing text. Click a blue area to follow the link.";
  $("shapes").classList.toggle(
    "active",
    !!document.querySelector(`#shapeMenu [data-mode="${tool}"]`),
  );
  $("insert").classList.toggle("active", tool === "Image");
  document
    .querySelectorAll("[data-mode]")
    .forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  $("hint").textContent =
    {
      Text: "Click the page to add text",
      Pan: "Swipe to scroll without editing",
      Edit: "Click an outlined text object",
      Image: "Drag a box to place your image",
      Pen: "Draw or sign on the page",
      Highlight: "Drag across the area to highlight",
      Note: "Click to add a note",
      Move: "Drag added text, notes or images to move them",
    }[mode] || `Drag to draw: ${mode}`;
}
document.querySelectorAll("[data-mode]").forEach(
  (b) =>
    (b.onclick = () => {
      $("shapeMenu").close();
      select(b.dataset.mode);
      if (mode === "Edit" || mode === "FormEdit" || mode === "Link") render();
    }),
);
$("finishForms").onclick = () => select("Text");
$("image").onchange = async (e) => {
  const target = active;
  try {
    const loaded = await createImageBitmap(e.target.files[0]);
    if (target !== active) {
      loaded.close();
      return;
    }
    picture = loaded;
    select("Image");
  } catch {
    $("msg").textContent = "Choose a valid PNG or JPEG.";
  }
  e.target.value = "";
};
// Reads one file into editor pages. Images become one page each.
async function readFile(f, asImage) {
  const opened = await openDocument(
    asImage && isImage(f) ? await imageToPdf(f) : f,
    loadView,
  );
  if (!opened) return null;
  const { src, view, protect, readOnly } = opened,
    pages = [];
  for (let n = 0; n < view.numPages; n++) {
    pages.push({
      src,
      view,
      n,
      angle: src
        ? src.getPage(n).getRotation().angle
        : (await view.getPage(n + 1)).rotate,
      uid: Symbol(),
      marks: [],
      name: f.name,
    });
  }
  if (!pages.length) throw Error();
  if (src) readLinks(pages);
  return { pages, protect, readOnly, file: f };
}
async function open(files, target) {
  if (busy || !files.length) return;
  if (target?.readOnly) return;
  busy = true;
  $("msg").textContent = "Opening…";
  try {
    const groups = [];
    for (const f of files) {
      const group = await readFile(f, !!target);
      if (!group) continue;
      if (target && (group.protect || group.readOnly)) {
        $("msg").textContent =
          "Open protected PDFs in their own tabs instead of appending them.";
        return;
      }
      groups.push(group);
    }
    if (!groups.length) {
      $("msg").textContent = "";
      return;
    }
    if (!target) {
      rememberFiles(groups.map((g) => g.file));
      activate(groups.map(newTab)[0]);
      return;
    }
    if (!tabs.includes(target)) {
      $("msg").textContent = "The destination tab was closed.";
      return;
    }
    activate(target);
    $("inlineText")?.blur();
    change([...list, ...groups.flatMap((g) => g.pages)], list.length);
  } catch (e) {
    console.error(e);
    $("msg").textContent = target
      ? "Cannot merge these files. Use valid PDF, PNG or JPEG files."
      : "Cannot open this PDF. It may be damaged or use an unsupported security method.";
  } finally {
    busy = false;
  }
}
// A new, unsaved document made of copies of pages (extract or merge).
// Links between pages follow the copies, and the new tab starts as unsaved.
function openCopies(pages, name) {
  const ids = new Map(pages.map((p) => [p.uid, Symbol()])),
    remap = (links) =>
      links?.map((l) =>
        l.kind === "page" ? { ...l, to: ids.get(l.to) ?? l.to } : { ...l },
      );
  const copies = pages.map((p) => ({
    ...p,
    uid: ids.get(p.uid),
    name,
    marks: p.marks.map((m) => ({ ...m })),
    ...(p.links && { links: remap(p.links) }),
    ...(p.importedLinks && { importedLinks: remap(p.importedLinks) }),
  }));
  const tab = newTab({ pages: copies, protect: null, readOnly: false });
  tab.saved = null;
  markChanges(tab);
  activate(tab);
}
$("files").onchange = $("appendFiles").onchange = (e) => {
  open([...e.target.files], e.target.id === "appendFiles" ? active : null);
  e.target.value = "";
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  open([...e.dataTransfer.files]);
};
// Store each gesture in its original viewport, mapping it back to PDF space on replay.
function paint(ctx, m) {
  const [x, y] = m.points[0],
    [u, v] = m.points.at(-1);
  ctx.fillStyle = ctx.strokeStyle = m.color;
  if (m.mode === "Text" || m.mode === "Note") {
    ctx.font = m.size + "px Arial";
    if (m.mode === "Note") {
      const w = ctx.measureText(m.text).width + 12;
      ctx.fillStyle = "#fff1ab";
      ctx.fillRect(x - 6, y - m.size, w, m.size * 1.45);
      ctx.fillStyle = m.color;
      ctx.fillRect(x - 6, y - m.size, 3, m.size * 1.45);
      ctx.fillStyle = "#272315";
    }
    ctx.fillText(m.text, x, y);
  }
  if (["Rectangle", "Ellipse", "Line", "Arrow"].includes(m.mode)) {
    ctx.lineWidth = 2;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    if (m.mode === "Rectangle") ctx.rect(x, y, u - x, v - y);
    else if (m.mode === "Ellipse")
      ctx.ellipse(
        (x + u) / 2,
        (y + v) / 2,
        Math.abs(u - x) / 2,
        Math.abs(v - y) / 2,
        0,
        0,
        Math.PI * 2,
      );
    else {
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      if (m.mode === "Arrow")
        for (const offset of [-0.5, 0.5]) {
          const angle = Math.atan2(v - y, u - x) + offset;
          ctx.moveTo(u, v);
          ctx.lineTo(u - 12 * Math.cos(angle), v - 12 * Math.sin(angle));
        }
    }
    ctx.stroke();
  }
  if (m.mode === "Pen") {
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (const point of m.points) ctx.lineTo(...point);
    ctx.stroke();
  }
  if (m.mode === "Highlight") {
    ctx.fillStyle = "#ffdf0066";
    ctx.fillRect(x, y, u - x, v - y);
  }
  if (m.mode === "Watermark") paintWatermark(ctx, m);
  if (m.mode === "Image") {
    const scale = Math.min(
      Math.abs(u - x) / m.picture.width,
      Math.abs(v - y) / m.picture.height,
    );
    ctx.drawImage(
      m.picture,
      Math.min(x, u),
      Math.min(y, v),
      m.picture.width * scale,
      m.picture.height * scale,
    );
  }
}
function overlay(c, page, viewport, extra) {
  const ctx = c.getContext("2d");
  for (const m of extra ? [...page.marks, extra] : page.marks) {
    ctx.save();
    ctx.scale(c.width / viewport.width, c.height / viewport.height);
    ctx.transform(...viewport.transform);
    ctx.transform(...m.inverse);
    paint(ctx, m);
    ctx.restore();
  }
}
const groupSize = 5;
const groupStart = () => Math.floor(at / groupSize) * groupSize;
$("overview").onclick = () => {
  active.grid = !active.grid;
  render();
};
for (const [key, d] of [
  ["prevGroup", -1],
  ["nextGroup", 1],
])
  $(key).onclick = () => {
    at = groupStart() + d * groupSize;
    render();
  };
async function previewCanvas(page, maxWidth, maxHeight, valid) {
  const pdf = await page.view.getPage(page.n + 1);
  if (!valid()) return;
  const vp = pdf.getViewport({ scale: 1, rotation: page.angle });
  const scale = Math.min(maxWidth / vp.width, maxHeight / vp.height),
    c = canvas();
  c.width = Math.ceil(vp.width * scale);
  c.height = Math.ceil(vp.height * scale);
  await pdf.render({
    canvasContext: c.getContext("2d"),
    viewport: pdf.getViewport({ scale, rotation: page.angle }),
  }).promise;
  if (!valid()) return;
  overlay(c, page, vp);
  drawLinks(c.getContext("2d"), page, vp);
  return c;
}
const sidebar = $("sidebar"),
  thumbs = $("thumbs"),
  narrow = matchMedia("(max-width: 760px)");
let showPages = !narrow.matches,
  shownList;
// Only keep canvases near the visible part of the page list.
const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!target.isConnected) continue;
      const token = Symbol();
      target.token = token;
      if (!isIntersecting) {
        target.querySelector("canvas")?.remove();
        continue;
      }
      if (target.querySelector("canvas")) continue;
      const valid = () => target.isConnected && target.token === token;
      previewCanvas(target.page, 252, 300, valid)
        .then((c) => {
          if (c && valid()) target.prepend(c);
        })
        .catch(() => {
          if (valid())
            target.title = "Preview unavailable. Click to open page.";
        });
    }
  },
  { root: thumbs, rootMargin: "240px 0px" },
);
function clearThumbnails() {
  observer.disconnect();
  thumbs.replaceChildren();
  shownList = null;
  sidebar.hidden = true;
}
function syncThumbnails() {
  $("togglePages").setAttribute("aria-expanded", String(showPages));
  if (!showPages) {
    clearThumbnails();
    return;
  }
  sidebar.hidden = false;
  if (shownList !== list) {
    $("pageCount").textContent = `Pages · ${list.length}`;
    while (thumbs.children.length > list.length) {
      observer.unobserve(thumbs.lastChild);
      thumbs.lastChild.remove();
    }
    list.forEach((page, i) => {
      const old = thumbs.children[i];
      if (old?.page === page) return;
      const button = document.createElement("button");
      button.className = "thumb";
      makeSortable(button, i);
      button.page = page;
      const label = document.createElement("span");
      label.textContent = `Page ${i + 1}`;
      button.append(label);
      button.onclick = () => {
        at = i;
        active.grid = false;
        if (narrow.matches) showPages = false;
        render();
        $("stage").scrollTo(0, 0);
      };
      if (old) {
        observer.unobserve(old);
        old.replaceWith(button);
      } else thumbs.append(button);
      observer.observe(button);
    });
    shownList = list;
  }
  $("resetOrder").hidden = !orderChanged();
  thumbs.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const current = thumbs.children[at];
  current.setAttribute("aria-current", "page");
  current.scrollIntoView({ block: "nearest", inline: "nearest" });
}
let dragged = null;
function makeSortable(button, index) {
  button.draggable = true;
  button.ondragstart = (e) => {
    if (active.readOnly) return e.preventDefault();
    $("inlineText")?.blur();
    dragged = index;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", `Page ${index + 1}`);
    button.classList.add("dragging");
  };
  const after = (e) => {
    const box = button.getBoundingClientRect();
    return e.clientY > box.top + box.height / 2;
  };
  button.ondragover = (e) => {
    if (dragged === null) return;
    e.preventDefault();
    button.classList.toggle("dropAfter", after(e));
    button.classList.toggle("dropBefore", !after(e));
  };
  button.ondragleave = () => button.classList.remove("dropBefore", "dropAfter");
  button.ondrop = (e) => {
    if (dragged === null) return;
    e.preventDefault();
    e.stopPropagation();
    button.classList.remove("dropBefore", "dropAfter");
    let to = index + (after(e) ? 1 : 0);
    if (dragged < to) to--;
    reorder(dragged, to);
    dragged = null;
  };
  button.ondragend = () => {
    dragged = null;
    button.classList.remove("dragging");
  };
}
function reorder(from, to) {
  if (from === to) return;
  // Remember the order from before the first drag, for "Reset order".
  if (!orderChanged()) active.originalOrder = list.map((p) => p.uid);
  const next = list.slice(),
    shown = list[at];
  next.splice(to, 0, ...next.splice(from, 1));
  change(next, next.indexOf(shown));
  notify(
    `Page ${from + 1} moved to position ${to + 1}. Reset order undoes it.`,
  );
}
// The current pages, arranged as before the first drag. Pages added since then
// stay after the page they follow now.
function originalArrangement() {
  const rank = new Map(active.originalOrder.map((uid, i) => [uid, i]));
  let last = -1;
  return list
    .map((page, i) => {
      if (rank.has(page.uid)) last = rank.get(page.uid);
      return { page, key: last, i };
    })
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((entry) => entry.page);
}
function orderChanged() {
  return (
    !!active?.originalOrder &&
    originalArrangement().some((page, i) => page !== list[i])
  );
}
$("resetOrder").onclick = () => {
  const next = originalArrangement(),
    shown = list[at];
  change(next, next.indexOf(shown));
  notify("Pages are back in their earlier order.");
};
$("togglePages").onclick = () => {
  showPages = !showPages;
  render();
};
narrow.onchange = () => {
  showPages = !narrow.matches;
  if (active) render();
};
async function showGroup(id) {
  const start = groupStart(),
    end = Math.min(start + groupSize, list.length);
  $("prevGroup").disabled = start === 0;
  $("nextGroup").disabled = end === list.length;
  $("range").textContent = `${start + 1}–${end} / ${list.length}`;
  const grid = document.createElement("div");
  grid.className = "grid";
  $("stage").append(grid);
  await Promise.all(
    list.slice(start, end).map(async (page, i) => {
      const index = start + i,
        button = document.createElement("button");
      button.className = "preview";
      button.textContent = `Page ${index + 1}`;
      button.setAttribute("aria-pressed", String(index === at));
      button.onclick = () => {
        if (id !== version) return;
        at = index;
        active.grid = false;
        render();
      };
      grid.append(button);
      const c = await previewCanvas(page, 620, 920, () => id === version);
      if (c) button.prepend(c);
    }),
  );
}
function showProtection(tab) {
  const badge = $("protectBadge"),
    text = tab?.readOnly ? "View only" : tab?.protect ? "Protected" : "";
  badge.hidden = !text;
  badge.classList.toggle("attention", !!tab?.announce);
  if (!text) return;
  badge.querySelector("span").textContent = text;
  badge.title = tab.readOnly
    ? "This PDF restricts changes, so you can only view it"
    : "Saved and shared copies need the password";
  badge.setAttribute("aria-label", `${text}. ${badge.title}`);
}
$("protectBadge").onclick = () => {
  active.announce = false;
  showProtection(active);
  if (!active.readOnly) $("protect").click();
};
// Where the page was scrolled, so an edit doesn't throw you back to the top.
let shown = null,
  picked = null; // The selected picture: { uid of its page, index in marks }
async function render() {
  const id = ++version;
  const stage = $("stage"),
    keep =
      shown?.tab === active && shown.at === at && !shown.grid
        ? [stage.scrollLeft, stage.scrollTop]
        : null;
  let page = list[at];
  $("msg").textContent = "";
  $("welcome").hidden = true;
  $("editor").hidden = false;
  $("editor").classList.toggle("readOnly", !!active.readOnly);
  $("save").hidden = $("share").hidden = !!active.readOnly;
  showProtection(active);
  $("name").textContent = page.name;
  $("pages").replaceChildren(
    ...list.map((_, i) => new Option(`Page ${i + 1} of ${list.length}`, i)),
  );
  $("pages").value = at;
  $("left").disabled = !at;
  $("right").disabled = at === list.length - 1;
  $("remove").disabled = list.length === 1;
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  $("stage").replaceChildren();
  try {
    const grid = !!active.grid;
    syncThumbnails();
    $("editor").classList.toggle("overview", grid);
    $("overview").setAttribute("aria-pressed", String(grid));
    for (const key of ["prevGroup", "nextGroup", "range"])
      $(key).hidden = !grid;
    if (grid) {
      $("hint").textContent = "Choose a page to edit";
      shown = { tab: active, at, grid: true };
      return await showGroup(id);
    }
    select(mode);
    const pdf = await page.view.getPage(page.n + 1),
      vp = pdf.getViewport({ scale: 1, rotation: page.angle });
    if (id !== version) return;
    active.pageWidth = vp.width;
    const width =
      active.zoom === "Fit"
        ? fitWidth()
        : (parseInt(active.zoom) * vp.width) / 100;
    const scale = Math.min(
      (width * 2) / vp.width,
      4096 / Math.max(vp.width, vp.height),
    );
    const base = canvas(),
      c = canvas();
    base.width = c.width = Math.ceil(vp.width * scale);
    base.height = c.height = Math.ceil(vp.height * scale);
    c.style.width = "100%";
    c.id = "sheet";
    await pdf.render({
      canvasContext: base.getContext("2d"),
      viewport: pdf.getViewport({ scale, rotation: page.angle }),
    }).promise;
    if (id !== version) return;
    const paper = document.createElement("div");
    paper.className = "paper";
    paper.style.width =
      active.zoom === "Fit" ? "calc(100% - 32px)" : width + "px";
    paper.style.containerType = "inline-size";
    paper.append(c);
    async function submitField(src) {
      const snapshot = list;
      const bytes = await src.save({ updateFieldAppearances: false });
      const view = await loadView(bytes.slice());
      if (id !== version || snapshot !== list || page !== list[at])
        throw Error("The document changed. Cancel and try again.");
      select("FormEdit");
      change(list.map((p) => (p.src === page.src ? { ...p, src, view } : p)));
    }
    function typeHere(note, index = -1) {
      $("inlineText")?.blur();
      const original = page.marks[index];
      let cancelled = false;
      const remove = document.createElement("button");
      remove.id = "deleteDraft";
      remove.tabIndex = -1;
      remove.setAttribute("aria-label", "Delete text");
      remove.append(createElement(Trash2));
      remove.onpointerdown = (e) => e.preventDefault();
      remove.onclick = () => {
        field.value = "";
        field.blur();
      };
      const field = document.createElement("input");
      if (original) {
        field.value = original.text;
        c.getContext("2d").drawImage(base, 0, 0);
        overlay(c, { marks: page.marks.filter((_, i) => i !== index) }, vp);
        paper.append(remove);
      }
      field.id = "inlineText";
      field.autocomplete = "off";
      field.setAttribute("aria-label", "Add text to PDF");
      const ratio = 100 / vp.width;
      const grip = document.createElement("button");
      grip.id = "moveDraft";
      grip.tabIndex = -1;
      grip.setAttribute("aria-label", "Drag to position text");
      grip.append(createElement(Move));
      const fontWidth = note.size * ratio;
      function position(x, y) {
        note.points[0] = [x, y];
        Object.assign(field.style, {
          left: x * ratio + "cqw",
          top: y * ratio - fontWidth * 0.95 + "cqw",
          fontSize: fontWidth + "cqw",
          color: note.color,
          maxWidth: `max(12px, ${100 - x * ratio}cqw)`,
        });
        grip.style.left = `clamp(0px, calc(${x * ratio}cqw - 34px), 100% - 30px)`;
        grip.style.top = `clamp(0px, ${y * ratio - fontWidth * 0.95}cqw, 100% - 30px)`;
        remove.style.left = `clamp(35px, ${x * ratio}cqw, 100% - 30px)`;
        remove.style.top = `clamp(0px, ${y * ratio + fontWidth * 0.3}cqw, 100% - 30px)`;
        if ((x * ratio * c.offsetWidth) / 100 < 34)
          grip.style.top = `clamp(0px, ${y * ratio + fontWidth * 0.3}cqw, 100% - 30px)`;
      }
      position(...note.points[0]);
      grip.onpointerdown = (e) => {
        if (!e.isPrimary || e.button) return;
        e.preventDefault();
        grip.setPointerCapture(e.pointerId);
        const [sx, sy] = point(e),
          [x, y] = note.points[0];
        grip.onpointermove = (event) => {
          if (!grip.hasPointerCapture(event.pointerId)) return;
          const [px, py] = point(event);
          const w = (field.scrollWidth * vp.width) / c.offsetWidth;
          position(
            Math.max(0, Math.min(vp.width - w, x + px - sx)),
            Math.max(
              note.size * 0.95,
              Math.min(vp.height - note.size * 0.25, y + py - sy),
            ),
          );
        };
      };
      grip.onlostpointercapture = () => {
        grip.onpointermove = null;
      };
      field.onkeydown = (e) => {
        if (e.isComposing) return;
        if (e.key === "Escape") cancelled = true;
        if (e.key === "Escape" || e.key === "Enter") {
          e.preventDefault();
          field.blur();
        }
      };
      field.onblur = () => {
        if (refreshDialog.open) return;
        remove.remove();
        grip.remove();
        field.remove();
        select(mode);
        if (page !== list[at]) return;
        if (cancelled || (!original && !field.value.trim())) {
          redraw();
          return;
        }
        note.text = field.value;
        const next = list.slice();
        const marks = page.marks.slice();
        if (original) {
          if (!note.text.trim()) marks.splice(index, 1);
          else {
            const matrix = new DOMMatrix(vp.transform).multiply(
              new DOMMatrix(original.inverse),
            );
            const anchor = matrix.transformPoint(
              new DOMPoint(...original.points[0]),
            );
            const delta = new DOMMatrix(vp.transform)
              .inverse()
              .transformPoint(
                new DOMPoint(
                  note.points[0][0] - anchor.x,
                  note.points[0][1] - anchor.y,
                  0,
                  0,
                ),
              );
            if (note.text === original.text && !delta.x && !delta.y) {
              redraw();
              return;
            }
            const inverse = original.inverse.slice();
            inverse[4] += delta.x;
            inverse[5] += delta.y;
            marks[index] = { ...original, text: note.text, inverse };
          }
        } else marks.push(note);
        next[at] = { ...page, marks };
        // Keep the canvas in place so a second click can start another note.
        change(next, at, () => {
          page = next[at];
          syncThumbnails();
          $("undo").disabled = false;
          $("redo").disabled = true;
          redraw();
        });
      };
      paper.append(field, grip);
      field.focus({ preventScroll: true });
      if (original) field.select();
      $("hint").textContent = "Enter or click away to add text · Esc to cancel";
    }
    let mark, drag;
    // The picture's box in the space where it was drawn, keeping its shape.
    const imageBox = (item) => {
      const [x, y] = item.points[0],
        [u, v] = item.points.at(-1),
        scale = Math.min(
          Math.abs(x - u) / item.picture.width,
          Math.abs(y - v) / item.picture.height,
        ),
        left = Math.min(x, u),
        top = Math.min(y, v);
      return [
        left,
        top,
        left + scale * item.picture.width,
        top + scale * item.picture.height,
      ];
    };
    const toPage = (item) =>
      new DOMMatrix(vp.transform).multiply(new DOMMatrix(item.inverse));
    // Dragging a corner of a picture resizes it from the opposite corner.
    function startResize(e) {
      const pos = new DOMPoint(...point(e)),
        reach = (14 * vp.width) / c.getBoundingClientRect().width;
      for (let i = page.marks.length - 1; i >= 0; i--) {
        const item = page.marks[i];
        if (item.mode !== "Image" || picked?.uid !== page.uid || picked.i !== i)
          continue;
        const matrix = toPage(item),
          box = imageBox(item);
        for (const [cx, cy] of [
          [0, 0],
          [2, 0],
          [0, 2],
          [2, 2],
        ]) {
          const corner = matrix.transformPoint(
            new DOMPoint(box[cx], box[cy + 1]),
          );
          if (Math.hypot(corner.x - pos.x, corner.y - pos.y) > reach) continue;
          const fixed = [box[2 - cx], box[3 - cy]],
            sx = cx ? 1 : -1,
            sy = cy ? 1 : -1,
            { width, height } = item.picture;
          drag = {
            i,
            marks: page.marks.slice(),
            move(event) {
              const q = matrix
                  .inverse()
                  .transformPoint(new DOMPoint(...point(event))),
                scale = Math.max(
                  16 / Math.max(width, height),
                  Math.min(
                    Math.max(
                      ((q.x - fixed[0]) * sx) / width,
                      ((q.y - fixed[1]) * sy) / height,
                    ),
                    20,
                  ),
                ),
                x = fixed[0] + sx * scale * width,
                y = fixed[1] + sy * scale * height;
              this.marks[i] = {
                ...item,
                points: [
                  [fixed[0], fixed[1]],
                  [x, y],
                ],
              };
              this.moved = true;
            },
          };
          c.setPointerCapture(e.pointerId);
          return true;
        }
      }
    }
    // Over a corner handle the pointer shows which way that corner resizes.
    function handleCursor(e) {
      if (mode !== "Move" || picked?.uid !== page.uid) return "";
      const item = page.marks[picked.i];
      if (item?.mode !== "Image") return "";
      const pos = new DOMPoint(...point(e)),
        reach = (14 * vp.width) / c.getBoundingClientRect().width,
        matrix = toPage(item),
        box = imageBox(item),
        middle = matrix.transformPoint(
          new DOMPoint((box[0] + box[2]) / 2, (box[1] + box[3]) / 2),
        );
      for (const [cx, cy] of [
        [0, 0],
        [2, 0],
        [0, 2],
        [2, 2],
      ]) {
        const corner = matrix.transformPoint(
          new DOMPoint(box[cx], box[cy + 1]),
        );
        if (Math.hypot(corner.x - pos.x, corner.y - pos.y) <= reach)
          return (corner.x - middle.x) * (corner.y - middle.y) > 0
            ? "nwse-resize"
            : "nesw-resize";
      }
      return "";
    }
    function startDrag(e, textOnly = false) {
      if (!textOnly && startResize(e)) return true;
      const pos = new DOMPoint(...point(e));
      for (let i = page.marks.length - 1; i >= 0; i--) {
        const item = page.marks[i];
        if (
          textOnly
            ? item.mode !== "Text"
            : !["Image", "Text", "Note"].includes(item.mode)
        )
          continue;
        const matrix = new DOMMatrix(vp.transform).multiply(
          new DOMMatrix(item.inverse),
        );
        const [x, y] = item.points[0];
        let start, end;
        if (item.mode === "Image") {
          const [u, v] = item.points.at(-1),
            scale = Math.min(
              Math.abs(x - u) / item.picture.width,
              Math.abs(y - v) / item.picture.height,
            );
          start = new DOMPoint(Math.min(x, u), Math.min(y, v));
          end = new DOMPoint(
            start.x + scale * item.picture.width,
            start.y + scale * item.picture.height,
          );
        } else {
          const ctx = c.getContext("2d");
          ctx.font = item.size + "px Arial";
          const padding = item.mode === "Note" ? 6 : 0;
          start = new DOMPoint(x - padding, y - item.size);
          end = new DOMPoint(
            x + ctx.measureText(item.text).width + padding,
            y + item.size * (padding ? 0.45 : 0.25),
          );
        }
        const a = matrix.transformPoint(start),
          b = matrix.transformPoint(end);
        const left = Math.min(a.x, b.x),
          right = Math.max(a.x, b.x),
          top = Math.min(a.y, b.y),
          bottom = Math.max(a.y, b.y);
        if (pos.x < left || pos.x > right || pos.y < top || pos.y > bottom)
          continue;
        if (item.mode === "Image") picked = { uid: page.uid, i };
        drag = {
          i,
          anchor: matrix.transformPoint(new DOMPoint(x, y)),
          marks: page.marks.slice(),
          move(event) {
            const [px, py] = point(event),
              dx = Math.max(-left, Math.min(vp.width - right, px - pos.x)),
              dy = Math.max(-top, Math.min(vp.height - bottom, py - pos.y));
            const delta = new DOMMatrix(vp.transform)
              .inverse()
              .transformPoint(new DOMPoint(dx, dy, 0, 0));
            const inverse = item.inverse.slice();
            inverse[4] += delta.x;
            inverse[5] += delta.y;
            this.marks[i] = { ...item, inverse };
            this.moved = Math.hypot(dx, dy) > 0.1;
          },
        };
        c.setPointerCapture(e.pointerId);
        return true;
      }
      if (!textOnly && picked) {
        picked = null;
        redraw();
      }
    }
    const point = (e) => {
      const r = c.getBoundingClientRect();
      return [
        ((e.clientX - r.left) * vp.width) / r.width,
        ((e.clientY - r.top) * vp.height) / r.height,
      ];
    };
    function handles(marks) {
      const ctx = c.getContext("2d"),
        size = (9 * vp.width) / c.getBoundingClientRect().width;
      ctx.save();
      ctx.scale(c.width / vp.width, c.height / vp.height);
      for (const [n, item] of marks.entries()) {
        if (item.mode !== "Image" || picked?.uid !== page.uid || picked.i !== n)
          continue;
        const matrix = toPage(item),
          box = imageBox(item),
          corners = [
            [box[0], box[1]],
            [box[2], box[1]],
            [box[0], box[3]],
            [box[2], box[3]],
          ].map((q) => matrix.transformPoint(new DOMPoint(...q)));
        ctx.strokeStyle = "#0a84ff";
        ctx.lineWidth = size / 6;
        ctx.setLineDash([size / 2, size / 3]);
        const [a, b, d, f] = corners;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(f.x, f.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#fff";
        for (const q of corners) {
          ctx.beginPath();
          ctx.rect(q.x - size / 2, q.y - size / 2, size, size);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    function redraw() {
      c.getContext("2d").drawImage(base, 0, 0);
      const shown = drag ? { marks: drag.marks } : page;
      overlay(c, shown, vp, mark);
      if (mode === "Move") handles(shown.marks);
      drawLinks(c.getContext("2d"), page, vp);
    }
    function commit() {
      rememberMark(mark, page.marks);
      update({ marks: [...page.marks, mark] });
    }
    c.onpointerdown = (e) => {
      if (mode === "Pan") return;
      if (mode === "Edit") {
        if (e.isPrimary && !e.button) startDrag(e, true);
        return;
      }
      if (!e.isPrimary || e.button) return;
      if (mode === "Move") return startDrag(e);
      if (mode === "FormEdit") return;
      if (mode === "Link")
        return placeLink(e, paper, page, vp, point, list, update);
      if (["FormInput", "FormCheck", "FormChoice"].includes(mode))
        return placeField(e, mode, paper, page, vp, point, submitField);
      if (mode === "Text" || mode === "FormText") {
        $("inlineText")?.blur();
        if (startDrag(e, true)) return;
      }
      const inverse = Array.from(
        new DOMMatrix(vp.transform).inverse().toFloat64Array(),
      );
      mark = {
        points: [point(e)],
        inverse: [
          inverse[0],
          inverse[1],
          inverse[4],
          inverse[5],
          inverse[12],
          inverse[13],
        ],
        mode,
        color: $("color").value,
        size: Math.min(100, Math.max(6, +$("size").value)),
        picture: mode === "Image" ? picture : null,
      };
      const symbol = { FormTick: "✓", FormCross: "×", FormDot: "●" }[mode];
      if (symbol) {
        mark.mode = "Text";
        mark.text = symbol;
        commit();
        mark = null;
        return;
      }
      if (mode === "Text" || mode === "Note" || mode === "FormText") {
        if (mode === "FormText") mark.mode = "Text";
        e.preventDefault();
        const note = mark;
        mark = null;
        typeHere(note);
      } else c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      if (!drag && !mark && e.pointerType === "mouse")
        c.style.cursor = handleCursor(e);
      if (drag && e.isPrimary) {
        drag.move(e);
        redraw();
        return;
      }
      if (mark && e.isPrimary) {
        mark.points.push(point(e));
        redraw();
      }
    };
    c.onpointerup = (e) => {
      if (drag && e.isPrimary) {
        drag.move(e);
        const done = drag;
        drag = null;
        if (done.moved) update({ marks: done.marks });
        else if (page.marks[done.i].text) {
          typeHere(
            { ...page.marks[done.i], points: [[done.anchor.x, done.anchor.y]] },
            done.i,
          );
        } else redraw();
        return;
      }
      if (mark && e.isPrimary) {
        mark.points.push(point(e));
        if (mark.mode === "Image") {
          select("Move");
          const [x, y] = mark.points[0],
            [u, v] = mark.points.at(-1);
          if (Math.abs(u - x) < 2 || Math.abs(v - y) < 2) {
            const w = Math.min(
                vp.width * 0.28,
                (vp.height * 0.22 * mark.picture.width) / mark.picture.height,
              ),
              h = (w * mark.picture.height) / mark.picture.width;
            const left = Math.min(x, vp.width - w),
              top = Math.min(y, vp.height - h);
            mark.points = [
              [left, top],
              [left + w, top + h],
            ];
          }
        }
        if (mark.mode === "Image")
          picked = { uid: page.uid, i: page.marks.length };
        commit();
        mark = null;
      }
    };
    c.onpointercancel = () => {
      drag = null;
      mark = null;
      redraw();
    };
    redraw();
    $("stage").append(paper);
    shown = { tab: active, at, grid: false };
    if (keep) stage.scrollTo(keep[0], keep[1]);
    if (mode === "Link")
      mountLinks(paper, page, vp, list, update, (index) => {
        at = index;
        render();
        $("stage").scrollTo(0, 0);
      });
    if (mode === "FormEdit") {
      try {
        mountFields(paper, page, vp, submitField);
      } catch (error) {
        console.error(error);
        $("msg").textContent = "Could not read fields on this page.";
      }
    }
    if (mode === "Edit")
      mountTextEditor(paper, page, vp, loadView, (next) => {
        if (id === version && list[at] === page) update(next);
      });
  } catch (e) {
    if (id === version) {
      console.error(e);
      $("msg").textContent = "Unable to render this page.";
    }
  }
}
async function exportPdf(pages, tab = active) {
  if (tab.readOnly) throw Error("This PDF is view only.");
  const protect = tab.protect;
  const out = await PDFDocument.create();
  let font;
  const copied = await copyWithForms(out, pages);
  for (const [i, p] of pages.entries()) {
    const dest = copied[i];
    out.addPage(dest);
    dest.setRotation(degrees(p.angle));
    writeLinks(out, dest, p, pages, copied);
    if (!p.marks.length && !p.links?.length) continue;
    const vp = (await p.view.getPage(p.n + 1)).getViewport({
        scale: 1,
        rotation: 0,
      }),
      c = canvas(),
      s = Math.min(2, 4096 / Math.max(vp.width, vp.height));
    c.width = Math.ceil(vp.width * s);
    c.height = Math.ceil(vp.height * s);
    const [x, y, r, t] = vp.viewBox;
    // Flush each run of raster annotations before the next text object to preserve stacking order.
    let batch = [];
    async function flush(withLinks = false) {
      if (!batch.length && !withLinks) return;
      c.getContext("2d").clearRect(0, 0, c.width, c.height);
      overlay(c, { marks: batch }, vp);
      if (withLinks) drawLinks(c.getContext("2d"), p, vp);
      batch = [];
      dest.drawImage(await out.embedPng(c.toDataURL()), {
        x,
        y,
        width: r - x,
        height: t - y,
      });
    }
    for (const m of p.marks) {
      if (m.mode !== "Text") {
        batch.push(m);
        continue;
      }
      font ??= await out.embedFont(StandardFonts.Helvetica);
      try {
        font.encodeText(m.text);
      } catch {
        batch.push(m);
        continue;
      }
      await flush();
      const transform = new DOMMatrix(m.inverse),
        point = transform.transformPoint(new DOMPoint(...m.points[0]));
      const color = rgb(
        ...m.color
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16) / 255),
      );
      dest.drawText(m.text, {
        font,
        color,
        x: point.x,
        y: point.y,
        size: m.size * Math.hypot(transform.a, transform.b),
        rotate: degrees((Math.atan2(transform.b, transform.a) * 180) / Math.PI),
      });
    }
    await flush(p.links?.some((l) => l.label));
  }
  const result = await out.save();
  return protect ? protect(result) : result;
}
setupShare(() => ({ pages: list, name: active.name, tab: active }), exportPdf);
let toastTimer;
function notify(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 5000);
}
// Delete removes the picture you selected by clicking it.
window.addEventListener("keydown", (e) => {
  if (!["Delete", "Backspace"].includes(e.key) || !picked || mode !== "Move")
    return;
  if (
    e.target.closest?.("input,textarea,select,[contenteditable],dialog[open]")
  )
    return;
  const page = list[at];
  if (page?.uid !== picked.uid || page.marks[picked.i]?.mode !== "Image") {
    picked = null;
    return;
  }
  e.preventDefault();
  const i = picked.i;
  picked = null;
  update({ marks: page.marks.filter((_, n) => n !== i) });
});
const toggleFullscreen = () =>
  (document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
  )?.catch(() => notify("Full screen isn't available in this browser."));
$("fullscreen").onclick = toggleFullscreen;
setupTools({
  current: () => active,
  exportPdf,
  loadView,
  protect(tab, protector) {
    tab.protect = protector;
    tab.announce = !!protector;
    tab.saved = null; // The saved copy no longer matches.
    markChanges(tab);
    if (tab === active) render();
    notify(
      protector
        ? "Password set. See “Protected” at the top right. Saved copies will need it."
        : "Password removed. Save the PDF to make an unprotected copy.",
    );
  },
});
setupShareApp();
setupCompare({
  tabs,
  active: () => active,
  preview: (page, w, h, valid) => previewCanvas(page, w, h, valid),
  open: (files) => open(files),
});
setupBackup({
  recent: {
    files: rememberFiles.files,
    keeping: rememberFiles.keeping,
    keep: rememberFiles.keep,
    add: rememberFiles,
  },
  notify,
});
setupPageTools({
  current: () => active,
  exportPdf,
  openTab: openCopies,
  readFile: (f) => readFile(f, true),
  notify,
});
setupWatermark({
  current: () => active,
  async pageImage(tab) {
    const page = tab.list[tab.at],
      pdf = await page.view.getPage(page.n + 1),
      { width, height } = pdf.getViewport({ scale: 1, rotation: page.angle }),
      scale = Math.min(520 / width, 640 / height),
      c = await previewCanvas(
        {
          ...page,
          marks: page.marks.filter((m) => m.mode !== "Watermark"),
        },
        width * scale,
        height * scale,
        () => true,
      );
    return { canvas: c, scale: c.width / width, width, height };
  },
  async apply(tab, options, indexes) {
    const before = tab.list;
    const next = await Promise.all(
      before.map(async (page, i) => {
        if (!indexes.has(i)) return page;
        const pdf = await page.view.getPage(page.n + 1),
          vp = pdf.getViewport({ scale: 1, rotation: page.angle }),
          t = new DOMMatrix(vp.transform).inverse();
        const mark = {
          ...options,
          mode: "Watermark",
          points: [[0, 0]],
          inverse: [t.a, t.b, t.c, t.d, t.e, t.f],
          width: vp.width,
          height: vp.height,
        };
        return { ...page, marks: [...withoutWatermark(page), mark] };
      }),
    );
    if (tab !== active || list !== before) return;
    change(next);
    notify(
      `Watermark added to ${indexes.size} page${indexes.size > 1 ? "s" : ""}. Undo reverses it.`,
    );
  },
  remove(tab) {
    if (tab !== active) return;
    if (!list.some((p) => p.marks.some((m) => m.mode === "Watermark")))
      return notify("There's no watermark that you can remove.");
    change(list.map((p) => ({ ...p, marks: withoutWatermark(p) })));
  },
});
function withoutWatermark(page) {
  return page.marks.filter((m) => m.mode !== "Watermark");
}
let printing = false;
async function printDocument() {
  if (printing || !active) return;
  if (active.readOnly)
    return notify("This view-only PDF can't be printed here.");
  printing = true;
  $("inlineText")?.blur();
  const tab = active;
  try {
    notify("Preparing to print…");
    const view = await loadView(
      await exportPdf(tab.list, { ...tab, protect: null }),
    );
    await printPages(view, (n) =>
      notify(`Preparing page ${n} of ${view.numPages}…`),
    );
    $("toast").hidden = true;
    await view.loadingTask.destroy();
  } catch (error) {
    console.error(error);
    notify("Could not print this PDF.");
  } finally {
    printing = false;
  }
}
$("print").onclick = printDocument;
window.addEventListener("keydown", (e) => {
  if (!active || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  if (e.key.toLowerCase() !== "p") return;
  e.preventDefault();
  printDocument();
});
async function save(pages) {
  const tab = active,
    full = pages === list;
  try {
    const name =
      (full ? tab.name : pages[0].name).replace(/\.pdf$/i, "") + "-edited.pdf";
    downloadFile(
      new File([await exportPdf(pages)], name, { type: "application/pdf" }),
    );
    if (full) {
      tab.saved = pages;
      tab.announce = false;
      markChanges(tab);
      if (tab === active) showProtection(tab);
    }
  } catch (e) {
    console.error(e);
    $("msg").textContent = "Export failed. Try saving a single page.";
  }
}
$("save").onclick = () => save(list);
$("split").onclick = () => save([list[at]]);
