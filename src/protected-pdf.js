import { PDFDocument, EncryptedPDFError, PDFName } from "pdf-lib";
import { engine } from "./native-text.js";
import { copyWithForms } from "./copy-forms.js";
const $ = (id) => document.getElementById(id);

function askPassword(name, retry) {
  const dialog = $("passwordDialog"),
    field = $("pdfPassword");
  $("passwordFile").textContent = name;
  $("passwordError").textContent = retry
    ? "Incorrect password. Please try again."
    : "";
  field.value = "";
  field.type = "password";
  return new Promise((resolve) => {
    let result = null;
    $("passwordForm").onsubmit = (e) => {
      e.preventDefault();
      if (!field.value) return;
      result = field.value;
      field.value = "";
      dialog.close();
    };
    $("passwordCancel").onclick = () => dialog.close();
    dialog.onclose = () => {
      field.value = "";
      $("passwordFile").textContent = "";
      $("passwordError").textContent = "";
      $("passwordForm").onsubmit = null;
      dialog.onclose = null;
      resolve(result);
    };
    dialog.showModal();
    field.focus();
  });
}
function requireSuccess(result) {
  if (!result) throw Error("PDF operation failed");
  return result;
}
function serialize(m, doc) {
  const writer = requireSuccess(m.PDFiumExt_OpenFileWriter());
  let buffer;
  try {
    requireSuccess(m.PDFiumExt_SaveAsCopy(doc, writer));
    const length = requireSuccess(m.PDFiumExt_GetFileWriterSize(writer));
    buffer = requireSuccess(m.pdfium._malloc(length));
    requireSuccess(m.PDFiumExt_GetFileWriterData(writer, buffer, length));
    return m.pdfium.HEAPU8.slice(buffer, buffer + length);
  } finally {
    if (buffer) m.pdfium._free(buffer);
    m.PDFiumExt_CloseFileWriter(writer);
  }
}
function withDocument(m, bytes, password, operation) {
  const ptr = requireSuccess(m.pdfium._malloc(bytes.length));
  let doc;
  try {
    m.pdfium.HEAPU8.set(bytes, ptr);
    doc = m.FPDF_LoadMemDocument(ptr, bytes.length, password);
    if (!doc && m.FPDF_GetLastError() === 4) return null;
    requireSuccess(doc);
    return operation(doc);
  } finally {
    if (doc) m.FPDF_CloseDocument(doc);
    m.pdfium._free(ptr);
  }
}
// Never export a plaintext fallback when the source tab requires a password.
function protector(m, password) {
  return (bytes) =>
    withDocument(m, bytes, "", (doc) => {
      const owner = Array.from(
        crypto.getRandomValues(new Uint8Array(32)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      requireSuccess(m.EPDF_SetEncryption(doc, password, owner, -4));
      const output = serialize(m, doc);
      requireSuccess(
        withDocument(
          m,
          output,
          password,
          (saved) =>
            m.EPDF_IsEncrypted(saved) &&
            m.FPDF_GetPageCount(saved) === m.FPDF_GetPageCount(doc),
        ),
      );
      return output;
    });
}
export async function passwordProtector(password) {
  return protector(await engine(), password);
}
function importAuthorized(m, bytes, password) {
  return withDocument(m, bytes, password, (doc) => {
    // PDF permission bits 3–6 and 9–12. Restricted documents stay in the viewer.
    if (
      (m.FPDF_GetDocPermissions(doc) & 0xf3c) !== 0xf3c ||
      !password ||
      new TextEncoder().encode(password).length > 127
    )
      return { readOnly: true };
    const work = requireSuccess(m.FPDF_CreateNewDocument());
    try {
      requireSuccess(m.FPDF_ImportPagesByIndex(work, doc, 0, 0, 0));
      requireSuccess(m.FPDF_GetPageCount(work) === m.FPDF_GetPageCount(doc));
      return { bytes: serialize(m, work), protect: protector(m, password) };
    } finally {
      m.FPDF_CloseDocument(work);
    }
  });
}
export async function openDocument(file, loadView) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const src = await PDFDocument.load(bytes);
    return { src, view: await loadView(bytes.slice()) };
  } catch (error) {
    if (
      !(error instanceof EncryptedPDFError) &&
      !String(error.message).includes("is encrypted")
    )
      throw error;
  }
  const m = await engine();
  let password = "",
    retry = false;
  for (;;) {
    const opened = importAuthorized(m, bytes, password);
    if (!opened) {
      password = await askPassword(file.name, retry);
      if (password === null) return null;
      retry = true;
      continue;
    }
    if (opened.readOnly)
      return { readOnly: true, view: await loadView(bytes.slice(), password) };
    let src = await PDFDocument.load(opened.bytes);
    if (
      src.getPages().some((p) =>
        p.node
          .Annots()
          ?.asArray()
          .some(
            (ref) =>
              src.context.lookup(ref)?.get?.(PDFName.of("Subtype")) ===
              PDFName.of("Widget"),
          ),
      )
    ) {
      const repaired = await PDFDocument.create();
      for (const p of await copyWithForms(
        repaired,
        src.getPages().map((_, n) => ({ src, n })),
      ))
        repaired.addPage(p);
      src = repaired;
    }
    return {
      src,
      protect: opened.protect,
      view: await loadView(opened.bytes.slice()),
    };
  }
}
