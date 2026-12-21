const $ = (id) => document.getElementById(id);

// Draws a watermark on a page that is mark.width by mark.height points.
export function paintWatermark(ctx, mark) {
  const { width, height, size, position, picture, text } = mark;
  ctx.globalAlpha = mark.opacity;
  let w, h;
  if (picture) {
    // For pictures, size is the width as a percentage of the page.
    w = (width * size) / 100;
    h = (w * picture.height) / picture.width;
  } else {
    ctx.font = `bold ${size}px Arial`;
    ctx.fillStyle = mark.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    w = ctx.measureText(text).width;
    h = size;
  }
  const angle = (-mark.angle * Math.PI) / 180;
  const draw = (x, y) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (picture) ctx.drawImage(picture, -w / 2, -h / 2, w, h);
    else ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  // The space the rotated watermark takes up, used to keep it on the page.
  const boxWidth =
      Math.abs(w * Math.cos(angle)) + Math.abs(h * Math.sin(angle)),
    boxHeight = Math.abs(w * Math.sin(angle)) + Math.abs(h * Math.cos(angle));
  if (position === "tile") {
    const stepX = Math.max(60, boxWidth * 1.25),
      stepY = Math.max(60, boxHeight * 1.5);
    for (let row = 0, y = stepY / 2; y < height + boxHeight; y += stepY, row++)
      for (let x = row % 2 ? 0 : stepX / 2; x < width + boxWidth; x += stepX)
        draw(x, y);
    return;
  }
  const edge = 24,
    [vertical, horizontal = "center"] = position.split("-");
  draw(
    horizontal === "left"
      ? edge + boxWidth / 2
      : horizontal === "right"
        ? width - edge - boxWidth / 2
        : width / 2,
    vertical === "top"
      ? edge + boxHeight / 2
      : vertical === "bottom"
        ? height - edge - boxHeight / 2
        : height / 2,
  );
}

// "1-3, 5" becomes the page indexes 0, 1, 2 and 4. Returns null if invalid.
export function parsePages(value, count) {
  const pages = new Set();
  for (const part of value.split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) return null;
    const first = +match[1],
      last = +(match[2] ?? first);
    if (first < 1 || last < first || last > count) return null;
    for (let n = first; n <= last; n++) pages.add(n - 1);
  }
  return pages;
}

export function setupWatermark({ current, pageImage, apply, remove }) {
  const dialog = $("watermarkDialog"),
    status = $("watermarkError"),
    preview = $("watermarkPreview");
  let tab, base, picture, loading;
  const options = () => ({
    text: $("watermarkText").value.trim(),
    picture: $("watermarkType").value === "image" ? picture : null,
    color: $("watermarkColor").value,
    size: +$("watermarkSize").value,
    opacity: +$("watermarkOpacity").value / 100,
    angle: +$("watermarkAngle").value,
    position: $("watermarkPosition").value,
  });
  const ready = (o) =>
    $("watermarkType").value === "image" ? !!o.picture : !!o.text;
  function draw() {
    if (!base) return;
    const ctx = preview.getContext("2d"),
      o = options();
    ctx.drawImage(base.canvas, 0, 0);
    if (!ready(o)) return;
    ctx.save();
    ctx.scale(base.scale, base.scale);
    paintWatermark(ctx, { ...o, width: base.width, height: base.height });
    ctx.restore();
  }
  function showType() {
    const image = $("watermarkType").value === "image";
    for (const el of dialog.querySelectorAll("[data-for]"))
      el.hidden = (el.dataset.for === "image") !== image;
    const size = $("watermarkSize");
    size.min = image ? 5 : 8;
    size.max = image ? 100 : 200;
    size.value = image ? 50 : 64;
    $("watermarkSizeName").textContent = image ? "Width (% of page)" : "Size";
  }
  $("watermark").onclick = async () => {
    tab = current();
    status.textContent = "";
    showType();
    base = null;
    preview.width = preview.height = 0;
    dialog.showModal();
    const run = (loading = Symbol());
    const image = await pageImage(tab);
    if (run !== loading || !dialog.open) return;
    base = image;
    preview.width = base.canvas.width;
    preview.height = base.canvas.height;
    draw();
  };
  $("watermarkForm").oninput = (e) => {
    status.textContent = "";
    if (e.target.id === "watermarkType") showType();
    $("watermarkRange").disabled = $("watermarkScope").value !== "range";
    draw();
  };
  $("watermarkImage").onchange = async (e) => {
    try {
      picture = await createImageBitmap(e.target.files[0]);
    } catch {
      picture = null;
      status.textContent = "Choose a valid PNG or JPEG.";
    }
    draw();
  };
  $("watermarkForm").onsubmit = async (e) => {
    e.preventDefault();
    const o = options(),
      scope = $("watermarkScope").value;
    if (!ready(o)) {
      status.textContent =
        $("watermarkType").value === "image"
          ? "Choose a PNG or JPEG image."
          : "Enter the watermark text.";
      return;
    }
    const pages =
      scope === "all"
        ? new Set(tab.list.keys())
        : scope === "current"
          ? new Set([tab.at])
          : parsePages($("watermarkRange").value, tab.list.length);
    if (!pages) {
      status.textContent = `Enter pages from 1 to ${tab.list.length}, such as 1-3, 5.`;
      return;
    }
    $("applyWatermark").disabled = true;
    try {
      await apply(tab, o, pages);
      dialog.close();
    } finally {
      $("applyWatermark").disabled = false;
    }
  };
  $("removeWatermark").onclick = () => {
    remove(tab);
    dialog.close();
  };
  $("cancelWatermark").onclick = () => dialog.close();
  dialog.onclose = () => (loading = null);
}
