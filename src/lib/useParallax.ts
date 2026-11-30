import { useEffect, type RefObject } from "react";
import { useMotionValue, type MotionValue } from "motion/react";

/**
 * Scroll-gebundene Parallaxe (Iteration 6): liefert einen Versatz in px, der
 * beim Durchqueren des Fensters von +px (Element kommt unten herein) nach −px
 * (verlässt oben) läuft.
 *
 * Gemessen wird die Dokumentlage über die `offsetTop`-Kette — NICHT per
 * `getBoundingClientRect`, das den eigenen Versatz mitmessen und sich
 * aufschaukeln würde. Neu vermessen nur bei Grössenänderung; pro Scroll-
 * Frame bleibt eine Subtraktion. (Motions `useScroll` rechnet genauso,
 * verlangt aber einen nicht-statischen Scroll-Container und warnt sonst in
 * der Konsole.)
 */
export function useParallax(ref: RefObject<HTMLElement>, px: number, enabled: boolean): MotionValue<number> {
  const y = useMotionValue(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) {
      y.set(0);
      return;
    }
    let top = 0;
    let height = 0;
    const measure = () => {
      let t = 0;
      for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) t += n.offsetTop;
      top = t;
      height = el.offsetHeight;
    };
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      // 0 = Oberkante erreicht den unteren Rand, 1 = Unterkante verlässt oben.
      const p = (window.scrollY + vh - top) / (vh + height);
      const c = Math.min(1, Math.max(0, p));
      y.set(Math.round((1 - 2 * c) * px * 10) / 10);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      onScroll();
    };
    measure();
    update();
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, px, enabled, y]);
  return y;
}
