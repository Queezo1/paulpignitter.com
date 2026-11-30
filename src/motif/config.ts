/**
 * Motiv-Konfiguration ohne three-Import (auch im Hauptbundle nutzbar).
 */

/** Ab dieser Breite läuft die Bloom-Kette; darunter direkte Tinte. */
export const POSTPROCESSING_MIN_WIDTH = 768;

/**
 * Partikelraster: 120² = 14.400 Desktop, 88² = 7.744 schmal. Hängt NUR an der
 * Breite, nie am Routentyp — sonst würde der Simulationspuffer beim
 * Seitenwechsel neu aufgebaut und der durchgehende Übergang wäre ein Neustart.
 */
export function pickTextureSize(viewportWidth: number): number {
  return viewportWidth < POSTPROCESSING_MIN_WIDTH ? 88 : 120;
}

/** DPR-Obergrenze (CLAUDE.md 3: max. 2; auf Telefonen 1,5). */
export function pickMaxDpr(viewportWidth: number): number {
  return viewportWidth < POSTPROCESSING_MIN_WIDTH ? 1.5 : 2;
}

/** Tinte der Partikel — dekorative Markenfarbe (CONCEPT.md 3.1, nie Text). */
export const ACCENT_INK = "#5b2bff";
