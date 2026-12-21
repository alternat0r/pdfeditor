import {
  PDFDocument,
  PDFName,
  PDFTextField,
  PDFCheckBox,
  PDFDropdown,
  PDFRadioGroup,
  PDFOptionList,
  PDFString,
  rgb,
  StandardFonts,
} from "pdf-lib";
const $ = (id) => document.getElementById(id),
  key = PDFName.of;
const names = {
  FormInput: "Text field",
  FormCheck: "Checkbox",
  FormChoice: "Dropdown",
  Radio: "Radio group",
  List: "List box",
};
const inputs = ["fieldX", "fieldY", "fieldW", "fieldH"];
function kindOf(f) {
  if (f instanceof PDFTextField && !f.isPassword() && !f.isFileSelector())
    return "FormInput";
  if (f instanceof PDFCheckBox) return "FormCheck";
  if (f instanceof PDFDropdown) return "FormChoice";
  if (f instanceof PDFRadioGroup) return "Radio";
  if (f instanceof PDFOptionList) return "List";
}
function xfa(src) {
  return src.catalog.lookup(key("AcroForm"))?.has(key("XFA"));
}
function options() {
  return $("fieldOptions")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}
function choices(values, selected) {
  const select = $("fieldChoice");
  select.replaceChildren();
  if (!select.multiple) select.add(new Option("No selection", ""));
  for (const value of values)
    select.add(new Option(value, value, false, selected.includes(value)));
}
function show(id, visible) {
  $(id).parentElement.hidden = !visible;
}
function editDialog({ page, vp, kind, field, widgetIndex = 0, rect, submit }) {
  const dialog = $("fieldDialog"),
    editor = $("fieldEditor");
  editor.reset();
  $("fieldError").textContent = "";
  $("fieldBounds").open = false;
  const oldName = field?.getName(),
    isText = kind === "FormInput",
    isChoice = kind === "FormChoice" || kind === "List";
  $("fieldTitle").textContent =
    (field ? "Edit " : "New ") + names[kind].toLowerCase();
  let name = oldName;
  if (!field) {
    let n = 1;
    const form = page.src.catalog.has(key("AcroForm"))
      ? page.src.getForm()
      : null;
    do {
      name = names[kind] + " " + n++;
    } while (form?.getFieldMaybe(name));
  }
  $("fieldName").value = name;
  $("fieldRequired").checked = !!field?.isRequired();
  $("fieldLocked").checked = !!field?.isReadOnly();
  show("fieldValue", isText);
  show("fieldMultiline", isText);
  show("fieldChecked", kind === "FormCheck");
  show("fieldOptions", isChoice);
  show("fieldChoice", isChoice || kind === "Radio");
  if (isText) {
    $("fieldValue").value = field?.getText() || "";
    $("fieldMultiline").checked = !!field?.isMultiline();
  }
  if (kind === "FormCheck") $("fieldChecked").checked = !!field?.isChecked();
  const initial = field?.getOptions?.() || [];
  if (isChoice || kind === "Radio") {
    $("fieldChoice").multiple = !!field?.isMultiselect?.();
    $("fieldOptions").value = initial.join("\n");
    choices(
      initial,
      kind === "Radio" ? [field.getSelected()] : field?.getSelected() || [],
    );
    $("fieldOptions").oninput = () =>
      choices(
        options(),
        Array.from($("fieldChoice").selectedOptions, (o) => o.value),
      );
  }
  const multi = field?.acroField.getWidgets().length > 1;
  $("fieldHelp").textContent = multi
    ? "The value and name apply to the whole group. Deleting removes every linked widget."
    : "The field stays fillable when you save the PDF.";
  $("deleteField").hidden = !field;
  const bounds = [rect.x, rect.y, rect.width, rect.height];
  inputs.forEach((id, i) => ($(id).value = bounds[i]));
  let pending = false;
  dialog.oncancel = (e) => {
    if (pending) e.preventDefault();
  };
  $("cancelField").onclick = () => dialog.close();
  async function apply(deleting) {
    if (pending) return;
    pending = true;
    editor.inert = true;
    $("fieldError").textContent = "";
    try {
      const [x, y, width, height] = inputs.map((id) => $(id).valueAsNumber),
        [x0, y0, x1, y1] = vp.viewBox;
      const changedBounds = inputs.some(
        (id, i) => $(id).valueAsNumber !== bounds[i],
      );
      const newName = $("fieldName").value.trim();
      if (!deleting) {
        if (!newName || newName.split(".").some((part) => !part.trim()))
          throw Error("Enter a field name.");
        if (
          changedBounds &&
          (![x, y, width, height].every(Number.isFinite) ||
            x < x0 ||
            y < y0 ||
            x + width > x1 + 0.01 ||
            y + height > y1 + 0.01)
        )
          throw Error("Keep the field inside the page.");
        if (
          isChoice &&
          (!options().length || new Set(options()).size !== options().length)
        )
          throw Error("Enter distinct options, one per line.");
      }
      // Mutate a clone only: page history and other tabs must retain their original form values.
      const src = await PDFDocument.load(
        await page.src.save({ updateFieldAppearances: false }),
      );
      const form = src.getForm(),
        dest = src.getPage(page.n);
      let f = field ? form.getField(oldName) : null;
      if (deleting) {
        const widgets = new Set(f.acroField.getWidgets().map((w) => w.dict));
        for (const p of src.getPages()) {
          const annots = p.node.Annots();
          if (!annots) continue;
          for (let i = annots.size() - 1; i >= 0; i--)
            if (widgets.has(annots.lookup(i))) annots.remove(i);
        }
        form.acroForm.removeField(f.acroField);
      } else {
        if (newName !== oldName && form.getFieldMaybe(newName))
          throw Error("This name is already in use.");
        if (f && newName !== oldName) {
          const parent = oldName.slice(0, oldName.lastIndexOf(".") + 1);
          if (newName.slice(0, newName.lastIndexOf(".") + 1) !== parent)
            throw Error(
              "Keep the original group prefix when renaming a field.",
            );
          f.acroField.setPartialName(newName.slice(parent.length));
        }
        if (!f) {
          f = isText
            ? form.createTextField(newName)
            : isChoice
              ? form.createDropdown(newName)
              : form.createCheckBox(newName);
          f.addToPage(dest, {
            x,
            y,
            width,
            height,
            borderWidth: 1,
            borderColor: rgb(0.24, 0.34, 0.43),
            backgroundColor: rgb(0.95, 0.97, 1),
          });
        }
        const widget = f.acroField.getWidgets()[widgetIndex];
        if (!field || changedBounds) {
          widget.setRectangle({ x, y, width, height });
          if (!field)
            widget
              .getOrCreateAppearanceCharacteristics()
              .setRotation((page.angle + 360) % 360);
        }
        if (isText) {
          const text = $("fieldValue").value;
          if (!$("fieldMultiline").checked && /[\r\n]/.test(text))
            throw Error("Enable multiple lines for this value.");
          if ($("fieldMultiline").checked) f.enableMultiline();
          else f.disableMultiline();
          f.setText(text || undefined);
        } else if (kind === "FormCheck") {
          if ($("fieldChecked").checked) f.check();
          else f.uncheck();
        } else {
          if (isChoice && $("fieldOptions").value !== initial.join("\n"))
            f.setOptions(options());
          const selected = Array.from(
            $("fieldChoice").selectedOptions,
            (o) => o.value,
          ).filter(Boolean);
          if (!selected.length) f.clear();
          else f.select(selected.length === 1 ? selected[0] : selected);
        }
        if ($("fieldRequired").checked) f.enableRequired();
        else f.disableRequired();
        if ($("fieldLocked").checked) f.enableReadOnly();
        else f.disableReadOnly();
        if (isText || isChoice) {
          const font = await src.embedFont(StandardFonts.Helvetica);
          f.updateAppearances(font);
          const acro = form.acroForm.dict;
          if (!acro.has(key("DR"))) acro.set(key("DR"), src.context.obj({}));
          const resources = acro.lookup(key("DR"));
          if (!resources.has(key("Font")))
            resources.set(key("Font"), src.context.obj({}));
          resources.lookup(key("Font")).set(key("Helvetica"), font.ref);
          if (!acro.has(key("DA")))
            acro.set(key("DA"), PDFString.of("/Helvetica 0 Tf 0 g"));
        } else if (changedBounds || !field) f.updateAppearances();
      }
      form.acroForm.dict.delete(key("NeedAppearances"));
      await submit(src);
      dialog.close();
    } catch (e) {
      $("fieldError").textContent = e.message || "Could not update the field.";
    } finally {
      pending = false;
      editor.inert = false;
    }
  }
  editor.onsubmit = (e) => {
    e.preventDefault();
    apply(false);
  };
  $("deleteField").onclick = () => {
    if (!multi || confirm("Delete this field and all its linked widgets?"))
      apply(true);
  };
  dialog.showModal();
  const focus = field && isText ? $("fieldValue") : $("fieldName");
  focus.focus();
  focus.select();
}
function position(el, x, y, w, h, vp) {
  Object.assign(el.style, {
    left: (100 * x) / vp.width + "%",
    top: (100 * y) / vp.height + "%",
    width: (100 * w) / vp.width + "%",
    height: (100 * h) / vp.height + "%",
  });
}
export function mountFields(paper, page, vp, submit) {
  const msg = $("msg");
  if (xfa(page.src)) {
    msg.textContent = "XFA forms are not supported.";
    return;
  }
  const source = page.src.getPage(page.n);
  const annotations = new Set(
    (source.node.Annots()?.asArray() || []).map((ref) =>
      page.src.context.lookup(ref),
    ),
  );
  let count = 0;
  if (page.src.catalog.has(key("AcroForm")))
    for (const field of page.src.getForm().getFields()) {
      const kind = kindOf(field);
      if (!kind) continue;
      field.acroField.getWidgets().forEach((widget, widgetIndex) => {
        if (!annotations.has(widget.dict) || widget.getFlags() & 34) return;
        const rect = widget.getRectangle(),
          { x, y, width, height } = rect;
        const matrix = new DOMMatrix(vp.transform),
          a = matrix.transformPoint(new DOMPoint(x, y)),
          b = matrix.transformPoint(new DOMPoint(x + width, y + height));
        const button = document.createElement("button");
        button.className = "fieldTarget";
        button.dataset.name = field.getName();
        button.setAttribute(
          "aria-label",
          `Edit ${field.getName()} · ${names[kind]}`,
        );
        position(
          button,
          Math.min(a.x, b.x),
          Math.min(a.y, b.y),
          Math.abs(a.x - b.x),
          Math.abs(a.y - b.y),
          vp,
        );
        button.onclick = () =>
          editDialog({ page, vp, kind, field, widgetIndex, rect, submit });
        paper.append(button);
        count++;
      });
    }
  msg.textContent = count
    ? "Click a blue field to fill it or change its properties."
    : "Choose a field type to add a fillable field, or place text and symbols directly on the page.";
}
export function placeField(e, kind, paper, page, vp, point, submit) {
  if (xfa(page.src)) {
    $("msg").textContent = "XFA forms are not supported.";
    return;
  }
  const c = e.currentTarget,
    box = document.createElement("div"),
    [x, y] = point(e);
  box.className = "fieldBox";
  paper.append(box);
  c.setPointerCapture(e.pointerId);
  function bounds(event) {
    const [u, v] = point(event),
      click = Math.hypot(u - x, v - y) < 4,
      check = kind === "FormCheck";
    let w = Math.min(
        vp.width,
        click ? (check ? 18 : 160) : Math.max(10, Math.abs(x - u)),
      ),
      h = Math.min(
        vp.height,
        click ? (check ? 18 : 24) : Math.max(10, Math.abs(y - v)),
      );
    if (check) w = h = Math.min(w, h);
    const left = Math.min(
        vp.width - w,
        Math.max(0, click ? x : Math.min(x, u)),
      ),
      top = Math.min(vp.height - h, Math.max(0, click ? y : Math.min(y, v)));
    position(box, left, top, w, h, vp);
    const inverse = new DOMMatrix(vp.transform).inverse(),
      a = inverse.transformPoint(new DOMPoint(left, top)),
      b = inverse.transformPoint(new DOMPoint(left + w, top + h));
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x),
      height: Math.abs(a.y - b.y),
    };
  }
  const abort = new AbortController(),
    opts = { signal: abort.signal };
  function finish(event) {
    if (event.pointerId !== e.pointerId) return;
    abort.abort();
    box.remove();
    if (event.type === "pointerup")
      editDialog({ page, vp, kind, rect: bounds(event), submit });
  }
  c.addEventListener("pointermove", bounds, opts);
  c.addEventListener("pointerup", finish, opts);
  c.addEventListener("pointercancel", finish, opts);
  bounds(e);
}
