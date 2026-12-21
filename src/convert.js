import { BlobReader, BlobWriter, TextReader, ZipWriter } from "@zip.js/zip.js";

const main = "http://schemas.openxmlformats.org/";
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const xml = (text) =>
  text
    .replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

async function zip(entries, type) {
  const writer = new ZipWriter(new BlobWriter(type), { useWebWorkers: false });
  for (const [name, data] of entries)
    await writer.add(
      name,
      typeof data === "string" ? new TextReader(data) : new BlobReader(data),
    );
  return writer.close();
}

// Group the text of a page into lines, and each line into cells separated by
// wide gaps. Positions are those seen on screen, so rotated pages work too.
async function readLines(page) {
  const viewport = page.getViewport({ scale: 1 }),
    { items } = await page.getTextContent(),
    lines = [];
  const words = items
    .filter((item) => item.str.trim())
    .map((item) => {
      const [x, y] = viewport.convertToViewportPoint(
        item.transform[4],
        item.transform[5],
      );
      return {
        x,
        y,
        width: item.width,
        size: Math.hypot(item.transform[2], item.transform[3]) || 12,
        text: item.str,
      };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  for (const word of words) {
    const line = lines.at(-1);
    if (line && Math.abs(word.y - line.y) < word.size * 0.5)
      line.words.push(word);
    else lines.push({ y: word.y, words: [word] });
  }
  return lines.map((line) => {
    const cells = [];
    let end;
    for (const word of line.words.sort((a, b) => a.x - b.x)) {
      const cell = cells.at(-1),
        gap = word.x - end;
      if (cell && gap < word.size) {
        const space =
          gap > word.size * 0.15 && !/\s$/.test(cell.text) ? " " : "";
        cell.text += space + word.text;
      } else cells.push({ x: word.x, text: word.text });
      end = word.x + word.width;
    }
    return { cells, size: Math.max(...line.words.map((w) => w.size)) };
  });
}

function word(pages) {
  const body = pages
    .map((lines, index) => {
      const paragraphs = lines.map((line) => {
        const size = Math.max(2, Math.round(line.size * 2));
        const text = line.cells
          .map((cell) => `<w:t xml:space="preserve">${xml(cell.text)}</w:t>`)
          .join("<w:tab/>");
        return `<w:p><w:r><w:rPr><w:sz w:val="${size}"/></w:rPr>${text}</w:r></w:p>`;
      });
      if (index)
        paragraphs.unshift('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      return paragraphs.join("");
    })
    .join("");
  return zip(
    [
      [
        "[Content_Types].xml",
        `${header}<Types xmlns="${main}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ],
      [
        "_rels/.rels",
        `${header}<Relationships xmlns="${main}package/2006/relationships"><Relationship Id="rId1" Type="${main}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ],
      [
        "word/document.xml",
        `${header}<w:document xmlns:w="${main}wordprocessingml/2006/main"><w:body>${body}<w:sectPr/></w:body></w:document>`,
      ],
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
}

const column = (n) =>
  (n >= 26 ? column(Math.floor(n / 26) - 1) : "") +
  String.fromCharCode(65 + (n % 26));
// Plain numbers become numbers. Codes such as 007 or long IDs stay as text.
const number = /^-?(0|[1-9]\d{0,2}(,\d{3})+|[1-9]\d{0,14})(\.\d+)?$/;

function sheet(lines) {
  // Cells that start at about the same position share a column.
  const columns = [];
  for (const x of lines
    .flatMap((l) => l.cells.map((c) => c.x))
    .sort((a, b) => a - b))
    if (!columns.length || x - columns.at(-1) > 12) columns.push(x);
  const rows = lines.map((line, r) => {
    const values = new Map();
    for (const cell of line.cells) {
      const c = columns.findLastIndex((x) => x <= cell.x);
      values.set(
        c,
        values.has(c) ? values.get(c) + " " + cell.text : cell.text,
      );
    }
    const cells = [...values].map(([c, raw]) => {
      const value = raw.trim(),
        ref = column(c) + (r + 1);
      return number.test(value) && value.replace(/\D/g, "").length <= 15
        ? `<c r="${ref}"><v>${value.replace(/,/g, "")}</v></c>`
        : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    });
    return `<row r="${r + 1}">${cells.join("")}</row>`;
  });
  return `${header}<worksheet xmlns="${main}spreadsheetml/2006/main"><sheetData>${rows.join("")}</sheetData></worksheet>`;
}

function excel(pages) {
  const each = (make) => pages.map((_, i) => make(i + 1)).join("");
  return zip(
    [
      [
        "[Content_Types].xml",
        `${header}<Types xmlns="${main}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`,
      ],
      [
        "_rels/.rels",
        `${header}<Relationships xmlns="${main}package/2006/relationships"><Relationship Id="rId1" Type="${main}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ],
      [
        "xl/workbook.xml",
        `${header}<workbook xmlns="${main}spreadsheetml/2006/main" xmlns:r="${main}officeDocument/2006/relationships"><sheets>${each((n) => `<sheet name="Page ${n}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
      ],
      [
        "xl/_rels/workbook.xml.rels",
        `${header}<Relationships xmlns="${main}package/2006/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${main}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`)}</Relationships>`,
      ],
      ...pages.map((lines, i) => [
        `xl/worksheets/sheet${i + 1}.xml`,
        sheet(lines),
      ]),
    ],
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}

async function jpg(view, base, progress) {
  const images = [],
    digits = String(view.numPages).length;
  for (let n = 1; n <= view.numPages; n++) {
    progress(n);
    const page = await view.getPage(n),
      { width, height } = page.getViewport({ scale: 1 }),
      // About 150 dots per inch, limited so very large pages still fit.
      viewport = page.getViewport({
        scale: Math.min(150 / 72, 4096 / Math.max(width, height)),
      }),
      canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport })
      .promise;
    const image = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(Error("Cannot create image"))),
        "image/jpeg",
        0.92,
      ),
    );
    images.push([`${base}-page-${String(n).padStart(digits, "0")}.jpg`, image]);
  }
  if (images.length === 1)
    return new File([images[0][1]], base + ".jpg", { type: "image/jpeg" });
  return new File([await zip(images, "application/zip")], base + "-jpg.zip", {
    type: "application/zip",
  });
}

export async function convert(view, format, name, progress) {
  const base = name
    .replace(/\.pdf$/i, "")
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, "_");
  if (format === "jpg") return jpg(view, base, progress);
  const pages = [];
  for (let n = 1; n <= view.numPages; n++) {
    progress(n);
    pages.push(await readLines(await view.getPage(n)));
  }
  if (!pages.some((lines) => lines.length))
    throw Error(
      "No text found. Scanned pages can only be converted to JPG images.",
    );
  if (format === "txt") {
    const text = pages
      .map((lines) =>
        lines.map((l) => l.cells.map((c) => c.text).join("\t")).join("\r\n"),
      )
      .join("\r\n\r\n");
    return new File([text], base + ".txt", { type: "text/plain" });
  }
  const blob = await (format === "docx" ? word(pages) : excel(pages));
  return new File([blob], `${base}.${format}`, { type: blob.type });
}
