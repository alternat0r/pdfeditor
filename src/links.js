import { PDFName, PDFString, PDFHexString, PDFArray, PDFDict } from "pdf-lib";
import { createElement, Pencil } from "lucide";
const $ = (id) => document.getElementById(id),
  key = PDFName.of;
const labels = {
  web: "Website",
  email: "Email address",
  phone: "Phone number",
  page: "Page in this PDF",
};
function uri(kind, target) {
  if (/[\x00-\x1f\x7f]/.test(target))
    throw Error("Invalid characters in the target.");
  if (kind === "web") {
    const url = new URL(
      /^[a-z][a-z\d+.\-]*:/i.test(target) ? target : "https://" + target,
    );
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw Error("Use a valid http:// or https:// address.");
    return url.href;
  }
  if (kind === "email") {
    if (
      !/^[a-z\d._%+\-]+@[a-z\d.\-]+\.[a-z]{2,}$/i.test(target) ||
      /%(?:0a|0d)/i.test(target)
    )
      throw Error("Enter an email address such as name@example.com.");
    return "mailto:" + target;
  }
  if (kind === "phone") {
    const digits = target.replace(/[\s().-]/g, "");
    if (!/^\+?\d{3,20}$/.test(digits))
      throw Error("Enter a phone number including its area code.");
    return "tel:" + digits;
  }
  throw Error("Unsupported link type.");
}
// Give each page a stable identity. A reorder must not redirect an internal link.
export function readLinks(group) {
  const refs = new Map(group.map((p) => [p.src.getPage(p.n).ref, p.uid]));
  for (const p of group) {
    const annots = p.src.getPage(p.n).node.Annots();
    if (!annots) continue;
    const imported = [];
    for (const ref of annots.asArray())
      try {
        const obj = p.src.context.lookup(ref);
        if (
          !(obj instanceof PDFDict) ||
          obj.get(key("Subtype")) !== key("Link")
        )
          continue;
        const rect = obj
          .lookup(key("Rect"))
          .asArray()
          .map((x) => x.asNumber());
        if (rect.length !== 4 || !rect.every(Number.isFinite)) continue;
        const action = obj.lookup(key("A")),
          type = action?.get(key("S"));
        const dest =
          obj.lookup(key("Dest")) ||
          (type === key("GoTo") && action.lookup(key("D")));
        if (dest instanceof PDFArray && refs.has(dest.get(0)))
          imported.push({ rect, kind: "page", to: refs.get(dest.get(0)) });
        else if (type === key("URI")) {
          const raw = action.lookup(key("URI")).decodeText();
          if (!/^(https?:\/\/|mailto:|tel:)/i.test(raw)) continue;
          const kind = /^mailto:/i.test(raw)
            ? "email"
            : /^tel:/i.test(raw)
              ? "phone"
              : "web";
          imported.push({
            rect,
            kind,
            url: uri(kind, raw.replace(/^(mailto:|tel:)/i, "")),
          });
        }
      } catch {
        /* An unsupported annotation must not prevent opening a document. */
      }
    p.importedLinks = imported;
  }
}
function caption(link, pages) {
  if (link.kind !== "page") return link.url.replace(/^(mailto:|tel:)/, "");
  const i = pages.findIndex((p) => p.uid === link.to);
  return i === -1 ? "Destination removed" : `Page ${i + 1}`;
}
function configure(draft, pages, apply, existing = false) {
  const dialog = $("linkDialog"),
    kind = $("linkKind"),
    target = $("linkTarget"),
    choice = $("linkPage"),
    label = $("linkLabel");
  $("linkError").textContent = "";
  $("deleteLink").hidden = !existing;
  kind.value = draft.kind;
  target.value = draft.url ? caption(draft, pages) : "";
  choice.replaceChildren(
    ...pages.map((p, i) => new Option(`Page ${i + 1}`, String(i))),
  );
  const dest = pages.findIndex((p) => p.uid === draft.to);
  choice.selectedIndex = Math.max(0, dest);
  label.value = draft.autoLabel ? "" : draft.label || "";
  label.placeholder = draft.box
    ? "Leave empty to link existing content"
    : "Use destination as label";
  function toggle() {
    const internal = kind.value === "page";
    choice.parentElement.hidden = !internal;
    target.parentElement.hidden = internal;
    $("linkPrompt").textContent = labels[kind.value];
    target.placeholder =
      {
        web: "https://example.com",
        email: "name@example.com",
        phone: "+1 202 555 0123",
      }[kind.value] || "";
  }
  kind.onchange = () => {
    target.value = "";
    toggle();
  };
  toggle();
  $("cancelLink").onclick = () => dialog.close();
  $("deleteLink").onclick = () => {
    dialog.close();
    apply(null);
  };
  $("linkForm").onsubmit = (e) => {
    e.preventDefault();
    try {
      const next = {
        ...draft,
        kind: kind.value,
        to: undefined,
        url: undefined,
      };
      if (next.kind === "page") next.to = pages[choice.selectedIndex].uid;
      else next.url = uri(next.kind, target.value.trim());
      next.autoLabel = !next.box && !label.value.trim();
      next.label = next.autoLabel ? caption(next, pages) : label.value.trim();
      dialog.close();
      apply(next);
    } catch (error) {
      $("linkError").textContent = error.message;
    }
  };
  dialog.showModal();
  (kind.value === "page" ? choice : target).focus();
}
function corners(rect, matrix) {
  const [x, y, u, v] = rect,
    a = matrix.transformPoint(new DOMPoint(x, y)),
    b = matrix.transformPoint(new DOMPoint(u, v));
  return [
    Math.min(a.x, b.x),
    Math.min(a.y, b.y),
    Math.max(a.x, b.x),
    Math.max(a.y, b.y),
  ];
}
function position(el, rect, vp) {
  const [x, y, u, v] = rect;
  Object.assign(el.style, {
    left: (x / vp.width) * 100 + "%",
    top: (y / vp.height) * 100 + "%",
    width: ((u - x) / vp.width) * 100 + "%",
    height: ((v - y) / vp.height) * 100 + "%",
  });
}
export function placeLink(e, paper, page, vp, point, pages, update) {
  const c = e.currentTarget,
    box = document.createElement("div"),
    [x, y] = point(e);
  box.className = "fieldBox";
  paper.append(box);
  c.setPointerCapture(e.pointerId);
  const signal = new AbortController();
  function move(ev) {
    const [u, v] = point(ev);
    const rect = [
      Math.max(0, Math.min(x, u)),
      Math.max(0, Math.min(y, v)),
      Math.min(vp.width, Math.max(x, u)),
      Math.min(vp.height, Math.max(y, v)),
    ];
    position(box, rect, vp);
    return rect;
  }
  function finish(ev) {
    if (e.pointerId !== ev.pointerId) return;
    signal.abort();
    box.remove();
    if (ev.type === "pointercancel") return;
    const rect = move(ev),
      sized = rect[2] - rect[0] > 4 && rect[3] - rect[1] > 4;
    const size = Math.min(100, Math.max(6, +$("size").value)),
      inverse = new DOMMatrix(vp.transform).inverse();
    const draft = {
      kind: "web",
      box: sized,
      size,
      anchor: [x, y],
      rect: corners(rect, inverse),
      inverse: [
        inverse.a,
        inverse.b,
        inverse.c,
        inverse.d,
        inverse.e,
        inverse.f,
      ],
      bounds: [vp.width, vp.height],
    };
    configure(draft, pages, (link) => {
      sizeLink(link);
      update({ links: [...(page.links || []), link] });
    });
  }
  for (const event of ["pointermove", "pointerup", "pointercancel"])
    c.addEventListener(event, event === "pointermove" ? move : finish, {
      signal: signal.signal,
    });
}
export function syncPageLabels(pages) {
  return pages.map((page) => {
    if (
      !page.links?.some(
        (link) =>
          link.kind === "page" &&
          link.autoLabel &&
          link.label !== caption(link, pages),
      )
    )
      return page;
    return {
      ...page,
      links: page.links.map((link) => {
        if (link.kind !== "page" || !link.autoLabel) return link;
        const changed = { ...link, label: caption(link, pages) };
        sizeLink(changed);
        return changed;
      }),
    };
  });
}
function sizeLink(link) {
  const matrix = new DOMMatrix(link.inverse),
    [w, h] = link.bounds;
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = link.size + "px Arial";
  let rect = corners(link.rect, matrix.inverse());
  const extent = ctx.measureText(link.label).width || 1;
  if (!link.box) {
    const width = Math.min(w, extent + 4),
      height = Math.min(h, link.size * 1.35);
    const x = Math.min(w - width, link.anchor[0]),
      y = Math.min(h - height, link.anchor[1]);
    rect = [x, y, x + width, y + height];
    link.rect = corners(rect, matrix);
  }
  link.fontSize = Math.min(
    link.size,
    (rect[3] - rect[1]) * 0.78,
    (link.size * (rect[2] - rect[0])) / extent,
  );
  link.origin = [rect[0], rect[1] + link.fontSize];
}
export function mountLinks(paper, page, vp, pages, update, jump) {
  const matrix = new DOMMatrix(vp.transform);
  for (const link of [...(page.importedLinks || []), ...(page.links || [])]) {
    const wrap = document.createElement("div"),
      anchor = document.createElement("a");
    wrap.className = "linkArea";
    anchor.className = "linkHotspot";
    position(wrap, corners(link.rect, matrix), vp);
    anchor.setAttribute("aria-label", caption(link, pages));
    anchor.title = caption(link, pages);
    if (link.kind === "page") {
      anchor.href = "#";
      anchor.onclick = (e) => {
        e.preventDefault();
        const index = pages.findIndex((p) => p.uid === link.to);
        if (index >= 0) jump(index);
        else
          $("msg").textContent =
            "Destination removed. Edit this link or undo the page deletion.";
      };
    } else {
      anchor.href = link.url;
      anchor.rel = "noopener noreferrer";
      if (link.kind === "web") anchor.target = "_blank";
    }
    wrap.append(anchor);
    if (link.inverse) {
      const edit = document.createElement("button");
      edit.append(createElement(Pencil));
      edit.setAttribute("aria-label", "Edit link");
      edit.onclick = () =>
        configure(
          link,
          pages,
          (next) => {
            if (next) sizeLink(next);
            update({
              links: page.links
                .map((l) => (l === link ? next : l))
                .filter(Boolean),
            });
          },
          true,
        );
      wrap.append(edit);
    }
    paper.append(wrap);
  }
}
export function drawLinks(ctx, page, vp) {
  for (const l of page.links || []) {
    if (!l.label) continue;
    ctx.save();
    ctx.scale(ctx.canvas.width / vp.width, ctx.canvas.height / vp.height);
    ctx.transform(...vp.transform);
    ctx.transform(...l.inverse);
    ctx.font = l.fontSize + "px Arial";
    ctx.fillStyle = "#145bbd";
    ctx.fillText(l.label, ...l.origin);
    ctx.fillRect(
      l.origin[0],
      l.origin[1] + 1,
      ctx.measureText(l.label).width,
      0.8,
    );
    ctx.restore();
  }
}
export function writeLinks(out, dest, page, pages, copies) {
  // copyPages clones references inside annotations independently of the output page tree.
  // Resolve imported destinations against the editor's page identities before saving again.
  const annotations = dest.node.Annots();
  if (annotations && page.importedLinks?.length) {
    const internal = page.importedLinks.filter((link) => link.kind === "page");
    for (let i = 0; i < annotations.size(); i++) {
      const entry = annotations.lookup(i);
      if (
        !(entry instanceof PDFDict) ||
        entry.get(key("Subtype")) !== key("Link")
      )
        continue;
      entry.set(key("P"), dest.ref);
      const action = entry.lookup(key("A"));
      const target =
        entry.lookup(key("Dest")) ||
        (action instanceof PDFDict &&
          action.get(key("S")) === key("GoTo") &&
          action.lookup(key("D")));
      if (!(target instanceof PDFArray)) continue;
      const rect = entry.lookup(key("Rect"));
      if (!(rect instanceof PDFArray)) continue;
      const index = internal.findIndex((l) =>
        l.rect.every(
          (x, j) => Math.abs(x - rect.lookup(j)?.asNumber?.()) < 0.01,
        ),
      );
      if (index < 0) continue;
      const [link] = internal.splice(index, 1),
        to = pages.findIndex((p) => p.uid === link.to);
      if (to < 0) annotations.remove(i--);
      else target.set(0, copies[to].ref);
    }
  }
  for (const l of page.links || []) {
    const spec = {
      Type: "Annot",
      Subtype: "Link",
      Rect: l.rect,
      Border: [0, 0, 0],
      P: dest.ref,
      F: 4,
      Contents: PDFHexString.fromText(l.label || caption(l, pages)),
    };
    if (l.kind === "page") {
      const i = pages.findIndex((p) => p.uid === l.to);
      if (i < 0) continue;
      spec.Dest = [copies[i].ref, "Fit"];
    } else
      spec.A = {
        Type: "Action",
        S: "URI",
        URI: PDFString.of(l.url.replace(/([\\()])/g, "\\$1")),
      };
    dest.node.addAnnot(out.context.register(out.context.obj(spec)));
  }
}
