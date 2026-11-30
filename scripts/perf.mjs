#!/usr/bin/env node
/**
 * node scripts/perf.mjs [label]
 *
 * Measures the PRODUCTION build (run `npm run build` first): starts
 * `vite preview` on its own port, loads every main route in Chromium as a
 * mid-range phone (Pixel 7 viewport, CPU slowed down 4×, cache off) and as a
 * desktop, and prints FCP, LCP, CLS, total blocking time and transferred
 * bytes. Results are also written to qa-evidence/perf/<label>.json.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, devices } from "@playwright/test";

const PORT = 4399;
const BASE = `http://localhost:${PORT}`;
const ROUTES = ["/", "/work", "/work/chess-engine", "/about", "/contact"];
const label = process.argv[2] ?? "run";

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const stop = () => server.kill();
process.on("exit", stop);
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    await new Promise((r) => setTimeout(r, 250));
  }
}

const init = () => {
  window.__p = { lcp: 0, lcpEl: "", fcp: 0, cls: 0, tbt: 0, longest: 0 };
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      window.__p.lcp = e.startTime;
      window.__p.lcpEl = (e.element?.tagName ?? "?") + "." + String(e.element?.className ?? "").slice(0, 40);
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (e.name === "first-contentful-paint") window.__p.fcp = e.startTime;
  }).observe({ type: "paint", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (!e.hadRecentInput) window.__p.cls += e.value;
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      window.__p.tbt += Math.max(0, e.duration - 50);
      window.__p.longest = Math.max(window.__p.longest, e.duration);
    }
  }).observe({ type: "longtask", buffered: true });
};

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const out = {};
for (const [profile, options, throttle] of [
  ["phone-4x", devices["Pixel 7"], 4],
  ["desktop", { viewport: { width: 1440, height: 900 } }, 1],
]) {
  out[profile] = {};
  for (const route of ROUTES) {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const context = await browser.newContext(options);
      await context.addInitScript(init);
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      let bytes = 0;
      let js = 0;
      const types = new Map();
      cdp.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
      cdp.on("Network.loadingFinished", (e) => {
        bytes += e.encodedDataLength;
        if (types.get(e.requestId) === "Script") js += e.encodedDataLength;
      });
      await page.goto(BASE + route, { waitUntil: "load" });
      await page.waitForTimeout(7000);
      const v = await page.evaluate(() => window.__p);
      runs.push({ fcp: v.fcp, lcp: v.lcp, cls: v.cls, tbt: v.tbt, longest: v.longest, kB: bytes / 1024, jsKB: js / 1024, lcpEl: v.lcpEl });
      await context.close();
    }
    const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[1];
    const row = { fcp: Math.round(med("fcp")), lcp: Math.round(med("lcp")), cls: +med("cls").toFixed(3), tbt: Math.round(med("tbt")), longest: Math.round(med("longest")), kB: Math.round(med("kB")), jsKB: Math.round(med("jsKB")), lcpEl: runs[1].lcpEl };
    out[profile][route] = row;
    console.log(profile.padEnd(9), route.padEnd(20), `FCP ${String(row.fcp).padStart(5)}  LCP ${String(row.lcp).padStart(5)}  CLS ${row.cls.toFixed(3)}  TBT ${String(row.tbt).padStart(5)}  longest ${String(row.longest).padStart(4)}  ${String(row.kB).padStart(5)} kB (JS ${row.jsKB})  ${row.lcpEl}`);
  }
}
await browser.close();
mkdirSync("qa-evidence/perf", { recursive: true });
writeFileSync(`qa-evidence/perf/${label}.json`, JSON.stringify(out, null, 2));
stop();
process.exit(0);
