import test from "node:test";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

for (const surface of ["overview", "index"]) {
  test(`${surface}: independent readings, pause, slow helper and grant removal`, async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 360, height: 680 } });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      const listeners = [];
      const ctx = { node: { name: "Studio" }, module: { granted_permissions: ["node.metrics"] } };
      window.calls = [];
      window.update = change => {
        Object.assign(ctx, change);
        for (const listener of listeners) listener(ctx);
      };
      window.orqella = {
        ready: callback => callback(ctx),
        onContext: callback => listeners.push(callback),
        async call(method, params) {
          calls.push(method);
          if (method === "system.metrics") return {
            hostname: "Studio", cpu_percent: calls.length === 1 ? 25 : 46, memory_percent: 30,
            load_one: 0, load_five: 0, load_fifteen: 0, captured_at: new Date().toISOString(),
          };
          if (params.path === "/api/platform") return { services: false, network: false };
          return new Promise(resolve => { window.finish = resolve; });
        },
      };
    });
    await page.goto(new URL(`../ui/${surface}.html`, import.meta.url).href);
    const card = surface === "overview";
    const cpu = page.locator(card ? "#cpu" : "#cpu-value");
    const time = page.locator(card ? "#updated" : "#captured");
    const gpu = page.locator(card ? "#vram" : "#vram-detail");
    assert.equal(await cpu.textContent(), "25%");
    assert.equal(await gpu.textContent(), "Helper off");
    assert.deepEqual(await page.evaluate(() => calls), ["system.metrics"]);
    const last = await time.textContent();
    await page.evaluate(() => update({ paused: true }));
    assert.match(await page.locator(card ? "#state" : "#health").textContent(), /Paused/);
    assert.equal(await time.textContent(), last);
    await page.evaluate(() => update({ paused: false, module: { granted_permissions: ["node.metrics", "backend"] } }));
    assert.equal(await cpu.textContent(), "46%");
    await page.evaluate(() => finish({ available: false }));
    assert.equal(await gpu.textContent(), "No GPU data");
    await page.evaluate(() => {
      update({});
      update({ module: { granted_permissions: ["node.metrics"] } });
      finish({ available: true, total: 100, percent: 10, used: 10 });
    });
    assert.equal(await gpu.textContent(), "Helper off");
    assert.deepEqual(errors, []);
  });
}
