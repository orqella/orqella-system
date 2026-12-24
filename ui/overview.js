(() => {
  const $ = (id) => document.getElementById(id);
  const bytes = (n) => { const u=["B","KiB","MiB","GiB","TiB"]; let v=Number(n)||0,i=0; while(v>=1024&&i<u.length-1){v/=1024;i++;} return `${v.toFixed(i?1:0)} ${u[i]}`; };
  const pct = (n) => `${Math.round(n || 0)}%`;
  const uptime = (s) => { const d=Math.floor((s||0)/86400),h=Math.floor(((s||0)%86400)/3600),m=Math.floor(((s||0)%3600)/60); return d?`${d}d ${h}h`:h?`${h}h ${m}m`:`${m}m`; };
  const defaults = {
    overview_show_cpu: true,
    overview_show_memory: true,
    overview_show_vram: true,
    overview_show_swap: false,
    overview_show_load: true,
    overview_show_uptime: false,
    overview_show_processes: false,
  };
  const METRICS = [
    { key: "overview_show_cpu", id: "cpu", label: "CPU" },
    { key: "overview_show_memory", id: "mem", label: "Memory" },
    { key: "overview_show_vram", id: "vram", label: "VRAM" },
    { key: "overview_show_swap", id: "swap", label: "Swap" },
    { key: "overview_show_load", id: "load", label: "Load" },
    { key: "overview_show_uptime", id: "uptime", label: "Uptime" },
    { key: "overview_show_processes", id: "processes", label: "Processes" },
  ];
  let context = { node: { name: "local" }, config: {} };
  let cfg = { ...defaults };

  const setMetric = (id, value, title = "") => {
    const el = $(id);
    if (!el) return;
    el.textContent = value;
    el.title = title;
  };

  function renderMetrics() {
    const host = $("metrics");
    if (!host) return;
    const selected = METRICS.filter((item) => cfg[item.key] !== false);
    host.innerHTML = selected.length
      ? selected.map((item) => `<div><span>${item.label}</span><b id="${item.id}">–</b></div>`).join("")
      : `<p class="empty">No metrics selected. Choose them in Settings → Modules → System.</p>`;
  }

  window.systemReadings({
    render(m) {
      $("host").textContent = m.hostname;
      $("node").textContent = context.node?.name || "local";
      setMetric("cpu", pct(m.cpu_percent), `${m.cpu_count || "?"} logical cores`);
      setMetric("mem", pct(m.memory_percent), `${bytes(m.memory_used)} / ${bytes(m.memory_total)}`);
      setMetric("swap", m.swap_total ? pct(m.swap_percent) : "none", m.swap_total ? `${bytes(m.swap_used)} / ${bytes(m.swap_total)}` : "no swap configured");
      const loadSupported = !/windows/i.test(m.os || "");
      setMetric("load", loadSupported ? (m.load_one || 0).toFixed(2) : "–", loadSupported ? `${(m.load_one || 0).toFixed(2)} · ${(m.load_five || 0).toFixed(2)} · ${(m.load_fifteen || 0).toFixed(2)}` : "");
      setMetric("uptime", uptime(m.uptime_secs), m.kernel || m.os || "");
      setMetric("processes", m.processes ?? "–");
      const memDetail = cfg.overview_show_memory !== false
        ? ` · ${bytes(m.memory_used)} / ${bytes(m.memory_total)}`
        : "";
      $("updated").textContent = `updated ${new Date(m.captured_at).toLocaleTimeString()}${memDetail}`;
      $("state").textContent = "live"; $("state").classList.add("ok");
    },
    vram(vram) {
      if (cfg.overview_show_vram !== false) {
        if (vram?.available && Number(vram.total) > 0) {
          const devices = Array.isArray(vram.devices) ? vram.devices : [];
          const label = devices.length === 1 ? devices[0].name : devices.length > 1 ? `${devices.length} GPUs` : "";
          if (vram.percent != null && vram.used != null) {
            setMetric("vram", pct(vram.percent), `${bytes(vram.used)} / ${bytes(vram.total)}${label ? ` · ${label}` : ""}`);
          } else {
            setMetric("vram", bytes(vram.total), `usage unavailable${label ? ` · ${label}` : ""}`);
          }
        } else {
          setMetric("vram", vram.reason, vram.error || vram.reason);
        }
      }
    },
    status(message) {
      $("state").textContent = message;
      $("state").classList.remove("ok");
    },
    configure(ctx) {
      context = ctx;
      const next = { ...defaults, ...(ctx.config || {}) };
      if (!$("metrics").childElementCount || METRICS.some(item => next[item.key] !== cfg[item.key])) {
        cfg = next;
        renderMetrics();
      }
      $("node").textContent = context.node?.name || "local";
      return 5000;
    },
  });
})();
