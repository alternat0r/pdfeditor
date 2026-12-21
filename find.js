import { copyWithForms } from "./copy-forms.js";
import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";
const $ = (id) => document.getElementById(id);
const streams = (page) => {
  const contents = page.node.Contents();
  return contents instanceof PDFArray
    ? contents.asArray().map((ref) => page.doc.context.lookup(ref))
    : contents
      ? [contents]
      : [];
};
function bytesToText(bytes) {
  let result = "";
  for (let i = 0; i < bytes.length; i += 8192)
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return result;
}
const raw = (stream) => bytesToText(decodePDFRawStream(stream).decode());
// Limit rewrites to simple, single-byte text operands. Skip complex streams instead of guessing at glyph codes.
function operands(page) {
  const fonts = page.node.Resources()?.lookup(PDFName.of("Font"));
  if (!fonts) return [];
  const parts = [];
  for (const [index, stream] of streams(page).entries()) {
    if (!(stream instanceof PDFRawStream)) continue;
    const data = raw(stream);
    const lex =
      /\s+|%[^\r\n]*|\((?:[^()\\]|\\[()\\])*\)|<[0-9a-fA-F\s]*>|\[|\]|\/?[^\s()[\]<>%/]+/y;
    let pos = 0,
      enabled = false,
      inArray = false,
      stack = [],
      args = [],
      tokens = [];
    while (pos < data.length) {
      lex.lastIndex = pos;
      const match = lex.exec(data);
      if (!match) return [];
      const value = match[0],
        start = pos;
      pos = lex.lastIndex;
      if (/^[\s%]/.test(value)) continue;
      if (value === "BI") return [];
      if (value === "[") {
        inArray = true;
        continue;
      }
      if (value === "]") {
        inArray = false;
        continue;
      }
      if (/^[/(<+\d.\-]/.test(value)) {
        args.push({ value, start, end: pos });
        continue;
      }
      if (inArray) return [];
      if (value === "q") stack.push(enabled);
      if (value === "Q") enabled = stack.pop() || false;
      if (value === "gs") enabled = false;
      if (value === "Tf") {
        const key = args[0]?.value || "";
        const font =
          key.startsWith("/") && fonts.lookup(PDFName.of(key.slice(1)));
        const field = (k) => font?.get?.(PDFName.of(k));
        enabled =
          String(field("Subtype")) === "/Type1" &&
          /^\/(Helvetica|Courier|Times)(-\w+)?$/.test(
            String(field("BaseFont")),
          ) &&
          (!field("Encoding") ||
            String(field("Encoding")) === "/WinAnsiEncoding") &&
          !field("ToUnicode");
      }
      if (enabled && ["Tj", "TJ", "'", '"'].includes(value))
        for (const arg of args) {
          const s = arg.value;
          if (!/^[<(]/.test(s)) continue;
          let text = s.slice(1, -1);
          if (s[0] === "<") {
            text = text.replace(/\s/g, "");
            if (text.length % 2) continue;
            text = text.replace(/../g, (h) =>
              String.fromCharCode(parseInt(h, 16)),
            );
          } else text = text.replace(/\\([()\\])/g, "$1");
          if (/^[ -~]+$/.test(text)) tokens.push({ ...arg, text, index });
        }
      args = [];
    }
    parts.push(...tokens);
  }
  return parts;
}
async function pageText(page) {
  const pdf = await page.view.getPage(page.n + 1);
  return (await pdf.getTextContent()).items.map((item) => item.str || "");
}
function locations(text, query) {
  const offsets = [];
  for (
    let i = text.indexOf(query);
    i >= 0;
    i = text.indexOf(query, i + query.length)
  )
    offsets.push(i);
  return offsets;
}
async function matches(page, index, query) {
  const rows = [];
  let tokens = [];
  try {
    tokens = operands(page.src.getPage(page.n));
  } catch {
    /* unsupported PDF encoding */
  }
  const items = await pageText(page);
  const possible = tokens.flatMap((token) =>
    locations(token.text, query).map((offset) => ({ token, offset })),
  );
  const joined = items.join("");
  const hits = locations(joined, query);
  const editable =
    hits.length === possible.length &&
    tokens.map((t) => t.text).join("") === joined;
  hits.forEach((offset, i) =>
    rows.push({
      index,
      source: joined.slice(
        Math.max(0, offset - 20),
        offset + query.length + 25,
      ),
      editable,
      ...(editable ? possible[i] : {}),
    }),
  );
  for (const mark of page.marks)
    if (mark.text)
      for (const offset of locations(mark.text, query))
        rows.push({ index, mark, offset, source: mark.text, editable: true });
  return rows;
}
function spliceText(text, offset, length, replacement) {
  return text.slice(0, offset) + replacement + text.slice(offset + length);
}
async function rewrite(page, hits, query, replacement, loadView) {
  const changes = new Map(),
    notes = new Map();
  for (const hit of hits.slice().reverse()) {
    const key = hit.mark || hit.token,
      map = hit.mark ? notes : changes;
    map.set(
      key,
      spliceText(
        map.get(key) ?? key.text,
        hit.offset,
        query.length,
        replacement,
      ),
    );
  }
  const result = {
    ...page,
    marks: page.marks
      .map((m) => (notes.has(m) ? { ...m, text: notes.get(m) } : m))
      .filter((m) => m.text !== ""),
  };
  if (!changes.size) return result;
  if (/[^ -~]/.test(replacement))
    throw Error("Original PDF text supports basic Latin characters only.");
  const src = await PDFDocument.create();
  const [dest] = await copyWithForms(src, [page]);
  src.addPage(dest);
  const content = streams(dest),
    modified = new Map();
  for (const [token, value] of changes) {
    const data = modified.get(token.index) ?? raw(content[token.index]);
    const hex = Array.from(value, (c) =>
      c.charCodeAt(0).toString(16).padStart(2, "0"),
    )
      .join("")
      .toUpperCase();
    modified.set(
      token.index,
      spliceText(data, token.start, token.end - token.start, `<${hex}>`),
    );
  }
  const refs = content.map((stream, i) =>
    src.context.register(
      modified.has(i)
        ? src.context.flateStream(
            Uint8Array.from(modified.get(i), (c) => c.charCodeAt(0)),
          )
        : stream,
    ),
  );
  dest.node.set(PDFName.of("Contents"), src.context.obj(refs));
  const bytes = await src.save();
  result.src = await PDFDocument.load(bytes);
  result.n = 0;
  result.view = await loadView(bytes.slice());
  const extracted = (await pageText(result)).join("");
  if (replacement && !extracted.includes(replacement))
    throw Error(
      "This font could not display the replacement. No changes made.",
    );
  return result;
}
export function setupFind(getList, loadView, apply) {
  const dialog = $("finder"),
    results = $("results"),
    status = $("matchStatus");
  let pages,
    hits = [],
    run = 0;
  function controls() {
    const selected = hits[results.selectedIndex];
    $("jump").disabled = !selected;
    $("replace").disabled = !selected?.editable;
    $("replaceAll").disabled = !hits.some((h) => h.editable);
  }
  function reset() {
    run++;
    hits = [];
    results.replaceChildren();
    status.textContent = "";
    controls();
  }
  $("find").onclick = () => {
    reset();
    pages = getList();
    dialog.showModal();
    $("query").focus();
    $("query").select();
  };
  $("closeFind").onclick = () => dialog.close();
  dialog.onclose = reset;
  $("query").oninput = reset;
  results.onchange = controls;
  $("searchForm").onsubmit = async (e) => {
    e.preventDefault();
    reset();
    const id = run,
      query = $("query").value;
    if (!query) return;
    try {
      const found = [];
      for (const [index, page] of pages.entries()) {
        status.textContent = `Searching page ${index + 1} of ${pages.length}…`;
        const rows = await matches(page, index, query);
        if (id !== run) return;
        found.push(...rows);
      }
      hits = found;
      for (const hit of hits)
        results.add(
          new Option(
            `Page ${hit.index + 1} · ${hit.editable ? "" : "Read-only · "}${hit.source}`,
          ),
        );
      results.selectedIndex = 0;
      status.textContent = `${hits.length} matches · ${hits.filter((h) => h.editable).length} editable`;
      controls();
    } catch {
      if (id === run) status.textContent = "Could not search this PDF.";
    }
  };
  $("jump").onclick = () => {
    const hit = hits[results.selectedIndex];
    if (hit && pages === getList()) {
      dialog.close();
      apply(pages, hit.index);
    }
  };
  async function replace(selected) {
    const id = ++run,
      query = $("query").value,
      value = $("replacement").value,
      next = pages.slice();
    status.textContent = "Replacing…";
    $("replace").disabled = $("replaceAll").disabled = true;
    try {
      for (const index of new Set(selected.map((h) => h.index))) {
        next[index] = await rewrite(
          pages[index],
          selected.filter((h) => h.index === index),
          query,
          value,
          loadView,
        );
        if (id !== run) return;
      }
      if (pages !== getList()) throw Error("Document changed. Search again.");
      dialog.close();
      apply(next, selected[0].index);
    } catch (error) {
      if (id === run) {
        status.textContent = error.message;
        controls();
      }
    }
  }
  $("replace").onclick = () => replace([hits[results.selectedIndex]]);
  $("replaceAll").onclick = () => replace(hits.filter((h) => h.editable));
}
