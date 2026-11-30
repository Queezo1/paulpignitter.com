import { prefersReducedMotion } from "./environment";
import { markSlowDevice, rememberSlowDevice } from "./motifSupport";
import { confirmSlowDevice } from "./frameBaseline";

/**
 * Geräte-Probe WÄHREND DES SCROLLENS (Iteration 4, QA-Befund F-3).
 *
 * Die Motiv-Probe (`PerfGuard` im MotifHost) misst nur, wenn das Motiv läuft.
 * Wer sofort scrollt, startet es gar nicht erst (Aufbau wartet auf Ruhe) — und
 * blieb damit auf einem Gerät ohne GPU-Komposition den ganzen Besuch über im
 * vollen, teuren Stil (Backdrop-Blur der Navbar, Karten-Schatten): gemessen
 * p95 120–131 ms unter Playwright-WebKit/Windows.
 *
 * Diese Probe misst deshalb die Frames der Seite selbst, aber NUR während
 * gescrollt wird (im Leerlauf zeichnet auch ein langsames Gerät schnell).
 * Nach 24 Scroll-Frames entscheidet das 25-%-Quantil: liegen drei Viertel
 * aller Scroll-Frames über 40 ms UND ist der Haupt-Thread dabei belegt
 * (lib/frameBaseline.ts), folgt derselbe gemessene Fallback wie beim
 * Motiv (`markSlowDevice`, billige Stile, Poster). Bewusst NICHT der Median:
 * auf einem schnellen Gerät können in der Ladephase einzelne Frames hängen
 * (Erst-Rasterung) — das darf nie das Motiv kosten. Ein Gerät ohne
 * GPU-Komposition ist dagegen durchgehend langsam (gemessen 50–90 ms).
 * Start erst 1 s nach `load`, aus demselben Grund.
 */
const SAMPLES = 24;
const START_DELAY_MS = 1000;
const SKIP_PER_BURST = 2;
const BURST_END_MS = 150;

export const SLOW_DEVICE_EVENT = "pp:slow-device";

export function startScrollFrameProbe(): void {
  if (typeof window === "undefined") return;
  if (document.documentElement.dataset.motifFallback === "slow-device") return;
  if (prefersReducedMotion()) return;

  const samples: number[] = [];
  let raf = 0;
  let last = 0;
  let burstFrames = 0;
  let lastScroll = 0;
  let done = false;

  const finish = () => {
    done = true;
    window.removeEventListener("scroll", onScroll);
    if (raf) cancelAnimationFrame(raf);
  };

  const tick = (now: number) => {
    raf = 0;
    if (done) return;
    if (document.hidden) return;
    if (last) {
      burstFrames += 1;
      if (burstFrames > SKIP_PER_BURST) samples.push(now - last);
    }
    last = now;
    if (samples.length >= SAMPLES) {
      const sorted = [...samples].sort((a, b) => a - b);
      const p25 = sorted[Math.floor(sorted.length / 4)];
      (window as unknown as { __scrollProbeP25Ms?: number }).__scrollProbeP25Ms = p25;
      finish();
      // Einheitliche Schwelle mit der Motiv-Probe + Haupt-Thread-Stichprobe
      // (lib/frameBaseline.ts): 30-Hz-Energiesparen oder ein gedrosseltes
      // Vorschaufenster lösen NICHT mehr aus (F-17).
      void confirmSlowDevice(p25).then((slow) => {
        if (!slow || document.documentElement.dataset.motifFallback === "slow-device") return;
        markSlowDevice();
        rememberSlowDevice();
        window.dispatchEvent(new Event(SLOW_DEVICE_EVENT));
      });
      return;
    }
    // Nur solange weitergescrollt wird; danach ruht die Probe bis zum nächsten Schub.
    if (now - lastScroll < BURST_END_MS) raf = requestAnimationFrame(tick);
    else {
      last = 0;
      burstFrames = 0;
    }
  };

  const onScroll = () => {
    lastScroll = performance.now();
    if (!raf && !done) raf = requestAnimationFrame(tick);
  };

  const arm = () => window.setTimeout(() => window.addEventListener("scroll", onScroll, { passive: true }), START_DELAY_MS);
  if (document.readyState === "complete") arm();
  else window.addEventListener("load", arm, { once: true });
}
