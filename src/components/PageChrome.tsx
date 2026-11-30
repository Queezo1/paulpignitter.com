import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

/**
 * Zwei ruhige Orientierungs-Details (Iteration 6, Lusion-Prinzip):
 *
 * ScrollProgress — schmale senkrechte Spur am rechten Rand, deren Füllung
 * dem Lesefortschritt folgt (lusion.co: `#scroll-indicator`, 20 % der
 * Fensterhöhe). Nur `transform: scaleY`, ein rAF je Scroll-Frame, kein
 * Layout. Rein dekorativ (`aria-hidden`) — die Scrollleiste des Browsers
 * bleibt die eigentliche Anzeige.
 *
 * RouteBar — beim Seitenwechsel zieht eine feine Linie einmal über den
 * oberen Rand und blendet aus. Sie begleitet den Partikel-Übergang, statt
 * ihn mit einem Vorhang zu verdecken (der Formwechsel ist der eigentliche
 * Übergang und muss in ≤ 600 ms sichtbar sein).
 */
export function ScrollProgress() {
  const barRef = useRef<HTMLSpanElement | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleY(${p.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [pathname]);

  return (
    <div className="scroll-progress" aria-hidden="true">
      <span ref={barRef} className="scroll-progress__bar" />
    </div>
  );
}

export function RouteBar() {
  const { pathname } = useLocation();
  // Vergleich mit dem letzten Pfad statt „erster Lauf"-Flag: StrictMode
  // führt Effekte doppelt aus und hätte die Linie beim Laden gezeigt.
  const last = useRef(pathname);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    setRun((n) => n + 1);
  }, [pathname]);
  if (run === 0) return null;
  return <span key={run} className="route-bar" aria-hidden="true" />;
}
