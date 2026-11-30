import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion, useMotionTemplate, useScroll, useSpring, useTransform } from "motion/react";
import { useReducedMotion } from "../lib/springGestures";
import type { HomeTimeline } from "../lib/homeTimeline";

/* ==========================================================================
   Effects — the site deliberately does NOT run on one medium. Besides the
   particles and the path line there are: a liquid lens on project media,
   a velocity-driven marquee, a ribbon that draws in loops,
   scroll-read text, a letter wave and a parallax cover. Each lives here, each
   respects reduced motion, each cleans up after itself.
   ========================================================================== */

/**
 * LensMedia — hover on a media block: a short liquid wobble (SVG displacement
 * map), a lens-blur pulse that snaps into focus, a small shake and a slow push
 * in. All spring driven and interruptible; nothing runs while idle.
 */
export function LensMedia({ active, children }: { active: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const id = useId().replace(/:/g, "");
  const mapRef = useRef<SVGFEDisplacementMapElement | null>(null);
  const wobble = useSpring(0, { stiffness: 90, damping: 9, mass: 0.9 });
  const blur = useSpring(0, { stiffness: 140, damping: 20 });
  const shake = useSpring(0, { stiffness: 520, damping: 7, mass: 0.5 });
  const zoom = useSpring(1.1, { stiffness: 120, damping: 22 });
  // Depth: the image is a little larger than its frame and shifts against the pointer.
  const px = useSpring(0, { stiffness: 150, damping: 20 });
  const py = useSpring(0, { stiffness: 150, damping: 20 });
  const [filtering, setFiltering] = useState(false);
  const filter = useMotionTemplate`url(#${id}) blur(${blur}px)`;

  useEffect(() => wobble.on("change", (v) => mapRef.current?.setAttribute("scale", Math.abs(v).toFixed(2))), [wobble]);

  useEffect(() => {
    if (reduced) return;
    if (active) {
      setFiltering(true);
      // Kick, then let the springs settle: out of focus → sharp, displaced → still.
      wobble.jump(34);
      wobble.set(0);
      blur.jump(7);
      blur.set(0);
      shake.jump(1.4);
      shake.set(0);
      zoom.set(1.16);
      return;
    }
    zoom.set(1.1);
    px.set(0);
    py.set(0);
    const off = window.setTimeout(() => setFiltering(false), 900);
    return () => window.clearTimeout(off);
  }, [active, reduced, wobble, blur, shake, zoom, px, py]);

  return (
    <motion.div
      className="card__media-inner"
      style={{ scale: reduced ? 1 : zoom, x: px, y: py, rotate: shake, filter: filtering ? filter : undefined }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const r = e.currentTarget.parentElement?.getBoundingClientRect();
        if (!r) return;
        px.set(-((e.clientX - r.left) / r.width - 0.5) * 26);
        py.set(-((e.clientY - r.top) / r.height - 0.5) * 18);
      }}
    >
      {filtering ? (
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
          <filter id={id} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.011 0.019" numOctaves="2" seed="7" result="n" />
            <feDisplacementMap ref={mapRef} in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      ) : null}
      {children}
    </motion.div>
  );
}

/**
 * Marquee — one line of words that drifts on its own and is pushed by the
 * scroll: faster when you scroll down, backwards when you scroll up.
 * Decorative (the same words are real content in the skills section).
 */
export function Marquee({ items }: { items: readonly string[] }) {
  const reduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    const host = hostRef.current;
    if (!track || !host || reduced) return;
    let raf = 0;
    let offset = 0;
    let last = performance.now();
    let lastScroll = window.scrollY;
    let push = 0;
    let running = false;
    const half = () => track.scrollWidth / 2;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 50) / 1000;
      last = now;
      const sy = window.scrollY;
      push += (sy - lastScroll) * 0.9;
      lastScroll = sy;
      push *= 0.9;
      offset -= 46 * dt + push * dt * 6;
      const h = half() || 1;
      if (offset <= -h) offset += h;
      if (offset > 0) offset -= h;
      track.style.transform = `translate3d(${offset.toFixed(2)}px,0,0)`;
      if (running) raf = requestAnimationFrame(tick);
    };
    // Only animate while the band is on screen.
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) {
        running = true;
        last = performance.now();
        lastScroll = window.scrollY;
        raf = requestAnimationFrame(tick);
      } else if (!entry.isIntersecting && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    });
    io.observe(host);
    return () => {
      running = false;
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  const row = (hidden: boolean) =>
    items.map((item, i) => (
      <span key={`${hidden ? "b" : "a"}-${item}`} className={i % 2 === 0 ? "marquee__item" : "marquee__item marquee__item--outline"}>
        {item}
        <i aria-hidden="true">✦</i>
      </span>
    ));
  return (
    <div className="marquee" ref={hostRef} aria-hidden="true">
      <div className="marquee__track" ref={trackRef}>
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/**
 * useSectionProgress — progress of an element through the viewport, taken from
 * the ONE home scroll driver (no trigger of its own): 0 when the element's top
 * reaches `start` of the viewport height, 1 when its bottom reaches `end`.
 */
export function useSectionProgress(
  timeline: HomeTimeline | null,
  ref: React.RefObject<HTMLElement | null>,
  onProgress: (t: number) => void,
  start = 0.92,
  end = 0.55
) {
  const cb = useRef(onProgress);
  cb.current = onProgress;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let top = 0;
    let height = 1;
    const measure = () => {
      const r = el.getBoundingClientRect();
      top = r.top + window.scrollY;
      height = Math.max(r.height, 1);
    };
    const apply = () => {
      const vh = window.innerHeight;
      const a = top - vh * start;
      const b = top + height - vh * end;
      cb.current(Math.min(1, Math.max(0, (window.scrollY - a) / Math.max(b - a, 1))));
    };
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      apply();
    });
    ro.observe(document.documentElement);
    if (!timeline) {
      cb.current(1);
      return () => ro.disconnect();
    }
    // The timeline reports every change of the shared progress, also during scrub catch-up.
    const off = timeline.subscribe(apply);
    return () => {
      off();
      ro.disconnect();
    };
  }, [timeline, ref, start, end]);
}

/** Thick ribbon that draws itself in loops while its band scrolls through the viewport. */
export function Ribbon({ timeline, d, viewBox, className }: { timeline: HomeTimeline | null; d: string; viewBox: string; className?: string }) {
  const reduced = useReducedMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const draw = useSpring(reduced ? 1 : 0, { stiffness: 120, damping: 26 });
  useEffect(
    () =>
      draw.on("change", (v) => {
        if (pathRef.current) pathRef.current.style.strokeDashoffset = String(1 - v);
      }),
    [draw]
  );
  useSectionProgress(timeline, hostRef, (t) => draw.set(reduced ? 1 : t), 0.9, 0.62);
  return (
    <div ref={hostRef} className={className ? `ribbon ${className}` : "ribbon"} aria-hidden="true" data-motif-layer="ribbon">
      <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
        <path ref={pathRef} d={d} pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: reduced ? 0 : 1 }} />
      </svg>
    </div>
  );
}

/** Text that is "read" by the scroll: words turn from faint to full as the block passes the middle of the screen. */
export function ScrollWords({ text, className }: { text: string; className?: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLParagraphElement | null>(null);
  const words = text.split(" ");
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const t = (vh * 0.86 - r.top) / (r.height + vh * 0.36);
      el.style.setProperty("--read", Math.min(1, Math.max(0, t)).toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced]);
  return (
    <p ref={ref} className={className ? `read ${className}` : "read"} style={{ ["--n" as string]: words.length } as CSSProperties} data-read>
      {words.map((word, i) => (
        <span key={`${word}-${i}`} style={{ ["--i" as string]: i } as CSSProperties}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}

/** Cover that moves slower than the page and eases out of a slight zoom while it scrolls by. */
export function ParallaxCover({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-7%", "7%"]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1.16, 1.08, 1.02]);
  return (
    <div ref={ref} className="parallax">
      <motion.div style={reduced ? undefined : { y, scale }}>{children}</motion.div>
    </div>
  );
}
