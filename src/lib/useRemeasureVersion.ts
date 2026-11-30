import { useEffect, useState } from "react";
import { REVEAL_SETTLED_EVENT } from "./revealSystem";

/**
 * A number that changes whenever the motif geometry has to be measured again:
 * window resize (debounced), web fonts finished loading, text reveals settled.
 */
export function useRemeasureVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let timer: number | null = null;
    let lastWidth = window.innerWidth;
    let lastHeight = window.innerHeight;
    const bump = () => setVersion((v) => v + 1);
    const onResize = () => {
      // Mobile browsers fire `resize` when the address bar collapses: a height-only
      // change below 120 px is not a new layout.
      const dw = Math.abs(window.innerWidth - lastWidth);
      const dh = Math.abs(window.innerHeight - lastHeight);
      if (dw === 0 && dh < 120) return;
      lastWidth = window.innerWidth;
      lastHeight = window.innerHeight;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(bump, 180);
    };
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) bump();
    });
    window.addEventListener("resize", onResize);
    window.addEventListener(REVEAL_SETTLED_EVENT, bump);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener(REVEAL_SETTLED_EVENT, bump);
    };
  }, []);
  return version;
}
