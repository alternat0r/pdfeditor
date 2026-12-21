import {
  PDFName,
  PDFArray,
  PDFDict,
  PDFRef,
  PDFHexString,
  PDFObjectCopier,
} from "pdf-lib";
const key = PDFName.of;
// copyPages copies annotations, but not the catalog's form tree. Reconnect only
// widgets on exported pages, keeping shared parents and radio groups intact.
export async function copyWithForms(out, pages) {
  const groups = new Map(),
    result = Array(pages.length),
    names = new Set();
  pages.forEach(({ src, n }, i) => {
    if (!groups.has(src)) groups.set(src, []);
    groups.get(src).push({ i, n });
  });
  for (const [src, entries] of groups) {
    const copies = await out.copyPages(
      src,
      entries.map((e) => e.n),
    );
    const roots = new Map(),
      children = new Map();
    copies.forEach((page, j) => {
      result[entries[j].i] = page;
      const annots = page.node.Annots();
      if (!annots) return;
      for (let k = 0; k < annots.size(); k++) {
        let ref = annots.get(k),
          node = out.context.lookup(ref);
        if (
          !(node instanceof PDFDict) ||
          node.get(key("Subtype")) !== key("Widget")
        )
          continue;
        if (!(ref instanceof PDFRef)) {
          ref = out.context.register(node);
          annots.set(k, ref);
        }
        node.set(key("P"), page.ref);
        const seen = new Set();
        while (node.has(key("Parent"))) {
          if (seen.has(node)) throw Error("Invalid form hierarchy");
          seen.add(node);
          const parentRef = node.get(key("Parent")),
            parent = out.context.lookup(parentRef);
          if (!(parent instanceof PDFDict)) break;
          if (!children.has(parent)) children.set(parent, new Set());
          children.get(parent).add(ref);
          ref = parentRef;
          node = parent;
        }
        if (node.has(key("T")) || node.has(key("FT"))) roots.set(node, ref);
      }
    });
    if (!roots.size) continue;
    for (const [parent, kept] of children) {
      const kids = parent.lookup(key("Kids"));
      const ordered =
        kids instanceof PDFArray
          ? kids.asArray().filter((ref) => kept.has(ref))
          : [];
      parent.set(
        key("Kids"),
        out.context.obj([...new Set([...ordered, ...kept])]),
      );
    }
    const target = out.catalog.getOrCreateAcroForm().dict,
      fields = target.lookup(key("Fields"));
    const form = src.catalog.lookup(key("AcroForm"));
    if (form instanceof PDFDict) {
      const copier = PDFObjectCopier.for(src.context, out.context);
      for (const name of ["DR", "DA", "Q"])
        if (form.has(key(name)) && !target.has(key(name)))
          target.set(key(name), copier.copy(form.get(key(name))));
    }
    for (const [root, ref] of roots) {
      const name = root.lookup(key("T"))?.decodeText?.() || "Field";
      let unique = name;
      for (let i = 2; names.has(unique); i++) unique = `${name}_${i}`;
      if (name !== unique) root.set(key("T"), PDFHexString.fromText(unique));
      names.add(unique);
      fields.push(ref);
    }
  }
  return result;
}
