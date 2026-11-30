import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useReducedMotion } from "../lib/springGestures";
import { useRevealOnce } from "../lib/useRevealOnce";
import { PlaceholderMedia } from "./PlaceholderMedia";
import type { Project } from "../content/types";
import { categoryLine } from "../content/projects";

/* ==========================================================================
   Details — media that opens up:

     Curtain        media that opens like a shutter when it scrolls in
     ExpandCover    a cover that opens from an inset card to full width
     IndexList      project rows with a preview that leans in on hover

   Spring driven, interruptible, silent under reduced motion.
   ========================================================================== */

/** Media that opens like a shutter when it scrolls into view, easing out of a zoom. */
export function Curtain({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const shown = useRevealOnce(ref, 0.25);
  const open = useSpring(reduced ? 1 : 0, { stiffness: 90, damping: 20 });
  useEffect(() => {
    if (!shown || reduced) return;
    const t = window.setTimeout(() => open.set(1), delay);
    return () => window.clearTimeout(t);
  }, [shown, reduced, open, delay]);
  const clip = useTransform(open, (v) => `inset(${((1 - v) * 100).toFixed(2)}% 0% 0% 0% round 24px)`);
  const scale = useTransform(open, [0, 1], [1.22, 1]);
  return (
    <motion.div ref={ref} className={className ? `curtain ${className}` : "curtain"} style={{ clipPath: clip }} data-curtain>
      <motion.div style={{ scale }}>{children}</motion.div>
    </motion.div>
  );
}

/**
 * Cover that starts as an inset card and opens up to the full container width
 * while it scrolls in; its content moves slower than the page.
 */
export function ExpandCover({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 26 });
  const clip = useTransform(smooth, [0, 0.42], [16, 0]);
  const clipPath = useTransform(clip, (v) => `inset(${v.toFixed(2)}% ${(v * 0.9).toFixed(2)}% round 24px)`);
  const y = useTransform(smooth, [0, 1], ["-6%", "6%"]);
  const scale = useTransform(smooth, [0, 0.5, 1], [1.2, 1.1, 1.06]);
  // 3D: the whole cover leans towards the pointer, its image shifts against it.
  const rx = useSpring(0, { stiffness: 140, damping: 18 });
  const ry = useSpring(0, { stiffness: 140, damping: 18 });
  const sx = useTransform(ry, (v) => -v * 5);
  const sy = useTransform(rx, (v) => v * 5);
  if (reduced) return <div className="expand-cover">{children}</div>;
  return (
    <motion.div
      ref={ref}
      className="expand-cover"
      style={{ clipPath, rotateX: rx, rotateY: ry, transformPerspective: 1400 }}
      data-expand-cover
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        ry.set(((e.clientX - r.left) / r.width - 0.5) * 7);
        rx.set(-((e.clientY - r.top) / r.height - 0.5) * 5);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
    >
      <motion.div style={{ y, scale }}>
        <motion.div style={{ x: sx, y: sy }}>{children}</motion.div>
      </motion.div>
    </motion.div>
  );
}

/**
 * Index of all projects as large rows. On hover a row lights up and a preview
 * card leans in beside the pointer (spring-followed, inside the list only) —
 * the classic studio project list. Touch and reduced motion get the plain list.
 */
export function IndexList({ projects, label }: { projects: Project[]; label: string }) {
  const reduced = useReducedMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<Project | null>(null);
  const x = useSpring(useMotionValue(0), { stiffness: 180, damping: 22 });
  const y = useSpring(useMotionValue(0), { stiffness: 180, damping: 22 });
  const vx = useMotionValue(0);
  const tilt = useSpring(vx, { stiffness: 200, damping: 18 });
  const fine = typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = hostRef.current?.getBoundingClientRect();
    if (!r) return;
    const nx = e.clientX - r.left;
    vx.set(Math.max(-8, Math.min(8, (nx - x.get()) * 0.06)));
    x.set(nx);
    y.set(e.clientY - r.top);
  };
  return (
    <div ref={hostRef} className="index" onPointerMove={fine && !reduced ? onMove : undefined} onPointerLeave={() => setActive(null)}>
      <ul aria-label={label}>
        {projects.map((p, i) => (
          <li key={p.slug}>
            <Link
              to={`/work/${p.slug}`}
              className="index__row"
              data-active={active?.slug === p.slug ? "true" : undefined}
              onPointerEnter={(e) => e.pointerType === "mouse" && setActive(p)}
              onFocus={() => setActive(p)}
              onBlur={() => setActive(null)}
            >
              <span className="meta">{String(i + 1).padStart(2, "0")}</span>
              <span className="index__title">{p.title}</span>
              <span className="meta index__cats">{categoryLine(p)}</span>
              <span className="index__arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {fine && !reduced ? (
        <motion.div className="index__preview" style={{ x, y, rotate: tilt }} aria-hidden="true">
          <AnimatePresence mode="popLayout">
            {active ? (
              <motion.div
                key={active.slug}
                className="index__preview-card"
                initial={{ opacity: 0, scale: 0.7, filter: "blur(10px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.85, filter: "blur(8px)" }}
                transition={{ type: "spring", stiffness: 300, damping: 26 }}
              >
                <PlaceholderMedia media={{ ...active.cover, ratio: "4 / 3" }} seed={active.slug} hint={active.motifHint} accent={active.accent} decorative sizes="320px" />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
      ) : null}
    </div>
  );
}
