const help = {
  install: "Install the app or add a shortcut",
  pan: "Swipe the page without drawing or adding text",
  share: "Share a PDF, ZIP or password-protected ZIP",
  link: "Link to a website, email address, phone number or PDF page",
  forms: "Fill a page or create interactive PDF fields",
  editFields: "Click an outlined field to change it",
  formText: "Type directly on a printed form",
  tick: "Place a check mark",
  cross: "Place a cross",
  dot: "Place a solid dot",
  newText: "Click or drag to add a fillable text box",
  newCheck: "Click or drag to add a checkbox",
  newChoice: "Click or drag to add a dropdown list",
  finishForms: "Return to the editing tools",
  start: "Open one or more PDFs in separate tabs",
  newTab: "Open another PDF in a new tab",
  save: "Download a copy of the current PDF",
  offline: "Download the editor for offline use",
  blank: "Insert a blank page after this page",
  append: "Add PDFs or images to the end of this document",
  rotate: "Rotate this page 90° clockwise",
  remove: "Delete the current page",
  split: "Download just this page",
  left: "Move this page earlier",
  right: "Move this page later",
  find: "Find and replace text in this tab",
  shapes: "Draw a rectangle, ellipse, line or arrow",
  insert: "Place a PNG or JPEG on the page",
  reuse: "Reuse signatures and images",
  undo: "Undo the last change",
  redo: "Redo the last undone change",
  fit: "Fit the page to the available width",
  zoomIn: "Zoom in by 10 percentage points",
  zoomOut: "Zoom out by 10 percentage points",
  Text: "Click to type or drag added text to move it",
  Edit: "Change or delete existing PDF text",
  Move: "Drag text, notes or images you added",
  Note: "Click the page to add a yellow note",
  Pen: "Draw or sign freehand",
  Highlight: "Drag over an area to highlight it",
  prevGroup: "Show the previous five pages",
  nextGroup: "Show the next five pages",
};
const tip = document.createElement("div");
tip.id = "toolTip";
tip.setAttribute("role", "tooltip");
tip.hidden = true;
document.body.append(tip);
let target, timer;
function hide() {
  clearTimeout(timer);
  tip.hidden = true;
  target?.removeAttribute("aria-describedby");
  target = null;
}
function show(button) {
  if (button === target) return;
  hide();
  target = button;
  if (button.title) {
    button.dataset.tip = button.title;
    button.removeAttribute("title");
  }
  timer = setTimeout(() => {
    if (!button.getClientRects().length) return hide();
    const label =
      button.getAttribute("aria-label") ||
      button.dataset.tip ||
      button.textContent.trim();
    let detail = help[button.id || button.dataset.mode];
    if (button.id === "togglePages")
      detail =
        button.getAttribute("aria-expanded") === "true"
          ? "Hide the page list"
          : "Show the page list";
    if (button.id === "overview")
      detail =
        button.getAttribute("aria-pressed") === "true"
          ? "Return to single-page editing"
          : "Browse five pages at a time";
    if (button.matches(".thumb,.preview"))
      detail = "Open this page for editing";
    if (button.disabled) detail = "Unavailable for the current page";
    tip.replaceChildren();
    const name = document.createElement("b");
    name.textContent = label;
    tip.append(name);
    if (detail) tip.append(detail);
    (button.closest("dialog") || document.body).append(tip);
    tip.hidden = false;
    button.setAttribute("aria-describedby", tip.id);
    const r = button.getBoundingClientRect(),
      w = tip.offsetWidth,
      h = tip.offsetHeight;
    tip.style.left =
      Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width - w) / 2)) +
      "px";
    tip.style.top =
      Math.max(
        6,
        r.bottom + h + 14 < innerHeight ? r.bottom + 7 : r.top - h - 7,
      ) + "px";
  }, 320);
}
const control = (e) =>
  e.target.closest?.('button:not(.pdf-run, [role="menuitem"]),a#offline');
document.addEventListener(
  "pointerover",
  (e) => {
    const b = control(e);
    if (b && e.pointerType !== "touch" && !e.buttons) show(b);
  },
  true,
);
document.addEventListener(
  "pointerout",
  (e) => {
    if (
      target &&
      target.contains(e.target) &&
      !target.contains(e.relatedTarget)
    )
      hide();
  },
  true,
);
document.addEventListener("focusin", (e) => {
  const b = control(e);
  if (b?.matches(":focus-visible")) show(b);
});
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && !tip.hidden) {
      e.preventDefault();
      hide();
    }
  },
  true,
);
for (const event of [
  "pointerdown",
  "focusout",
  "scroll",
  "close",
  "resize",
  "blur",
])
  window.addEventListener(event, hide, true);
