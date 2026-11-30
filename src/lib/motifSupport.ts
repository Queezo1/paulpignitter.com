import { prefersReducedMotion, supportsMotifWebGL } from "./environment";

/**
 * Gemessener Geräte-Fallback, gemerkt (Iteration 3): hat `PerfGuard` auf
 * diesem Gerät einmal festgestellt, dass die WebGL-Canvas ohne GPU-
 * Komposition läuft, gilt das für jeden weiteren Seitenaufruf — sonst liefe
 * JEDE Seite erneut ~5 s lang mit der teuren Canvas, bis die Probe fertig ist
 * (Suite-Befund: p95 123 ms im 2./3. Aufruf). Reine Geräte-Komfortfunktion im
 * `localStorage`; ist der Speicher nicht verfügbar, wird eben neu gemessen.
 */
/*
 * v2 (Iteration 5): v1-Einträge stammen teils aus Fehlalarmen der alten
 * Proben (30-Hz-Energiesparen, gedrosseltes Vorschaufenster, F-17) — mit dem
 * neuen Schlüssel werden sie verworfen und jedes Gerät neu gemessen.
 */
const SLOW_KEY = "pp-motif-slow-device-v2";
/** Nach 7 Tagen wird neu gemessen — eine zufällige Lastspitze darf das Motiv nicht dauerhaft abschalten. */
const SLOW_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function rememberedSlowDevice(): boolean {
  try {
    // Einmalig: Einträge der alten Proben (v1) verwerfen, s. o.
    window.localStorage.removeItem("pp-motif-slow-device-v1");
    window.localStorage.removeItem("pp-motif-slow-strike-v1");
    const at = Number(window.localStorage.getItem(SLOW_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < SLOW_TTL_MS;
  } catch {
    return false;
  }
}

/**
 * Gemerkt wird erst nach der ZWEITEN langsamen Probe (Iteration 4, QA-Hinweis
 * H-19): eine einzelne Lastspitze auf einem schwachen, aber GPU-fähigen Gerät
 * soll nicht eine Woche Motiv kosten. Die erste Probe hinterlässt nur einen
 * „Vermerk"; der aktuelle Aufruf schaltet trotzdem sofort auf die Poster.
 * Eine schnelle Probe löscht den Vermerk wieder.
 */
const STRIKE_KEY = "pp-motif-slow-strike-v2";

export function rememberSlowDevice(): void {
  try {
    const strike = Number(window.localStorage.getItem(STRIKE_KEY));
    if (Number.isFinite(strike) && strike > 0 && Date.now() - strike < SLOW_TTL_MS) {
      window.localStorage.setItem(SLOW_KEY, String(Date.now()));
      window.localStorage.removeItem(STRIKE_KEY);
    } else {
      window.localStorage.setItem(STRIKE_KEY, String(Date.now()));
    }
  } catch {
    /* privater Modus: nicht merkbar */
  }
}

/** Schnelle Probe: einen offenen Vermerk verwerfen. */
export function clearSlowStrike(): void {
  try {
    window.localStorage.removeItem(STRIKE_KEY);
  } catch {
    /* nicht verfügbar */
  }
}

/**
 * Ist dieses Gerät als langsam markiert? (Iteration 4, F-3): dann blenden
 * Karten und Foto-Rahmen nicht animiert ein, sondern stehen sofort — gemessen
 * unter Software-Komposition (WebKit/Windows) war das Einblenden der
 * Kartenreihen der grösste verbleibende Posten.
 */
export function isSlowDeviceMarked(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.motifFallback === "slow-device";
}

/** Setzt die Fallback-Kennzeichen am Dokument (Poster statt Canvas, billige Stile). */
export function markSlowDevice(): void {
  document.documentElement.dataset.motifFailed = "true";
  document.documentElement.dataset.motifFallback = "slow-device";
}

/**
 * Darf auf DIESEM Gerät das WebGL-Motiv laufen?
 *
 * Reihenfolge ist Absicht: die kostenlosen Abfragen zuerst. `supportsMotifWebGL`
 * erzeugt für seine Antwort einen echten `webgl2`-Kontext — wer Bewegung
 * abbestellt hat oder als langsames Gerät bekannt ist, soll keinen einzigen
 * Kontext auslösen.
 *
 * Per-Device-Fallback (CLAUDE.md 3), kein projektweiter Verzicht.
 */
export function motifEnabled(): boolean {
  return !prefersReducedMotion() && !rememberedSlowDevice() && supportsMotifWebGL();
}
