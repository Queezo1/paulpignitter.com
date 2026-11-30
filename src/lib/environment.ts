/**
 * "Reduce effects" — a visitor-controlled switch on top of the OS setting.
 * Stored locally, applied before the first paint (see `applyEffectsPreference`)
 * and treated everywhere exactly like `prefers-reduced-motion`.
 */
const EFFECTS_KEY = "pp-effects";

export function effectsReduced(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(EFFECTS_KEY) === "reduced";
  } catch {
    return false;
  }
}

/** Marks the document so CSS can follow the switch. Call before rendering. */
export function applyEffectsPreference(): void {
  if (effectsReduced()) document.documentElement.dataset.effects = "reduced";
}

/**
 * Flips the switch and reloads: the WebGL layers, Lenis and the scroll driver
 * are all set up once per page load, and a reload is the one path that is
 * guaranteed to leave no half-initialised effect behind.
 */
export function toggleEffects(): void {
  try {
    if (effectsReduced()) window.localStorage.removeItem(EFFECTS_KEY);
    else window.localStorage.setItem(EFFECTS_KEY, "reduced");
  } catch {
    /* private mode: the switch cannot be remembered */
  }
  window.location.reload();
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return effectsReduced() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let motifWebGLSupport: boolean | null = null;
const WEBGL_KEY = "pp-webgl2-float";

/**
 * Can this device carry the GPGPU particles (WebGL2 + float render targets)?
 *
 * The only sure way to find out is to create a WebGL context, and that is
 * expensive: measured ~90 ms in the middle of the very first render, and far
 * longer when it is put off until the browser is busy painting. So no probe
 * context is created at all:
 *
 *  - where the browser does not know WebGL2, the answer is "no";
 *  - otherwise the answer of an earlier visit is used, and on a first visit
 *    it is "yes";
 *  - the particle canvas itself then confirms it on its real context
 *    (`confirmMotifWebGL`, called from MotifHost).
 */
export function supportsMotifWebGL(): boolean {
  if (typeof window === "undefined") return false;
  if (motifWebGLSupport !== null) return motifWebGLSupport;
  if (!("WebGL2RenderingContext" in window)) {
    motifWebGLSupport = false;
    return false;
  }
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(WEBGL_KEY);
  } catch {
    /* nothing remembered */
  }
  motifWebGLSupport = stored !== "0";
  return motifWebGLSupport;
}

/**
 * The particle canvas reports what its real context can do. A "no" is
 * remembered and the page loads once more, this time with the posters; if it
 * cannot be remembered, the posters are switched on in place.
 */
export function confirmMotifWebGL(ok: boolean): void {
  motifWebGLSupport = ok;
  try {
    window.localStorage.setItem(WEBGL_KEY, ok ? "1" : "0");
  } catch {
    if (!ok) document.documentElement.dataset.motifFailed = "true";
    return;
  }
  if (!ok) window.location.reload();
}
