/**
 * Bestätigung eines „langsamen Geräts" — gemeinsam für Motiv- und
 * Scroll-Probe (Iteration 5, QA-Befund F-17 + Auftraggeber-Beobachtung
 * „Partikel fehlen manchmal beim Seitenwechsel").
 *
 * Langsame Frames allein beweisen nichts: Auch der BROWSER drosselt —
 * Energiesparmodus (30 Hz = 33 ms), ein verdecktes oder nicht fokussiertes
 * Vorschaufenster, ein Tab im Hintergrund. Dort verschwand das Motiv auf
 * Geräten, die es mühelos zeichnen könnten.
 *
 * Unterscheidungsmerkmal (gemessen, `qa-evidence/agent2/it5-freedom.mjs`):
 * drosselt der Browser, ist der Haupt-Thread FREI; fehlt die GPU-Komposition,
 * ist er mit Zeichnen BELEGT. MessageChannel-Pings pro Sekunde:
 *   Chromium mit GPU        ~186 000
 *   Chromium auf 30 Hz      ~200 000 (frei)
 *   WebKit ohne GPU-Komp.        33  (belegt)
 *
 * Regel: langsam nur, wenn die Frames über 40 ms liegen (einheitlich für
 * beide Proben) UND eine 300-ms-Stichprobe weniger als 2 000 Pings/s schafft.
 * Im Zweifel bleibt das Motiv.
 */
/** Absolute Schwelle, einheitlich für Motiv- und Scroll-Probe: unter 25 fps. */
export const SLOW_FRAME_MS = 40;
const SAMPLE_MS = 300;
const BUSY_PINGS_PER_S = 2000;

function pingsPerSecond(): Promise<number> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    let pings = 0;
    let running = true;
    const t0 = performance.now();
    channel.port1.onmessage = () => {
      pings += 1;
      if (running) channel.port2.postMessage(0);
    };
    channel.port2.postMessage(0);
    window.setTimeout(() => {
      running = false;
      const elapsed = performance.now() - t0;
      channel.port1.close();
      resolve((pings / elapsed) * 1000);
    }, SAMPLE_MS);
  });
}

/**
 * Ist dieser unter Last gemessene Frame-Wert ein echtes Zeichen für ein Gerät
 * ohne GPU-Komposition? Schnelle Frames → sofort nein (keine Stichprobe).
 */
export async function confirmSlowDevice(loadedFrameMs: number): Promise<boolean> {
  if (loadedFrameMs <= SLOW_FRAME_MS) return false;
  if (document.hidden) return false;
  const pings = await pingsPerSecond();
  (window as unknown as { __slowProbePings?: number }).__slowProbePings = Math.round(pings);
  return pings < BUSY_PINGS_PER_S;
}
