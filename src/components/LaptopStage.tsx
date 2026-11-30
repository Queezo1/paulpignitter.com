import { Component, Suspense, lazy, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useSectionProgress } from "./Effects";
import type { HomeTimeline } from "../lib/homeTimeline";
import { motifEnabled } from "../lib/motifSupport";
import { cycleTheme, useTheme } from "../lib/theme";
import { UI } from "../content/ui";

/**
 * LaptopStage — the stage of the profile section. It hosts the real 3D laptop
 * (own lazy chunk, own canvas that exists only while the stage is near the
 * viewport) and marks the point the knight's particles fly into
 * (`data-motif-slot="intro"`, measured by the particle layout).
 *
 * Per-device fallback, exactly like the particles: without WebGL2, with
 * reduced motion / "Reduce effects" or on a device measured as too slow, a
 * drawn poster of the open laptop stands here instead.
 *
 * The stage is a button: a click recolours the whole site, like every other
 * 3D field.
 */
const Laptop3D = lazy(() => import("../three/Laptop"));

/** Line drawing of the open laptop — poster, loading bridge and error fallback. */
function LaptopPoster() {
  return (
    <svg className="laptop__poster" viewBox="0 0 480 360" role="img" aria-label={UI.home.laptopLabel} data-laptop-poster>
      <g fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M96 46h288a12 12 0 0 1 12 12v176H84V58a12 12 0 0 1 12-12z" fill="var(--ink)" />
        <path d="M52 250h376l26 44a10 10 0 0 1-9 15H35a10 10 0 0 1-9-15z" fill="var(--paper-2)" />
        <path d="M188 286h104" />
      </g>
      <g stroke="var(--accent-on-dark)" strokeWidth="5" strokeLinecap="round">
        <path d="M118 88h96M118 116h170M134 144h120M134 172h188M118 200h64" />
      </g>
    </svg>
  );
}

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[laptop] 3D scene disabled:", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function LaptopStage({ timeline, className }: { timeline: HomeTimeline | null; className?: string }) {
  const theme = useTheme();
  const hostRef = useRef<HTMLButtonElement | null>(null);
  const progressRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [enabled, setEnabled] = useState(() => motifEnabled());
  const [near, setNear] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  useSectionProgress(timeline, hostRef, (t) => (progressRef.current = t), 0.96, 0.7);

  // Mount the canvas shortly before the stage arrives, drop it when it is far away.
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const mount = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "70% 0px" });
    const draw = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting));
    mount.observe(el);
    draw.observe(el);
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    // A device measured as too slow switches every 3D layer to its poster.
    const root = document.documentElement;
    const mo = new MutationObserver(() => {
      if (root.dataset.motifFallback === "slow-device") setEnabled(false);
    });
    mo.observe(root, { attributes: true, attributeFilter: ["data-motif-fallback"] });
    return () => {
      mount.disconnect();
      draw.disconnect();
      mo.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    pointerRef.current.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointerRef.current.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  };

  const poster = <LaptopPoster />;
  return (
    <button
      ref={hostRef}
      type="button"
      className={className ? `laptop ${className}` : "laptop"}
      data-wave-field
      data-laptop={enabled ? "3d" : "poster"}
      aria-label={UI.a11y.recolour}
      onPointerMove={onMove}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const fromKeyboard = e.detail === 0;
        cycleTheme(fromKeyboard ? r.left + r.width / 2 : e.clientX, fromKeyboard ? r.top + r.height / 2 : e.clientY);
      }}
    >
      {/* The knight's particles gather in the middle of this (empty) slot. */}
      <span className="laptop__slot" data-motif-slot="intro" aria-hidden="true" />
      {enabled && near ? (
        <Boundary fallback={poster}>
          <Suspense fallback={null}>
            <Laptop3D progressRef={progressRef} pointerRef={pointerRef} accent={theme.accent} active={onScreen && tabVisible} />
          </Suspense>
        </Boundary>
      ) : enabled ? null : (
        poster
      )}
    </button>
  );
}
