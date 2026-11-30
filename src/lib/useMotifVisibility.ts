import { useEffect, useRef, useState } from "react";

/**
 * useMotifVisibility — EIN Zustand, ZWEI Konsumenten.
 *
 * PFLICHT aus PITCH_CONCEPT_PIPELINE.md („Rendering-Pause bei Unsichtbarkeit“):
 * `opacity: 0` stoppt kein WebGL-Rendering. Die GPU-Simulation und ein
 * eventueller Bloom-/Postprocessing-Pass laufen sonst mit vollen Kosten
 * weiter, ohne jeden visuellen Gegenwert.
 *
 * Deshalb wird die Sichtbarkeit hier an GENAU EINER Stelle berechnet. Der
 * zurückgegebene Wert speist gleichzeitig
 *   (a) die CSS-Deckkraft des Canvas-Wrappers und
 *   (b) `<Canvas frameloop={visible ? "always" : "never"}>`.
 * Es gibt bewusst keinen zweiten, potenziell abweichenden Schwellwert — genau
 * dieser Fall war im Vorgängerprojekt die Ursache dafür, dass ein optisch
 * ausgeblendetes Motiv weiterrechnete.
 *
 * Zwei Gründe können die Sichtbarkeit aufheben:
 *   1. Der Dokumentbereich, in dem die Formation verankert ist, hat den
 *      Bildschirm verlassen (`area`; auf der Startseite liegt das Motiv
 *      viewport-fest, dort wird `area` weggelassen).
 *   2. Der Tab ist im Hintergrund (`document.hidden`) — dann ist jede
 *      Simulation reine Verschwendung, auch bei einem viewport-festen Motiv.
 */
export interface MotifVisibilityOptions {
  /**
   * Dokumentbereich (in Dokument-Pixeln), in dem die Formation liegt.
   * Weglassen für viewport-feste Motive (Startseite).
   */
  area?: { top: number; bottom: number } | null;
  /** Vorlaufband in Pixeln, damit die Formation nicht hart an der Kante einsetzt. */
  margin?: number;
}

export function useMotifVisibility({ area = null, margin = 220 }: MotifVisibilityOptions = {}) {
  const [visible, setVisible] = useState(true);
  const visibleRef = useRef(true);

  useEffect(() => {
    let frame: number | null = null;

    const compute = () => {
      frame = null;
      if (document.hidden) {
        if (visibleRef.current) {
          visibleRef.current = false;
          setVisible(false);
        }
        return;
      }
      let next = true;
      if (area) {
        const top = window.scrollY - margin;
        const bottom = window.scrollY + window.innerHeight + margin;
        next = area.bottom >= top && area.top <= bottom;
      }
      if (next !== visibleRef.current) {
        visibleRef.current = next;
        setVisible(next);
      }
    };

    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(compute);
    };

    compute();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", compute);

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", compute);
    };
  }, [area, margin]);

  return visible;
}
