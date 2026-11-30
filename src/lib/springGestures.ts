import { useSyncExternalStore } from "react";
import { effectsReduced } from "./environment";
import type { TargetAndTransition } from "motion/react";

/**
 * EINE Regel für Feder-Gesten statt einer Liste von Stellen.
 *
 * ZWEI BEFUNDE HABEN ZU DIESEM MODUL GEFÜHRT.
 *
 * **`MotionConfig reducedMotion="user"` reicht nicht** (Prüfbericht N21). Die
 * Einstellung schaltet Transform-Animationen nicht ab, sie setzt sie auf
 * `{ type: false }` — der Zielwert wird dann OHNE Animation gesetzt. Gemessen
 * mit `prefers-reduced-motion: reduce`: der Menüpunkt sprang weiterhin 2 px,
 * ein Wegweiser-Link 4 px, die Schaltfläche skalierte. Für jemanden, der
 * Bewegung abgeschaltet hat, ist ein Sprung ohne Übergang nicht besser als
 * eine Animation — er ist schlechter. `CONCEPT.md` 6.1 sagt „Opacity-Fade" zu,
 * und ein Sprung ist keiner.
 *
 * **Und `whileTap` auf einer Hülle erzeugt einen Tabstopp** (Prüfbericht N26).
 * Motion ergänzt an einem nicht-interaktiven Element mit `whileTap` ein
 * `tabindex="0"`, damit die Geste per Tastatur auslösbar ist. Die
 * `motion.span`-Hüllen um die Links brachten dadurch 17 zusätzliche,
 * rollenlose Tabstopps auf der Startseite und 84 über zehn Routen — jeder
 * unmittelbar vor dem Link, den er umschliesst. axe meldet das nicht.
 *
 * Deshalb hier beides an einer Stelle: die Gesten werden bei reduzierter
 * Bewegung GAR NICHT gesetzt (nicht nur nicht animiert), und sie gehören auf
 * das interaktive Element selbst, nie auf eine Hülle darum. Eine Aufzählung
 * einzelner Komponenten wäre wieder eine Liste, die jemand vergisst
 * nachzuziehen — genau der Fehlertyp, der in diesem Projekt schon mehrfach
 * aufgetreten ist.
 */

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function snapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return effectsReduced() || window.matchMedia(QUERY).matches;
}

/**
 * Reagiert auf eine Änderung der Systemeinstellung zur Laufzeit — wer sie
 * umstellt, soll die Seite nicht neu laden müssen.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

export interface SpringGestures {
  whileHover?: TargetAndTransition;
  whileTap?: TargetAndTransition;
}

/**
 * Gibt die Gesten zurück — oder ein leeres Objekt, wenn der Besucher
 * reduzierte Bewegung eingestellt hat. Zum Verteilen per Spread gedacht:
 * `<motion.a {...useSpringGestures({ whileHover: { y: -2 } })} />`
 */
export function useSpringGestures(gestures: SpringGestures): SpringGestures {
  return useReducedMotion() ? {} : gestures;
}

/** Die eine Federkennlinie des Projekts (`CONCEPT.md` 6.1). */
export const SPRING = { type: "spring" as const, stiffness: 500, damping: 30 };
