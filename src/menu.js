import {
  createElement,
  File,
  FilePenLine,
  Eye,
  SquarePlus,
  Files,
  CircleHelp,
  FolderOpen,
  FilePlus2,
  Save,
  FileDown,
  Share2,
  X,
  Download,
  MonitorDown,
  Undo2,
  Redo2,
  Search,
  TextCursorInput,
  Move,
  Library,
  Plus,
  Minus,
  MoveHorizontal,
  PanelLeft,
  LayoutGrid,
  SunMoon,
  Type,
  Image,
  Shapes,
  StickyNote,
  Highlighter,
  PenLine,
  Link2,
  ClipboardList,
  FilePlus,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Trash2,
  Info,
  BookOpen,
  Wrench,
  FileText,
  Sheet,
  FileImage,
  FileType,
  LockKeyhole,
  Maximize,
  Printer,
  Stamp,
  Merge,
  Scissors,
  FileOutput,
  ArchiveRestore,
  Columns2,
} from "lucide";
const docs = "https://github.com/alternat0r/pdfeditor/blob/main/docs/README.md";
const $ = (id) => document.getElementById(id);
const svg = (icon) => createElement(icon, { "aria-hidden": "true" });
// Items press the existing controls, so both always behave the same way.
// Need: "" always, "doc" an open PDF, "edit" an open PDF that isn't view only.
const menus = [
  [
    "File",
    File,
    [
      ["Open PDF…", FolderOpen, "#files"],
      ["Merge PDF or image…", FilePlus2, "#appendFiles", "edit"],
      ["Merge several files…", Merge, "#mergeFiles"],
      null,
      ["Save PDF", Save, "#save", "edit"],
      ["Save this page", FileDown, "#split", "edit"],
      ["Share…", Share2, "#share", "edit"],
      ["Print… (Ctrl+P)", Printer, "#print", "edit"],
      null,
      ["Backup and restore…", ArchiveRestore, "#backup"],
      ["Close PDF", X, ".doc-tab[aria-pressed=true] + .close-tab", "doc"],
      null,
      ["Download offline app", Download, "#offline"],
      ["Install app…", MonitorDown, "#install"],
    ],
  ],
  [
    "Edit",
    FilePenLine,
    [
      ["Undo", Undo2, "#undo", "edit"],
      ["Redo", Redo2, "#redo", "edit"],
      null,
      ["Find & replace…", Search, "#find", "edit"],
      ["Edit text", TextCursorInput, "#editingTools [data-mode=Edit]", "edit"],
      ["Move text or image", Move, "#editingTools [data-mode=Move]", "edit"],
      ["Signatures and images…", Library, "#reuse", "edit"],
    ],
  ],
  [
    "View",
    Eye,
    [
      ["Zoom in", Plus, "#zoomIn", "doc"],
      ["Zoom out", Minus, "#zoomOut", "doc"],
      ["Fit width", MoveHorizontal, "#fit", "doc"],
      null,
      ["Page thumbnails", PanelLeft, "#togglePages", "doc"],
      ["5-page view", LayoutGrid, "#overview", "doc"],
      ["Compare side by side…", Columns2, "#compare"],
      null,
      ["Light or dark mode", SunMoon, "#theme"],
      ["Full screen (F12)", Maximize, "#fullscreen"],
    ],
  ],
  [
    "Insert",
    SquarePlus,
    [
      ["Text", Type, "#editingTools [data-mode=Text]", "edit"],
      ["Image…", Image, "#insert", "edit"],
      ["Shapes…", Shapes, "#shapes", "edit"],
      ["Annotation", StickyNote, "#editingTools [data-mode=Note]", "edit"],
      ["Highlight", Highlighter, "#editingTools [data-mode=Highlight]", "edit"],
      ["Pen / Sign", PenLine, "#editingTools [data-mode=Pen]", "edit"],
      ["Link", Link2, "#link", "edit"],
      ["Form fields", ClipboardList, "#forms", "edit"],
    ],
  ],
  [
    "Page",
    Files,
    [
      ["Insert blank page", FilePlus, "#blank", "edit"],
      ["Move earlier", ArrowLeft, "#left", "edit"],
      ["Move later", ArrowRight, "#right", "edit"],
      ["Rotate", RotateCw, "#rotate", "edit"],
      null,
      ["Extract pages…", FileOutput, "#extract", "edit"],
      ["Split PDF…", Scissors, "#splitFiles", "edit"],
      null,
      ["Delete page", Trash2, "#remove", "edit"],
    ],
  ],
  [
    "Tools",
    Wrench,
    [
      ["Convert to Word", FileText, "#toWord", "edit"],
      ["Convert to Excel", Sheet, "#toExcel", "edit"],
      ["Convert to JPG", FileImage, "#toJpg", "edit"],
      ["Convert to Text", FileType, "#toText", "edit"],
      null,
      ["Add watermark…", Stamp, "#watermark", "edit"],
      ["Password protect…", LockKeyhole, "#protect", "edit"],
    ],
  ],
  [
    "Help",
    CircleHelp,
    [
      ["Documentation", BookOpen, "#docs"],
      ["About pdfeditor", Info, "#about"],
    ],
  ],
];

const bar = document.createElement("div");
bar.id = "menubar";
bar.setAttribute("role", "menubar");
document.querySelector("header strong").after(bar);
const titles = [];

function available(selector, need) {
  const editor = $("editor"),
    target = document.querySelector(selector);
  if (selector === "#about" || selector === "#docs") return true;
  if (!target || target.disabled) return false;
  if (need && editor.hidden) return false;
  if (need === "edit" && editor.classList.contains("readOnly")) return false;
  // Save, Share, Install and the offline link use "hidden" to mean unavailable.
  return target.type === "file" || !target.hidden;
}
function run(selector) {
  if (selector === "#about") return $("aboutDialog").showModal();
  if (selector === "#docs") return window.open(docs, "_blank", "noopener");
  // Tools need the single page, so leave the 5-page view first.
  if (
    $("editor").classList.contains("overview") &&
    selector.startsWith("#editingTools")
  )
    $("overview").click();
  document.querySelector(selector).click();
}

for (const [name, icon, items] of menus) {
  const title = document.createElement("button"),
    panel = document.createElement("div"),
    label = document.createElement("span");
  title.type = "button";
  title.setAttribute("role", "menuitem");
  title.setAttribute("aria-haspopup", "menu");
  title.setAttribute("aria-expanded", "false");
  label.textContent = name;
  title.append(svg(icon), label);
  panel.id = "menu" + name;
  panel.className = "menu";
  panel.popover = "auto";
  panel.setAttribute("role", "menu");
  panel.setAttribute("aria-label", name);
  title.popoverTargetElement = panel;
  const entries = items.map((item) => {
    if (!item) return panel.appendChild(document.createElement("hr"));
    const [text, mark, selector, need = ""] = item,
      button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.append(svg(mark), text);
    button.onclick = () => {
      panel.hidePopover();
      run(selector);
    };
    panel.append(button);
    return { button, selector, need };
  });
  panel.addEventListener("beforetoggle", (e) => {
    if (e.newState !== "open") return;
    for (const { button, selector, need } of entries)
      if (selector) button.disabled = !available(selector, need);
    const rect = title.getBoundingClientRect();
    panel.style.top = rect.bottom + 2 + "px";
    panel.style.left =
      Math.max(6, Math.min(innerWidth - 246, rect.left)) + "px";
  });
  panel.addEventListener("toggle", (e) => {
    title.setAttribute("aria-expanded", String(e.newState === "open"));
  });
  let hovered = false;
  title.onpointerenter = (e) => {
    const open = bar.querySelector(".menu:popover-open");
    if (e.pointerType !== "mouse" || !open || open === panel) return;
    panel.showPopover();
    hovered = true;
  };
  title.onpointerleave = () => (hovered = false);
  // The click that follows a hover must not close the menu it just opened.
  title.onclick = (e) => {
    if (hovered && panel.matches(":popover-open")) e.preventDefault();
    hovered = false;
  };
  titles.push(title);
  bar.append(title, panel);
}

bar.addEventListener("keydown", (e) => {
  const panel = e.target.closest(".menu"),
    open = panel || bar.querySelector(".menu:popover-open"),
    index = titles.indexOf(
      panel ? panel.previousElementSibling : e.target.closest("button"),
    );
  if (index < 0) return;
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (step) {
    const next = titles[(index + step + titles.length) % titles.length];
    next.focus();
    if (open) {
      next.popoverTargetElement.showPopover();
      next.popoverTargetElement.querySelector("button:enabled")?.focus();
    }
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const target = titles[index].popoverTargetElement;
    if (!panel) target.showPopover();
    const items = [...target.querySelectorAll("button:enabled")],
      at = items.indexOf(document.activeElement),
      down = e.key === "ArrowDown";
    items[
      at < 0
        ? down
          ? 0
          : items.length - 1
        : (at + (down ? 1 : -1) + items.length) % items.length
    ]?.focus();
  } else return;
  e.preventDefault();
});

$("closeAbout").onclick = () => $("aboutDialog").close();
