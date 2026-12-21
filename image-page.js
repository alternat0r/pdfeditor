import { PDFDocument } from "pdf-lib";

export const isImage = (file) =>
  /^image\/(png|jpeg)$/.test(file.type) || /\.(png|jpe?g)$/i.test(file.name);

// Turn an image into a one-page PDF, so merging treats it like any other file.
// Redrawing it applies the camera orientation, which pdf-lib would ignore.
export async function imageToPdf(file) {
  const bitmap = await createImageBitmap(file),
    canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = file.type === "image/png" || /\.png$/i.test(file.name),
    data = canvas.toDataURL(png ? "image/png" : "image/jpeg", 0.92),
    pdf = await PDFDocument.create(),
    image = await (png ? pdf.embedPng(data) : pdf.embedJpg(data));
  // Use 96 pixels per inch, but keep large photos within the length of an A4 page.
  const scale = Math.min(0.75, 842 / Math.max(image.width, image.height)),
    width = image.width * scale,
    height = image.height * scale;
  pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  return new File([await pdf.save()], file.name, { type: "application/pdf" });
}
