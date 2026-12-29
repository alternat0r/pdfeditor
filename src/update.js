const $ = (id) => document.getElementById(id);
// Tells the person when a newer version has been downloaded in the background.
// `refresh` runs when they accept. It should ask first if there is unsaved work.
export function setupUpdate(refresh) {
  if (!navigator.serviceWorker || location.protocol === "file:") return;
  let registration,
    dismissed = false;
  const show = () => {
    if (!registration?.waiting || !navigator.serviceWorker.controller) return;
    // The button by Install stays after "Later", so the update isn't forgotten.
    $("updateTop").hidden = false;
    if (!dismissed) $("updateBar").hidden = false;
  };
  const check = () => registration?.update().catch(() => {});
  navigator.serviceWorker
    .register("./sw.js")
    .then((reg) => {
      registration = reg;
      show();
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed") show();
        });
      });
      setInterval(check, 30 * 60 * 1000);
    })
    .catch(console.warn);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
  $("updateLater").onclick = () => {
    dismissed = true;
    $("updateBar").hidden = true;
  };
  $("updateNow").onclick = $("updateTop").onclick = () => {
    // Let the new version take over first, so offline use matches this page.
    const waiting = registration?.waiting;
    if (!waiting) return refresh();
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      refresh();
    };
    navigator.serviceWorker.addEventListener("controllerchange", go);
    waiting.postMessage("skip");
    setTimeout(go, 1500);
  };
}
