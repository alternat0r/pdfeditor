// Prints pictures of the pages, which works offline and from a local file,
// where printing a PDF inside a frame does not.
export async function printPages(view, progress) {
  const area = document.getElementById("printArea"),
    images = [];
  for (let n = 1; n <= view.numPages; n++) {
    progress(n);
    const page = await view.getPage(n),
      { width, height } = page.getViewport({ scale: 1 }),
      viewport = page.getViewport({
        scale: Math.min(150 / 72, 4096 / Math.max(width, height)),
      }),
      canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      intent: "print",
    }).promise;
    const image = new Image();
    image.alt = `Page ${n}`;
    image.src = canvas.toDataURL("image/jpeg", 0.92);
    await image.decode();
    images.push(image);
  }
  area.replaceChildren(...images);
  addEventListener("afterprint", () => area.replaceChildren(), { once: true });
  window.print();
}
