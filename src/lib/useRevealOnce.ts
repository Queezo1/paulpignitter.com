import { useEffect, useState, type RefObject } from "react";

/**
 * Einmaliges Scroll-Reveal, das NIE hängen bleibt (Iteration 3).
 *
 * Motions `whileInView` hängt allein am IntersectionObserver. Auf langsamen
 * Geräten (gemessen: WebKit ohne GPU-Komposition) liefert der Observer bei
 * schnellem Scrollen manchmal keinen Treffer für eine Karte, die nur kurz im
 * Bild war — sie blieb dann dauerhaft bei Deckkraft 0,01 (unsichtbar, axe:
 * Kontrast 1,01). Zusätzlich zum Observer prüft deshalb ein rAF-gedrosselter
 * Scroll-Lauscher die Lage direkt: hat die Oberkante die Auslöselinie schon
 * einmal unterschritten (im Bild ODER bereits vorbeigescrollt), wird
 * aufgedeckt. Beide Wege räumen sich beim ersten Treffer bzw. Unmount auf.
 */
export function useRevealOnce(ref: RefObject<Element>, amount: number): boolean {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || revealed) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      if (r.top + r.height * amount <= window.innerHeight) setRevealed(true);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setRevealed(true);
      },
      { threshold: amount }
    );
    io.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    check();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, amount, revealed]);
  return revealed;
}
