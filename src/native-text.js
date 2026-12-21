import { init } from "@embedpdf/pdfium";
import { copyWithForms } from "./copy-forms.js";
import wasmBinary from "@embedpdf/pdfium/pdfium.wasm";
import { PDFDocument } from "pdf-lib";

let ready;
const cache = new WeakMap();
export function engine() {
  return (ready ??= init({ wasmBinary }).then((m) => {
    m.PDFiumExt_Init();
    return m;
  }));
}
function check(value) {
  if (!value) throw Error("The PDF engine could not safely edit this page.");
  return value;
}
// Keep the input buffer alive until PDFium closes the document. No WASM pointers escape this scope.
function withPage(m, bytes, fn) {
  const mem = m.pdfium,
    allocated = [];
  function alloc(n) {
    const p = check(mem._malloc(n));
    allocated.push(p);
    return p;
  }
  let doc, page;
  try {
    const input = alloc(bytes.length);
    mem.HEAPU8.set(bytes, input);
    doc = check(m.FPDF_LoadMemDocument(input, bytes.length, ""));
    page = check(m.FPDF_LoadPage(doc, 0));
    return fn({ m, mem, alloc, doc, page });
  } finally {
    if (page) m.FPDF_ClosePage(page);
    if (doc) m.FPDF_CloseDocument(doc);
    for (const p of allocated) mem._free(p);
  }
}
function readRuns({ m, mem, alloc, page }) {
  const runs = [],
    bounds = alloc(16),
    decoder = new TextDecoder("utf-16le");
  const text = check(m.FPDFText_LoadPage(page));
  try {
    for (let i = 0, n = m.FPDFPage_CountObjects(page); i < n; i++) {
      const obj = m.FPDFPage_GetObject(page, i);
      if (
        !obj ||
        m.FPDFPageObj_GetType(obj) !== 1 ||
        m.FPDFTextObj_GetTextRenderMode(obj) === 3
      )
        continue;
      const length = m.FPDFTextObj_GetText(obj, text, 0, 0);
      if (length <= 2 || length > 200000) continue;
      const buffer = alloc(length);
      if (m.FPDFTextObj_GetText(obj, text, buffer, length) !== length) continue;
      const value = decoder.decode(
        mem.HEAPU8.subarray(buffer, buffer + length - 2),
      );
      if (!value.trim() || /[\x00-\x1f\ufffd]/.test(value)) continue;
      if (
        !m.FPDFPageObj_GetBounds(
          obj,
          bounds,
          bounds + 4,
          bounds + 8,
          bounds + 12,
        )
      )
        continue;
      const rect = Array.from(mem.HEAPF32.subarray(bounds / 4, bounds / 4 + 4));
      if (rect.every(Number.isFinite)) runs.push({ index: i, value, rect });
    }
    return runs;
  } finally {
    m.FPDFText_ClosePage(text);
  }
}
async function inspect(page) {
  const m = await engine(),
    single = await PDFDocument.create();
  const [copy] = await copyWithForms(single, [page]);
  single.addPage(copy);
  const bytes = await single.save();
  return { bytes, runs: withPage(m, bytes, readRuns) };
}
function modify({ m, mem, alloc, page, doc }, run, value, substitute) {
  const original = check(m.FPDFPage_GetObject(page, run.index));
  check(m.FPDFPageObj_GetType(original) === 1);
  const ptr = alloc(2 * (value.length + 1));
  for (let i = 0; i < value.length; i++)
    mem.HEAPU16[ptr / 2 + i] = value.charCodeAt(i);
  mem.HEAPU16[ptr / 2 + value.length] = 0;
  if (value && !substitute) {
    check(m.FPDFText_SetText(original, ptr));
  } else {
    if (value) {
      if (/[^ -~]/.test(value))
        throw Error("Helvetica fallback supports basic Latin characters only.");
      const matrix = alloc(24),
        size = alloc(4),
        color = alloc(16);
      check(m.FPDFPageObj_GetMatrix(original, matrix));
      check(m.FPDFTextObj_GetFontSize(original, size));
      const replacement = check(
        m.FPDFPageObj_NewTextObj(doc, "Helvetica", mem.HEAPF32[size / 4]),
      );
      try {
        check(m.FPDFText_SetText(replacement, ptr));
        check(m.FPDFPageObj_SetMatrix(replacement, matrix));
        if (
          m.FPDFPageObj_GetFillColor(
            original,
            color,
            color + 4,
            color + 8,
            color + 12,
          )
        )
          check(
            m.FPDFPageObj_SetFillColor(
              replacement,
              ...mem.HEAPU32.slice(color / 4, color / 4 + 4),
            ),
          );
        check(m.FPDFPage_InsertObjectAtIndex(page, replacement, run.index));
      } catch (error) {
        m.FPDFPageObj_Destroy(replacement);
        throw error;
      }
    }
    check(m.FPDFPage_RemoveObject(page, original));
    m.FPDFPageObj_Destroy(original);
  }
  check(m.FPDFPage_GenerateContent(page));
  const writer = check(m.PDFiumExt_OpenFileWriter());
  try {
    check(m.PDFiumExt_SaveAsCopy(doc, writer));
    const length = check(m.PDFiumExt_GetFileWriterSize(writer)),
      out = alloc(length);
    check(m.PDFiumExt_GetFileWriterData(writer, out, length));
    return mem.HEAPU8.slice(out, out + length);
  } finally {
    m.PDFiumExt_CloseFileWriter(writer);
  }
}
async function edit(page, source, run, value, substitute, loadView) {
  const m = await engine();
  const bytes = withPage(m, source.bytes, (ctx) =>
    modify(ctx, run, value, substitute),
  );
  const runs = withPage(m, bytes, readRuns);
  const expected = source.runs
    .map((r) => (r === run ? value : r.value))
    .filter(Boolean);
  if (
    runs.length !== expected.length ||
    runs.some((r, i) => r.value !== expected[i])
  )
    throw Error(
      "The font could not reproduce that text. Try Helvetica or cancel.",
    );
  const src = await PDFDocument.load(bytes),
    view = await loadView(bytes.slice());
  const next = { ...page, src, n: 0, view };
  cache.set(next, Promise.resolve({ bytes, runs }));
  return next;
}
export async function mountTextEditor(paper, page, vp, loadView, commit) {
  const layer = document.createElement("div");
  layer.className = "edit-layer";
  paper.append(layer);
  const status = document.getElementById("msg");
  status.textContent = "Reading text objects…";
  try {
    if (!cache.has(page)) cache.set(page, inspect(page));
    const source = await cache.get(page);
    if (!layer.isConnected) return;
    status.textContent = source.runs.length
      ? "Click outlined text to edit • Enter to apply • Esc to cancel"
      : "No editable text objects on this page. Scans and outlined lettering need OCR.";
    const matrix = new DOMMatrix(vp.transform);
    for (const run of source.runs) {
      const [left, bottom, right, top] = run.rect;
      const { x: x1, y: y1 } = matrix.transformPoint(
        new DOMPoint(left, bottom),
      );
      const { x: x2, y: y2 } = matrix.transformPoint(new DOMPoint(right, top));
      const button = document.createElement("button");
      button.className = "pdf-run";
      button.textContent = run.value;
      Object.assign(button.style, {
        left: (100 * Math.min(x1, x2)) / vp.width + "%",
        top: (100 * Math.min(y1, y2)) / vp.height + "%",
        width: (100 * Math.abs(x2 - x1)) / vp.width + "%",
        height: (100 * Math.abs(y2 - y1)) / vp.height + "%",
      });
      button.onclick = () => {
        if (layer.querySelector("form")) return;
        const form = document.createElement("form");
        form.className = "run-editor";
        form.innerHTML =
          '<input id="editExisting" aria-label="Edit original PDF text" autocomplete="off"><button type="submit">Apply</button><button type="button" class="fallback">Use Helvetica</button><button type="button" class="cancel">Cancel</button>';
        const guard = (e) => {
          if (
            form.contains(e.target) ||
            !form.isConnected ||
            e.target.closest("#refreshDialog")
          )
            return;
          if (e.target.closest("button,select,input,a,.thumb")) {
            e.preventDefault();
            e.stopPropagation();
            status.textContent = "Apply or cancel your text edit first.";
            field.focus({ preventScroll: true });
          }
        };
        const abort = new AbortController();
        for (const type of ["pointerdown", "click"])
          document.addEventListener(type, guard, {
            capture: true,
            signal: abort.signal,
          });
        const cleanup = new MutationObserver(() => {
          if (!form.isConnected) {
            abort.abort();
            cleanup.disconnect();
          }
        });
        cleanup.observe(document.getElementById("stage"), {
          subtree: true,
          childList: true,
        });
        const field = form.querySelector("input");
        field.value = run.value;
        const cancel = () => {
          form.remove();
          button.classList.remove("editing");
          status.textContent = "Click outlined text to edit.";
        };
        form.querySelector(".cancel").onclick = cancel;
        form.onkeydown = (e) => {
          if (e.key === "Escape" && !e.isComposing) cancel();
        };
        const apply = async (fallback) => {
          if (form.inert) return;
          const value = field.value.trim() ? field.value : "";
          if (value === run.value) {
            cancel();
            return;
          }
          form.inert = true;
          status.textContent = "Updating original text…";
          try {
            const next = await edit(
              page,
              source,
              run,
              value,
              fallback,
              loadView,
            );
            if (form.isConnected) commit(next);
          } catch (error) {
            if (form.isConnected) {
              form.inert = false;
              status.textContent = error.message;
              field.focus();
            }
          }
        };
        form.onsubmit = (e) => {
          e.preventDefault();
          apply(false);
        };
        form.querySelector(".fallback").onclick = () => apply(true);
        button.classList.add("editing");
        layer.append(form);
        const rect = button.getBoundingClientRect();
        const place = () => {
          form.style.left =
            Math.max(
              6,
              Math.min(rect.left, innerWidth - form.offsetWidth - 6),
            ) + "px";
          form.style.top =
            Math.max(
              6,
              rect.bottom + form.offsetHeight + 8 < innerHeight
                ? rect.bottom + 4
                : rect.top - form.offsetHeight - 4,
            ) + "px";
        };
        place();
        field.focus({ preventScroll: true });
        field.select();
        status.textContent =
          "Apply keeps the original font. Leave empty to delete. Longer text may overlap.";
      };
      layer.append(button);
    }
  } catch (error) {
    if (layer.isConnected) {
      console.error(error);
      status.textContent = "Cannot read editable PDF text on this page.";
    }
  }
}
