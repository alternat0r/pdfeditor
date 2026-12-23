// Shows two or three open documents next to each other for comparison.
// Pages are drawn on demand from each tab's current pages, so unsaved edits show.
const $ = (id) => document.getElementById(id);

export function setupCompare({ tabs, active, preview, open }) {
  const dialog = $("compareDialog"),
    host = $("cmpColumns"),
    count = $("cmpCount"),
    sync = $("cmpSync"),
    files = $("cmpFiles");
  let chosen = [],
    columns = [],
    syncing = false,
    resizeTimer,
    session = 0;

  function draw(column) {
    const { tab, scroll } = column;
    column.observer?.disconnect();
    scroll.replaceChildren();
    if (!tab) return;
    const current = session;
    const token = (column.token = Symbol()),
      width = Math.max(120, scroll.clientWidth - 16),
      ratio = Math.min(2, devicePixelRatio || 1);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const mine = Symbol();
          target.mine = mine;
          if (!isIntersecting) {
            target.querySelector("canvas")?.remove();
            continue;
          }
          if (target.querySelector("canvas")) continue;
          const valid = () =>
            session === current &&
            column.token === token &&
            target.isConnected &&
            target.mine === mine;
          preview(target.page, width * ratio, 8000, valid)
            .then((c) => {
              if (!c || !valid()) return;
              c.style.width = "100%";
              c.style.height = "auto";
              c.setAttribute("role", "img");
              c.setAttribute(
                "aria-label",
                `${tab.title}, page ${target.number}`,
              );
              target.prepend(c);
              target.style.minHeight = c.offsetHeight + 26 + "px";
            })
            .catch(() => {});
        }
      },
      { root: scroll, rootMargin: "600px 0px" },
    );
    column.observer = observer;
    tab.list.forEach((page, i) => {
      const item = document.createElement("div"),
        label = document.createElement("small");
      item.className = "cmpPage";
      item.page = page;
      item.number = i + 1;
      label.textContent = `Page ${i + 1} of ${tab.list.length}`;
      item.append(label);
      scroll.append(item);
      observer.observe(item);
    });
  }

  function build() {
    const total = Number(count.value);
    chosen.length = total;
    for (let i = 0; i < total; i++) chosen[i] ??= null;
    host.dataset.count = String(total);
    host.replaceChildren();
    columns.forEach((c) => c.observer?.disconnect());
    columns = chosen.map((tab, i) => {
      const section = document.createElement("div"),
        pick = document.createElement("select"),
        scroll = document.createElement("div"),
        column = { tab, scroll, pick };
      section.className = "cmpCol";
      pick.setAttribute("aria-label", `Document ${i + 1}`);
      pick.append(new Option("Choose a document", ""));
      tabs.forEach((t, n) => pick.append(new Option(t.title, String(n))));
      pick.value = tab ? String(tabs.indexOf(tab)) : "";
      pick.onchange = () => {
        column.tab = chosen[i] = tabs[Number(pick.value)] ?? null;
        draw(column);
      };
      scroll.className = "cmpScroll";
      scroll.tabIndex = 0;
      scroll.setAttribute("aria-label", `Document ${i + 1} pages`);
      scroll.onscroll = () => {
        if (syncing || !sync.checked) return;
        const range = scroll.scrollHeight - scroll.clientHeight,
          share = range > 0 ? scroll.scrollTop / range : 0;
        syncing = true;
        for (const other of columns)
          if (other !== column) {
            const span = other.scroll.scrollHeight - other.scroll.clientHeight;
            other.scroll.scrollTop = share * span;
          }
        requestAnimationFrame(() => (syncing = false));
      };
      section.append(pick, scroll);
      host.append(section);
      return column;
    });
    $("cmpHint").hidden = tabs.length >= 2;
    for (const column of columns) draw(column);
  }

  function start(preferred = []) {
    const order = [
      ...preferred,
      active(),
      ...tabs.filter((t) => t !== active()),
    ].filter((t, i, all) => t && tabs.includes(t) && all.indexOf(t) === i);
    count.value = String(Math.min(3, Math.max(2, order.length)));
    chosen = order.slice(0, 3);
    if (!dialog.open) dialog.showModal();
    build();
  }

  $("compare").onclick = () => start();
  count.onchange = build;
  $("cmpClose").onclick = () => dialog.close();
  dialog.onclose = () => {
    session++;
    columns.forEach((c) => c.observer?.disconnect());
    host.replaceChildren();
    columns = [];
  };
  $("cmpOpen").onclick = () => files.click();
  files.onchange = async () => {
    const picked = [...files.files],
      before = new Set(tabs);
    files.value = "";
    await open(picked);
    const added = tabs.filter((t) => !before.has(t));
    if (added.length) start(added);
    else build();
  };
  new ResizeObserver(() => {
    if (!dialog.open) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const column of columns) draw(column);
    }, 200);
  }).observe(host);
}
