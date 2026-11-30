import { useRef, type ReactNode } from "react";
import { motion, useScroll, useSpring, useTransform, useVelocity } from "motion/react";
import { useReducedMotion } from "../lib/springGestures";

/**
 * ScrollDrift — a card that travels with the scroll instead of being pasted to the page.
 *
 * Two movements add up:
 *  - depth: while the card crosses the viewport it moves a little against the
 *    page, and the two columns do so by different amounts, so they slide past
 *    each other like two layers;
 *  - inertia: the faster the page is scrolled, the further the card lags
 *    behind; when the scroll stops it swings back on a spring.

 *
 * Reduced motion: no movement at all.
 */
export function ScrollDrift({ index, children }: { index: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollY } = useScroll();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const odd = index % 2 === 1;
  // depth: the right-hand column travels further than the left-hand one
  const depth = useTransform(scrollYProgress, [0, 1], odd ? [46, -46] : [14, -14]);
  // inertia from the scroll velocity (px/s), on a soft spring
  const velocity = useSpring(useVelocity(scrollY), { stiffness: 90, damping: 22, mass: 0.6 });
  const lag = useTransform(velocity, [-2600, 0, 2600], odd ? [-34, 0, 34] : [-20, 0, 20], { clamp: true });
  const y = useTransform([depth, lag], (v) => (v[0] as number) + (v[1] as number));
  if (reduced) return <div>{children}</div>;
  return (
    <motion.div ref={ref} className="drift" style={{ y }} data-drift>
      {children}
    </motion.div>
  );
}
