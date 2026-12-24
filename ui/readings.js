// Only start optional views when the helper can be used. Invalidate
// pending platform reads and delayed retries when access changes.
window.systemHelper = (boot, hide) => {
  let active, generation = 0;
  function update(ctx) {
    const allowed = !ctx.paused && ctx.module?.granted_permissions?.includes("backend") !== false;
    if (allowed === active) return;
    active = allowed;
    const visit = ++generation;
    if (allowed) boot(() => visit === generation);
    else hide();
  }
  window.orqella.ready(ctx => {
    window.orqella.onContext?.(update);
    update(ctx);
  });
};

// Host metrics and the optional OS helper have independent lifetimes.
// A slow hardware probe must never hold up CPU and memory.
window.systemReadings = ({ configure, render, vram, status }) => {
  let current, generation = 0, interval, timer, probing = false;
  function tick() {
    clearTimeout(timer);
    if (!current || document.hidden || current.paused) return;
    const visit = generation;
    const grants = current.module?.granted_permissions;
    if (grants?.includes("node.metrics") === false) {
      status("Metrics off");
    } else {
      window.orqella.call("system.metrics", { node: current.node?.id || "local" })
        .then(metrics => { if (visit === generation) render(metrics); })
        .catch(() => { if (visit === generation) status("Offline · stale"); })
        .finally(() => { if (visit === generation) timer = setTimeout(tick, interval); });
    }
    if (current.config?.overview_show_vram === false && current.surface === "overview") return;
    if (grants?.includes("backend") === false) return vram({ reason: "Helper off" });
    if (probing) return;
    probing = true;
    window.orqella.call("backend.request", { method: "GET", path: "/api/vram" })
      .then(data => {
        if (visit === generation) vram({ ...data, reason: "No GPU data" });
      })
      .catch(() => { if (visit === generation) vram({ reason: "Helper unavailable" }); })
      .finally(() => { if (visit === generation) probing = false; });
  }
  function update(ctx) {
    generation++;
    clearTimeout(timer);
    probing = false;
    current = ctx;
    if (ctx.paused) return status("Paused · stale");
    interval = configure(ctx);
    vram({ reason: "Checking…" });
    tick();
  }
  window.orqella.ready(ctx => {
    window.orqella.onContext?.(update);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) update(current);
    });
    update(ctx);
  });
};
