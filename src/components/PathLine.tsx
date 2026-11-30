import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import gsap from "gsap";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { motion } from "motion/react";
import type { HomeTimeline } from "../lib/homeTimeline";
import { PEN_Y, measureHomeScroll } from "../motif/homeLayout";
import { useReducedMotion } from "../lib/springGestures";
import { sampleByArcLength, wavePaths } from "../lib/penPath";

gsap.registerPlugin(MorphSVGPlugin);

/**
 * PenLine — der DOMINANTE Linienmoment und zweite Hälfte des
 * Medienwechsels (TRANSITIONS_STORYBOARD Ü3–Ü5, CONCEPT.md 5.1).
 *
 * Die Partikel verlöschen in der „Stiftspitze" — einem festen Viewport-Punkt
 * (42 % Höhe, Mitte der Rinne). Genau dort beginnt diese Linie. Sie ist immer
 * bis zu der Stelle gezeichnet, die gerade auf Höhe der Stiftspitze steht:
 * der Stift „schreibt" den Behandlungsweg synchron zum Scroll durch die drei
 * Ablauf-Knoten und an den Leistungskarten entlang. Am Ende der Rinne treten
 * die Partikel am selben Punkt wieder aus, und die Linie morpht
 * (MorphSVGPlugin) vom schwingenden Weg in eine ruhige Schiene und tritt auf
 * Nebenakzent-Stärke zurück.
 *
 * DOMINANT, nicht Nebenakzent (Pipeline Runde 4): 4 px Kern mit Farbverlauf,
 * 16 px Glow-Unterlage, leuchtender Kopf, zündende Knoten.
 *
 * EIN Treiber: Zeichenfortschritt und Morph kommen aus DEMSELBEN
 * Timeline-Fortschritt wie die Partikel (`timeline.subscribe`), umgerechnet
 * über DIESELBE Anker-Messung (`measureHomeScroll`). Kein eigener Trigger.
 *
 * Kollisionsregel: die Linie liegt ausschliesslich in der textfreien Rinne
 * (`.pen-track__gutter`); die Schwingung bleibt innerhalb von 18–82 % ihrer
 * Breite, der Glow (±8 px) ebenso.
 */

interface Geometry {
  width: number;
  height: number;
  wave: string;
  straight: string;
  /** Knoten in Rinnen-Koordinaten + ihr Bruchteil der Bogenlänge. */
  nodes: { x: number; y: number; frac: number }[];
  /** Abgetastete y/x-Werte entlang der Bogenlänge (für y → Länge). */
  ys: Float32Array;
  xs: Float32Array;
}

const SAMPLES = 720;

export function PathLine({
  timeline,
  trackRef,
  nodeRefs,
}: {
  timeline: HomeTimeline | null;
  trackRef: RefObject<HTMLElement | null>;
  nodeRefs: RefObject<(HTMLElement | null)[]>;
}) {
  const reduced = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const coreRef = useRef<SVGPathElement | null>(null);
  const glowRef = useRef<SVGPathElement | null>(null);
  const headRef = useRef<SVGCircleElement | null>(null);
  const morphRef = useRef<gsap.core.Timeline | null>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [reached, setReached] = useState<boolean[]>([]);
  const reachedRef = useRef<boolean[]>([]);
  /** Gecachte Anker-Messung — Layout wird NICHT pro Frame gelesen. */
  const scrollRef = useRef<ReturnType<typeof measureHomeScroll>>(null);

  // --- Messung -------------------------------------------------------------
  const measure = useCallback(() => {
    const svg = svgRef.current;
    const track = trackRef.current;
    if (!svg || !track) return;
    const box = svg.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const nodeYs = (nodeRefs.current ?? [])
      .filter((n): n is HTMLElement => n !== null)
      .map((n) => {
        const r = n.getBoundingClientRect();
        return r.top + r.height / 2 - box.top;
      });
    scrollRef.current = measureHomeScroll();
    const { wave, straight, waveCubics } = wavePaths(box.width, box.height, nodeYs, 0.32);
    const { xs, ys } = sampleByArcLength(waveCubics, SAMPLES);
    const fracAtY = (y: number) => {
      let lo = 0;
      let hi = SAMPLES;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (ys[mid] < y) lo = mid + 1;
        else hi = mid;
      }
      return lo / SAMPLES;
    };
    setGeo({
      width: box.width,
      height: box.height,
      wave,
      straight,
      nodes: nodeYs.map((y) => ({ x: box.width / 2, y, frac: fracAtY(y) })),
      ys,
      xs,
    });
  }, [trackRef, nodeRefs]);

  useEffect(() => {
    measure();
    const track = trackRef.current;
    const ro = new ResizeObserver(() => measure());
    if (track) ro.observe(track);
    window.addEventListener("resize", measure);
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });
    return () => {
      cancelled = true;
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, trackRef]);

  // --- Morph-Timeline (pausiert, progress() aus dem EINEN Fortschritt) -----
  useEffect(() => {
    const core = coreRef.current;
    const glow = glowRef.current;
    if (!geo || !core || !glow) return;
    core.setAttribute("d", geo.wave);
    glow.setAttribute("d", geo.wave);
    const tl = gsap.timeline({ paused: true });
    tl.to(core, { morphSVG: geo.straight, ease: "none", duration: 1 }, 0).to(
      glow,
      { morphSVG: geo.straight, ease: "none", duration: 1 },
      0
    );
    // Tweens vorwärmen: MorphSVG richtet die Pfade erst beim ersten Rendern
    // ein — das soll nicht mitten in einen Scroll-Frame fallen.
    tl.progress(1).progress(0);
    morphRef.current = tl;
    return () => {
      tl.kill();
      morphRef.current = null;
    };
  }, [geo]);

  // --- Zeichnen ------------------------------------------------------------
  useEffect(() => {
    if (!geo) return;
    const core = coreRef.current;
    const glow = glowRef.current;
    const head = headRef.current;
    if (!core || !glow || !head) return;

    const apply = (p: number) => {
      const scroll = scrollRef.current;
      let drawn = 1;
      let morph = 0;
      if (!reduced && scroll && timeline) {
        const scrollY = p * scroll.maxScroll;
        const penLocal = scrollY + PEN_Y * window.innerHeight - scroll.track.top;
        if (penLocal <= 0) drawn = 0;
        else if (penLocal >= geo.height) drawn = 1;
        else {
          let lo = 0;
          let hi = SAMPLES;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (geo.ys[mid] < penLocal) lo = mid + 1;
            else hi = mid;
          }
          drawn = lo / SAMPLES;
        }
        const { fadeInStart, fadeInEnd } = scroll.media;
        morph = Math.min(1, Math.max(0, (p - fadeInStart) / Math.max(fadeInEnd - fadeInStart, 1e-4)));
      }
      morphRef.current?.progress(morph);

      const width = 5 - 3.75 * morph;
      const glowOpacity = 0.26 * (1 - morph);
      const lineOpacity = 1 - 0.55 * morph;
      core.style.strokeDashoffset = String(1 - drawn);
      glow.style.strokeDashoffset = String(1 - drawn);
      core.style.strokeWidth = `${width}px`;
      core.style.opacity = String(lineOpacity);
      glow.style.opacity = String(glowOpacity);

      const idx = Math.round(drawn * SAMPLES);
      const writing = drawn > 0.001 && drawn < 0.999;
      head.setAttribute("cx", String(geo.xs[idx] ?? geo.width / 2));
      head.setAttribute("cy", String(geo.ys[idx] ?? 0));
      head.style.opacity = writing ? "1" : "0";

      const next = geo.nodes.map((n) => drawn >= n.frac - 0.002);
      if (next.some((v, i) => v !== reachedRef.current[i])) {
        reachedRef.current = next;
        setReached(next);
      }
      window.__penLine = { drawn, strokeWidth: width, morph, glow: glowOpacity, nodes: geo.nodes.map((n) => n.frac) };
    };

    if (!timeline) {
      apply(1);
      return;
    }
    return timeline.subscribe(apply);
  }, [geo, timeline, reduced]);

  return (
    <svg
      ref={svgRef}
      className="pen-svg"
      aria-hidden="true"
      data-motif-layer="pen-line"
      width="100%"
      height="100%"
    >
      <defs>
        <linearGradient id="pen-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--accent)" }} />
          <stop offset="55%" style={{ stopColor: "color-mix(in srgb, var(--accent) 70%, #000)" }} />
          <stop offset="100%" style={{ stopColor: "var(--accent)" }} />
        </linearGradient>
        <radialGradient id="pen-head">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" style={{ stopColor: "var(--accent)" }} />
          <stop offset="100%" style={{ stopColor: "var(--accent)" }} stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        ref={glowRef}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={18}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1 1"
        style={{ strokeDashoffset: 1, opacity: 0.26 }}
      />
      <path
        ref={coreRef}
        fill="none"
        stroke="url(#pen-gradient)"
        strokeWidth={5}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1 1"
        style={{ strokeDashoffset: 1 }}
      />
      {geo?.nodes.map((n, i) => (
        <motion.circle
          key={i}
          cx={n.x}
          cy={n.y}
          r={8}
          className="pen-node"
          data-reached={reached[i] ? "true" : "false"}
          initial={false}
          animate={
            reached[i]
              ? { scale: 1 }
              : { scale: 0.55 }
          }
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        />
      ))}
      <circle ref={headRef} r={10} fill="url(#pen-head)" style={{ opacity: 0 }} />
    </svg>
  );
}
