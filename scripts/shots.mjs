// Dev helper: full-resolution screenshots at given scroll positions.
// Usage: node scripts/shots.mjs <baseUrl> <outDir> <profile> <path> <y1,y2,...>
import { chromium, devices } from "@playwright/test";
const [base, out, profile, path, ys] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext(profile === "mobile" ? { ...devices["Pixel 7"] } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base + path, { waitUntil: "networkidle" });
await page.waitForTimeout(3500);
for (const y of ys.split(",")) {
  await page.evaluate((v) => window.scrollTo(0, Number(v)), y);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${out}/${profile}${path.replace(/[/]/g, "_")}-${y}.png` });
}
console.log(JSON.stringify({ errors, height: await page.evaluate(() => document.documentElement.scrollHeight), overflowX: await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) }));
await browser.close();
