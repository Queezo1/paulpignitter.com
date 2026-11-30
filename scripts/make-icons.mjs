// Renders favicon PNGs and the (placeholder) Open Graph image from HTML with the site's own fonts.
// Usage: node scripts/make-icons.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const svg = readFileSync("public/favicon.svg", "utf8");
const font = readFileSync("node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2").toString("base64");
const mono = readFileSync("node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2").toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [size, name] of [[32, "favicon-32.png"], [180, "apple-touch-icon.png"]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent">${svg.replace("<svg", `<svg width="${size}" height="${size}"`)}</body>`);
  await page.screenshot({ path: `public/${name}`, omitBackground: true });
}
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<style>
@font-face{font-family:A;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:62% 125%}
@font-face{font-family:M;src:url(data:font/woff2;base64,${mono})}
body{margin:0;width:1200px;height:630px;background:#eef0f6;color:#0e1016;font-family:A;display:flex;flex-direction:column;justify-content:space-between;padding:64px 72px;box-sizing:border-box;position:relative;overflow:hidden}
.m{font-family:M;font-size:22px;letter-spacing:.06em;text-transform:uppercase;color:#2b2e3a}
h1{margin:0;font-size:104px;line-height:.95;font-weight:500;letter-spacing:-.045em;font-stretch:108%}
.g{position:absolute;right:-160px;bottom:-220px;width:720px;height:720px;border-radius:50%;background:radial-gradient(closest-side,#5b2bff,transparent)}
.r{display:flex;justify-content:space-between;position:relative}
</style><div class="g"></div><div class="r m"><span>Paul Pignitter • Graz, Austria</span><span>Portfolio</span></div>
<h1 style="position:relative">Software Engineering<br>student who thinks<br>a few moves ahead.</h1>
<div class="r m"><span>TU Graz • C / C++ • Game AI • Agents</span><span>${svg.replace("<svg", '<svg width="44" height="44"')}</span></div>`);
await page.waitForTimeout(400);
await page.screenshot({ path: "public/og.png" });
await browser.close();
console.log("icons written");
