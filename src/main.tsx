import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

// Fonts LOCALLY from node_modules — no request to any font CDN.
import "./styles/fonts.css";
import "./styles/global.css";

import App from "./App";
import { applyEffectsPreference, effectsReduced } from "./lib/environment";
import { markSlowDevice, rememberedSlowDevice } from "./lib/motifSupport";
import { scheduleRevealWarmup } from "./lib/revealWarmup";
import { startScrollFrameProbe } from "./lib/scrollFrameProbe";
import { startRevealSystem } from "./lib/revealSystem";
import { applyStoredTheme } from "./lib/theme";

// "Reduce effects": mark the document before the first paint.
applyEffectsPreference();
// Colour scheme chosen earlier (a click on a particle field cycles it).
applyStoredTheme();

// Known slow device: fallback styles from the FIRST paint (cheap navbar,
// poster instead of canvas) — not only after the probe has run again.
if (rememberedSlowDevice()) markSlowDevice();

/*
 * DPR CAP 2 FOR EVERY CANVAS LIBRARY. The glass library reads
 * `window.devicePixelRatio` directly in several places and has no option for
 * it. The cap changes nothing about CSS layout or text sharpness (the browser
 * computes those itself), only the value scripts read for their buffer sizes.
 */
(() => {
  const desc = Object.getOwnPropertyDescriptor(window, "devicePixelRatio") ?? Object.getOwnPropertyDescriptor(Window.prototype, "devicePixelRatio");
  const get = desc?.get;
  if (!get) return;
  try {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      get: () => Math.min(get.call(window) as number, 2),
    });
  } catch {
    /* not overridable — then the browser value stays */
  }
})();

// Text and block reveals: BEFORE the first render, so content in the first
// viewport plays its entrance instead of standing and then jumping.
startRevealSystem();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

if (!effectsReduced()) {
  // Warm up the card reveal programs early; measured device fallback also without a running motif.
  scheduleRevealWarmup();
  startScrollFrameProbe();
}
