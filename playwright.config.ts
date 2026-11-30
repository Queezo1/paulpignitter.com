import { defineConfig, devices } from "@playwright/test";

/**
 * Nicht `fullyParallel`: jede Seite öffnet bis zu zwei WebGL-Kontexte (Motiv
 * + Glas). Viele parallele Worker auf einer GPU verzerren Frame- und
 * Sichtbarkeitsmessungen (Lehre aus einem früheren Hub-Projekt).
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  // On CI one worker: two browsers rendering WebGL in software at once starve each other.
  workers: process.env.CI ? 1 : 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : [["list"], ["html", { open: "never" }]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  use: {
    baseURL: "http://localhost:4321",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run build && npm run preview",
    url: "http://localhost:4321",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        // Schritt 0 des WebGL-Bug-Protokolls: echte GPU über ANGLE/D3D11
        // erzwingen, wo vorhanden. Der Renderer-String wird in den Tests
        // protokolliert — der Report sagt immer, WORAUF gemessen wurde.
        // `--disable-lcd-text` (Iteration 5): Chrome wechselt je nach Ebenen-
        // Aufbau zwischen Graustufen- und Subpixel-Glättung — in den Pixel-
        // Vergleichen der Kollisionsregel zählte das als Scheinkollision.
        launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--disable-lcd-text"] },
      },
    },
    {
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
        // `--disable-lcd-text` (Iteration 5): Chrome wechselt je nach Ebenen-
        // Aufbau zwischen Graustufen- und Subpixel-Glättung — in den Pixel-
        // Vergleichen der Kollisionsregel zählte das als Scheinkollision.
        launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--disable-lcd-text"] },
      },
    },
    { name: "mobile-safari", use: { ...devices["iPhone 13"] } },
  ],
});
