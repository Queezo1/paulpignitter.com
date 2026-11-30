import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./environment";

gsap.registerPlugin(ScrollTrigger);

/**
 * DER EINE scrollProgress-Treiber der Startseite (TRANSITIONS_STORYBOARD 0):
 * eine GSAP-Timeline mit `scrub`, gehängt an EINEN ScrollTrigger. Sie scrubbt
 * einen reinen Fortschritts-Proxy; dessen Wert landet ungequantisiert in
 * `progressRef` und wird an die Abonnenten gemeldet.
 *
 * Konsumenten (alle lesen DENSELBEN Wert, keiner hat einen eigenen Trigger):
 * GPGPU-Stage-Blend, Kamerafahrt, Hero-Shader, Medienwechsel-Deckkraft,
 * Zeichen- und Morph-Fortschritt der dominanten Linie.
 */
export interface HomeTimeline {
  progressRef: { current: number };
  velocityRef: { current: number };
  subscribe: (listener: (p: number) => void) => () => void;
  destroy: () => void;
}

/** Ab dieser Scroll-Geschwindigkeit (px/s) ist der Aberrations-Impuls voll. */
const VELOCITY_FULL_SCALE = 2600;

export function createHomeTimeline(scrollRoot: HTMLElement): HomeTimeline {
  const progressRef = { current: 0 };
  const velocityRef = { current: 0 };
  const listeners = new Set<(p: number) => void>();

  const publish = (p: number) => {
    progressRef.current = p;
    window.__homeProgress = p;
    for (const l of listeners) l(p);
  };

  const subscribe = (listener: (p: number) => void) => {
    listeners.add(listener);
    listener(progressRef.current);
    return () => {
      listeners.delete(listener);
    };
  };

  if (prefersReducedMotion()) {
    // Kein Scrub bei reduzierter Bewegung: statische Posters, Linie voll gezeichnet.
    publish(1);
    return { progressRef, velocityRef, subscribe, destroy: () => listeners.clear() };
  }

  const proxy = { p: 0 };
  const timeline = gsap.timeline({
    /*
     * Über die GESAMTE Scrollstrecke (0 … max), nicht über den Home-Container:
     * dann gilt exakt p = scrollY / maxScroll — dieselbe Grösse, mit der
     * `measureHomeScroll` die Anker, die Linie und die Partikel rechnen. Mit
     * „top top … bottom bottom" am Container lief der Fortschritt um die
     * Navbar-Höhe und den Footer versetzt (gemessen: 0,317 statt 0,283 bei
     * 1.300 px) — die Linie begann zu zeichnen, bevor die Partikel die
     * Stiftspitze erreicht hatten.
     */
    scrollTrigger: {
      trigger: scrollRoot,
      start: 0,
      /*
       * Ende nach DERSELBEN Formel wie `measureHomeScroll` (Iteration 3,
       * QA-Befund F-12): ScrollTriggers eigenes „max" lag in der
       * Mobil-Emulation um ~5 % daneben (bei 70 % Seite stand p bei 73,65 %)
       * — Anker und Treiber rechneten mit zwei verschiedenen Strecken.
       */
      end: () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight),
      scrub: 0.6,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        const impulse = Math.min(Math.abs(self.getVelocity()) / VELOCITY_FULL_SCALE, 1);
        if (impulse > velocityRef.current) velocityRef.current = impulse;
      },
    },
  });
  timeline.to(proxy, { p: 1, ease: "none", duration: 1, onUpdate: () => publish(proxy.p) });
  publish(0);

  return {
    progressRef,
    velocityRef,
    subscribe,
    destroy: () => {
      // CLAUDE.md 2c: ScrollTrigger explizit zerstören, kein fire-and-forget.
      timeline.scrollTrigger?.kill();
      timeline.kill();
      listeners.clear();
    },
  };
}
