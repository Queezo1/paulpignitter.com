/**
 * „Scrollt der Besucher gerade?" — für einmalige, unteilbare Aufbau-Arbeit
 * (Iteration 4, QA-Befund F-15).
 *
 * Der erste Motiv-Aufbau (Layout-Messung + Formberechnung, 120–180 ms) und das
 * gestaffelte Kompilieren der Shader dürfen nicht in eine laufende
 * Scrollbewegung fallen. Solange gescrollt wird, trägt das Brücken-Poster den
 * Slot; die Arbeit startet, sobald `QUIET_MS` lang Ruhe ist. Wer nie scrollt
 * (Normalfall beim Laden), wartet gar nicht.
 */
const QUIET_MS = 1800;
let lastScrollAt = Number.NEGATIVE_INFINITY;

if (typeof window !== "undefined") {
  const mark = () => {
    lastScrollAt = performance.now();
  };
  // `wheel`/`touchmove` = Scroll-Absicht: Lenis scrollt erst einige Frames
  // nach der Eingabe, die Lücke darf kein Aufbau-Fenster sein.
  for (const type of ["scroll", "wheel", "touchmove"] as const) {
    window.addEventListener(type, mark, { passive: true, capture: true });
  }
}

export function whenScrollQuiet(quietMs = QUIET_MS): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      const wait = quietMs - (performance.now() - lastScrollAt);
      if (wait <= 0) resolve();
      else window.setTimeout(check, Math.min(wait, 250));
    };
    check();
  });
}
