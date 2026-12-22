import { BlobWriter, BlobReader, ZipWriter } from "@zip.js/zip.js";
import { createElement, ArrowUp, ArrowDown, X } from "lucide";
import { downloadFile } from "./share.js";
const $ = (id) => document.getElementById(id);
const MAX_FILES = 500;

// "1-3, 5, 8-" -> [[0, 1, 2], [4], [7, 8, ...]]. One group per comma entry.
export function parseRanges(text, total) {
  const groups = [];
  for (const part of text.split(/[,;]/)) {
    const token = part.trim();
    if (!token) continue;
    const match = /^(\d+)\s*(?:(-|–)\s*(\d*))?$/.exec(token);
    if (!match) return { error: `“${token}” is not a page or range.` };
    const from = Number(match[1]),
      to = !match[2] ? from : match[3] ? Number(match[3]) : total;
    if (from < 1 || to > total)
      return { error: `Pages must be between 1 and ${total}.` };
    if (from > to) return { error: `“${token}” counts backwards.` };
    groups.push(Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i));
  }
  return groups.length
    ? { groups }
    : { error: "Enter the pages, for example 1-3, 5." };
}
const label = (pages) =>
  pages.length === 1
    ? `${pages[0] + 1}`
    : `${pages[0] + 1}–${pages[pages.length - 1] + 1}`;
const safe = (name) =>
  name.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") ||
  "document";

export function setupPageTools({
  current,
  exportPdf,
  openTab,
  readFile,
  notify,
}) {
  const dialog = $("pageToolDialog"),
    status = $("pageToolError"),
    mode = $("splitMode");
  let tab, kind;
  const total = () => tab.list.length;

  function open(which) {
    tab = current();
    if (!tab) return;
    kind = which;
    status.textContent = "";
    dialog.dataset.kind = which;
    $("pageToolTitle").textContent =
      which === "extract" ? "Extract pages" : "Split PDF";
    $("runPageTool").lastChild.textContent =
      which === "extract" ? "Extract" : "Split";
    $("pageToolInfo").textContent =
      `${tab.name} has ${total()} page${total() === 1 ? "" : "s"}.`;
    $("extractPages").value = String(tab.at + 1);
    $("splitRanges").value = "";
    $("splitEvery").max = total();
    summarize();
    dialog.showModal();
    ($("extractPages").offsetParent ? $("extractPages") : mode).focus();
  }
  $("extract").onclick = () => open("extract");
  $("splitFiles").onclick = () => open("split");
  $("cancelPageTool").onclick = () => dialog.close();

  // The groups of pages that each split file will hold.
  function splitGroups() {
    const n = total();
    if (mode.value === "each")
      return { groups: Array.from({ length: n }, (_, i) => [i]) };
    if (mode.value === "every") {
      const size = Number($("splitEvery").value);
      if (!Number.isInteger(size) || size < 1)
        return { error: "Enter how many pages go in each file." };
      const groups = [];
      for (let i = 0; i < n; i += size)
        groups.push(
          Array.from({ length: Math.min(size, n - i) }, (_, j) => i + j),
        );
      return { groups };
    }
    return parseRanges($("splitRanges").value, n);
  }
  function summarize() {
    $("everyField").hidden = mode.value !== "every";
    $("rangesField").hidden = mode.value !== "ranges";
    const { groups, error } = splitGroups();
    $("splitSummary").textContent = error
      ? ""
      : groups.length > MAX_FILES
        ? `That would create ${groups.length} files. The limit is ${MAX_FILES}.`
        : groups.length === 1
          ? "Creates 1 PDF."
          : `Creates ${groups.length} PDFs in a ZIP: ${groups
              .slice(0, 6)
              .map(label)
              .join(", ")}${groups.length > 6 ? ", …" : ""}.`;
  }
  $("pageToolForm").oninput = () => {
    status.textContent = "";
    if (kind === "split") summarize();
  };
  let working = false;
  $("pageToolForm").onsubmit = async (e) => {
    e.preventDefault();
    if (working) return;
    const base = safe(tab.name),
      pick = (indexes) => indexes.map((i) => tab.list[i]);
    try {
      if (kind === "extract") {
        const { groups, error } = parseRanges($("extractPages").value, total());
        if (error) return (status.textContent = error);
        const pages = pick(groups.flat());
        if ($("extractOutput").value === "tab") {
          openTab(pages, `${base}-extract.pdf`);
          dialog.close();
          return notify(
            `${pages.length} page${pages.length === 1 ? "" : "s"} extracted into a new tab. Save PDF to keep them.`,
          );
        }
        working = true;
        downloadFile(
          new File([await exportPdf(pages, tab)], `${base}-extract.pdf`, {
            type: "application/pdf",
          }),
        );
        dialog.close();
        return notify(`Downloaded ${base}-extract.pdf.`);
      }
      const { groups, error } = splitGroups();
      if (error) return (status.textContent = error);
      if (groups.length > MAX_FILES)
        return (status.textContent = `Choose fewer files. The limit is ${MAX_FILES}.`);
      working = true;
      $("runPageTool").disabled = true;
      const name = (g, i) =>
        `${base}-${g.length === 1 ? "page" : "pages"}-${label(g).replace("–", "-")}${
          groups.filter((o, j) => j < i && label(o) === label(g)).length
            ? `-${i + 1}`
            : ""
        }.pdf`;
      const files = [];
      for (const [i, g] of groups.entries()) {
        status.textContent = `Creating file ${i + 1} of ${groups.length}…`;
        files.push(
          new File([await exportPdf(pick(g), tab)], name(g, i), {
            type: "application/pdf",
          }),
        );
      }
      status.textContent = "";
      if (files.length === 1) downloadFile(files[0]);
      else {
        const zip = new ZipWriter(new BlobWriter("application/zip"), {
          useWebWorkers: false,
        });
        for (const f of files) await zip.add(f.name, new BlobReader(f));
        downloadFile(
          new File([await zip.close()], `${base}-split.zip`, {
            type: "application/zip",
          }),
        );
      }
      dialog.close();
      notify(
        files.length === 1
          ? `Downloaded ${files[0].name}.`
          : `Downloaded ${files.length} PDFs in ${base}-split.zip.`,
      );
    } catch (error) {
      console.error(error);
      status.textContent = "Could not create the files. Try fewer pages.";
    } finally {
      working = false;
      $("runPageTool").disabled = false;
    }
  };

  // Merge several documents and images into one new PDF.
  const merge = $("mergeDialog"),
    list = $("mergeList"),
    mergeStatus = $("mergeError");
  let entries = [],
    reading = false;
  const icon = (shape) => createElement(shape, { "aria-hidden": "true" });
  function drawEntries() {
    list.replaceChildren();
    entries.forEach((entry, i) => {
      const row = document.createElement("li"),
        name = document.createElement("span"),
        count = document.createElement("small");
      name.textContent = entry.name;
      count.textContent = `${entry.pages.length} page${entry.pages.length === 1 ? "" : "s"}`;
      row.append(name, count);
      for (const [text, shape, to] of [
        ["Move up", ArrowUp, i - 1],
        ["Move down", ArrowDown, i + 1],
        ["Remove", X, null],
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.title = button.ariaLabel = `${text} ${entry.name}`;
        button.append(icon(shape));
        button.disabled = to !== null && (to < 0 || to >= entries.length);
        button.onclick = () => {
          if (to === null) entries.splice(i, 1);
          else [entries[i], entries[to]] = [entries[to], entries[i]];
          drawEntries();
        };
        row.append(button);
      }
      list.append(row);
    });
    $("mergeEmpty").hidden = entries.length > 0;
    $("runMerge").disabled = entries.length < 2 || reading;
  }
  $("mergeFiles").onclick = () => {
    const tab = current();
    entries = tab
      ? [{ name: `${tab.name} (open now)`, pages: tab.list, tab }]
      : [];
    mergeStatus.textContent = "";
    drawEntries();
    merge.showModal();
  };
  $("addMergeFiles").onclick = () => $("mergeInput").click();
  $("cancelMerge").onclick = () => merge.close();
  $("mergeInput").onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    reading = true;
    drawEntries();
    try {
      for (const [i, f] of files.entries()) {
        mergeStatus.textContent = `Reading ${f.name} (${i + 1} of ${files.length})…`;
        let group;
        try {
          group = await readFile(f);
        } catch (error) {
          console.error(error);
          mergeStatus.textContent = `${f.name} is not a valid PDF, PNG or JPEG.`;
          return;
        }
        if (!group) continue; // password prompt cancelled
        if (group.protect || group.readOnly) {
          mergeStatus.textContent = `${f.name} is protected. Open it in its own tab first.`;
          return;
        }
        entries.push({ name: f.name, pages: group.pages });
        drawEntries();
      }
      mergeStatus.textContent = "";
    } finally {
      reading = false;
      drawEntries();
    }
  };
  $("mergeForm").onsubmit = (e) => {
    e.preventDefault();
    if (entries.length < 2) return;
    const pages = entries.flatMap((entry) => entry.pages);
    openTab(pages, "merged.pdf");
    merge.close();
    notify(
      `${entries.length} files merged into ${pages.length} pages. Save PDF to keep the result.`,
    );
  };
}
