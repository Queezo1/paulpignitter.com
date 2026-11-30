import { prefersReducedMotion } from "./environment";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** Die laufende Lenis-Instanz (für `scrollToTop`); `null` ohne Smooth-Scroll. */
let current: Lenis | null = null;

/**
 * Sanft ganz nach oben (Iteration 5d, Auftraggeber: Klick auf die Marke führt
 * immer nach oben — auch wenn man schon auf der Startseite ist). Über Lenis,
 * damit dessen Zustand und die gescrubbte Timeline mitlaufen; bei „Bewegung
 * reduzieren" sofort.
 */
export function scrollToTop(): void {
  const reduced = prefersReducedMotion();
  if (current) current.scrollTo(0, reduced ? { immediate: true, force: true } : { duration: 1.1, force: true });
  else window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

export function setupLenis() {
  // QA-Schalter (wie `__disableGlass`): Vergleichsmessung ohne Smooth-Scroll.
  if ((window as unknown as { __disableLenis?: boolean }).__disableLenis) {
    return { lenis: null, destroy: () => {} };
  }
  const reduced = prefersReducedMotion();

  const lenis = new Lenis({
    duration: reduced ? 0 : 1.2,
    easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: !reduced,
  });

  lenis.on("scroll", ScrollTrigger.update);
  current = lenis;

  const onTick = (time: number) => {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(onTick);
  gsap.ticker.lagSmoothing(0);

  return {
    lenis,
    destroy: () => {
      gsap.ticker.remove(onTick);
      if (current === lenis) current = null;
      lenis.destroy();
    },
  };
}
