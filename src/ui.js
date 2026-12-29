import "./tooltips.js";
import "./install.js";
import {
  createElement,
  Columns2,
  FilePenLine,
  LockKeyhole,
  MonitorDown,
  Hand,
  LayoutList,
  RefreshCw,
  Undo,
  Share2,
  Package,
  Link2,
  ClipboardList,
  Settings2,
  Check,
  Dot,
  SquareCheck,
  ChevronDown as SelectIcon,
  RectangleEllipsis,
  ArrowLeft as Back,
  ChevronDown,
  FileDown as DropIcon,
  ListX,
  TextCursorInput,
  LayoutGrid,
  PanelLeft,
  Library,
  Shapes,
  RectangleHorizontal,
  Circle,
  Minus as LineIcon,
  MoveUpRight,
  StickyNote,
  Move,
  FilePlus,
  Search,
  Replace,
  ReplaceAll,
  CornerDownRight,
  X,
  Minus,
  Plus,
  MoveHorizontal,
  ChevronLeft,
  ChevronRight,
  Download,
  Moon,
  Sun,
  Save,
  FolderOpen,
  FilePlus2,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Trash2,
  FileDown,
  Type,
  PenLine,
  Highlighter,
  Image,
  Undo2,
  Redo2,
  Sheet,
  FileText,
  FileImage,
  FileType,
  Maximize,
  Printer,
  Stamp,
  RotateCcw,
  Scissors,
  Heart,
  ArchiveRestore,
  Send,
  Upload,
  HardDriveDownload,
  FileOutput,
  Merge,
  FileWarning,
  ShieldCheck,
  WifiOff,
  Code,
  BookOpen,
} from "lucide";
const el = (s) => document.querySelector(s);
const svg = (icon) => createElement(icon, { "aria-hidden": "true" });
for (const [selector, icon] of Object.entries({
  strong: FilePenLine,
  "#passwordCancel": X,
  "#passwordOpen": FolderOpen,
  "label[for=pdfPassword]": LockKeyhole,
  "#install": MonitorDown,
  "#updateTop": RefreshCw,
  "#installApp": MonitorDown,
  "#shortcut": Download,
  "#closeInstall": X,
  "#pan": Hand,
  "#allTools": LayoutList,
  "#stay": Undo,
  "#refreshNow": RefreshCw,
  "#offline": Download,
  "#save": Save,
  "#share": Share2,
  "#closeShare": X,
  "#sendFile": Share2,
  "#prepareShare": Package,
  "#shareDownload": Download,
  "#start": FolderOpen,
  "#link": Link2,
  "#deleteLink": Trash2,
  "#cancelLink": X,
  "#applyLink": Check,
  "#forms": ClipboardList,
  "#editFields": Settings2,
  "#finishForms": Back,
  "#formText": Type,
  "#tick": Check,
  "#cross": X,
  "#dot": Dot,
  "#newText": RectangleEllipsis,
  "#newCheck": SquareCheck,
  "#newChoice": SelectIcon,
  "#deleteField": Trash2,
  "#cancelField": X,
  "#applyField": Check,
  "#recentSignature": ChevronDown,
  "#recentImage": ChevronDown,
  "#clearRecent": ListX,
  "#dropArea": DropIcon,
  "#newTab": FolderOpen,
  "#overview": LayoutGrid,
  "#togglePages": PanelLeft,
  "#zoomIn": Plus,
  "#zoomOut": Minus,
  "#fit": MoveHorizontal,
  "#prevGroup": ChevronLeft,
  "#nextGroup": ChevronRight,
  "#append": FilePlus2,
  "#blank": FilePlus,
  "#find": Search,
  "#search": Search,
  "#replace": Replace,
  "#replaceAll": ReplaceAll,
  "#jump": CornerDownRight,
  "#closeFind": X,
  "#closeShapes": X,
  "#shapes": Shapes,
  "[data-mode=Move]": Move,
  "[data-mode=Note]": StickyNote,
  "[data-mode=Rectangle]": RectangleHorizontal,
  "[data-mode=Ellipse]": Circle,
  "[data-mode=Line]": LineIcon,
  "[data-mode=Arrow]": MoveUpRight,
  "#left": ArrowLeft,
  "#right": ArrowRight,
  "#rotate": RotateCw,
  "#remove": Trash2,
  "#split": FileDown,
  "[data-mode=Text]": Type,
  "[data-mode=Edit]": TextCursorInput,
  "[data-mode=Pen]": PenLine,
  "[data-mode=Highlight]": Highlighter,
  "#insert": Image,
  "#reuse": Library,
  "#closeLibrary": X,
  "#undo": Undo2,
  "#redo": Redo2,
  "#fullscreen": Maximize,
  "#print": Printer,
  "#resetOrder": RotateCcw,
  "#shareApp": Heart,
  "#backup": ArchiveRestore,
  "#compare": Columns2,
  "#cmpOpen": FolderOpen,
  "#cmpClose": X,
  "#pickFolder": FolderOpen,
  "#testTelegram": Send,
  "#restoreBackup": Upload,
  "#backupNow": HardDriveDownload,
  "#closeBackup": Check,
  "#updateNow": RefreshCw,
  "#updateLater": X,
  "#extract": FileOutput,
  "#splitFiles": Scissors,
  "#mergeFiles": Merge,
  "#cancelPageTool": X,
  "#runPageTool": Check,
  "#addMergeFiles": FilePlus2,
  "#cancelMerge": X,
  "#runMerge": Check,
  "#watermark": Stamp,
  "#removeWatermark": Trash2,
  "#cancelWatermark": X,
  "#applyWatermark": Check,
  "#protectBadge": LockKeyhole,
  "#aboutLogo": FilePenLine,
  "#aboutPrivate": ShieldCheck,
  "#aboutOffline": WifiOff,
  "#aboutOpen": Code,
  "#aboutDocs": BookOpen,
  "#aboutSource": Code,
  "#closeAbout": X,
  "#closeIcon": FileWarning,
  "#keepTab": Undo,
  "#discardTab": Trash2,
  "#toWord": FileText,
  "#toExcel": Sheet,
  "#toJpg": FileImage,
  "#toText": FileType,
  "#protect": LockKeyhole,
  "#removePassword": Trash2,
  "#cancelProtect": X,
  "#applyProtect": Check,
}))
  el(selector).prepend(svg(icon));
el("strong").after(el(".documents"));
const toolbar = el("#editor"),
  menu = el("#allTools");
function expandTools(expanded) {
  toolbar.classList.toggle("expanded", expanded);
  menu.setAttribute("aria-expanded", String(expanded));
  menu.setAttribute(
    "aria-label",
    expanded ? "Collapse tools" : "Show all tools",
  );
  toolbar.scrollTo(0, 0);
}
menu.onclick = () => expandTools(!toolbar.classList.contains("expanded"));
toolbar.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (button && button !== menu && toolbar.classList.contains("expanded"))
    expandTools(false);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && toolbar.classList.contains("expanded"))
    expandTools(false);
});
matchMedia("(max-width: 900px)").addEventListener("change", () =>
  expandTools(false),
);
for (const button of document.querySelectorAll(
  "nav button,section button,#newTab",
)) {
  button.title = button.textContent.trim();
  button.setAttribute("aria-label", button.title);
}
el("#start").onclick = el("#newTab").onclick = () => el("#files").click();
el("#append").onclick = () => el("#appendFiles").click();
el("#insert").onclick = () => el("#image").click();
el("#offline").setAttribute("aria-label", "Download offline app");
el("#offline").title = "Download offline app";
const toggle = el("#theme"),
  system = matchMedia("(prefers-color-scheme: dark)");
let choice;
try {
  choice = localStorage.getItem("pdfeditor.theme");
} catch {}
function apply() {
  const dark = choice ? choice === "dark" : system.matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const text = document.createElement("span");
  text.textContent = dark ? "Light mode" : "Dark mode";
  toggle.title = text.textContent;
  toggle.setAttribute("aria-label", text.textContent);
  toggle.replaceChildren(svg(dark ? Sun : Moon), text);
}
toggle.onclick = () => {
  choice = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  apply();
  try {
    localStorage.setItem("pdfeditor.theme", choice);
  } catch {}
};
system.addEventListener("change", apply);
apply();
