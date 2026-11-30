import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useSpring, type MotionValue } from "motion/react";
import { useReducedMotion } from "../lib/springGestures";
import { useRevealOnce } from "../lib/useRevealOnce";
import { isSlowDeviceMarked } from "../lib/motifSupport";

/**
 * TiltCard — THE content box of this site. Project, skill, video and timeline
 * cards all sit in this one shell, so they share the same craft:
 *
 *  - scroll-triggered, staggered reveal (spring 200/25)
 *  - real perspective tilt towards the cursor (spring, interruptible)
 *  - a sheen that follows the cursor
 *  - a small lift
 *
 * What differs per card type is only the content, passed as a render prop that
 * receives the hover state and a spring-driven `depth` value for parallax.
 */
const REVEAL_SPRING = { type: "spring" as const, stiffness: 200, damping: 25 };
const TILT_SPRING = { stiffness: 260, damping: 22, mass: 0.6 };

export interface TiltRenderState {
  hover: boolean;
  /** 0 → 1 on hover, spring driven. Use for media zoom / parallax. */
  depth: MotionValue<number>;
}

interface TiltCardProps {
  index: number;
  className: string;
  children: (state: TiltRenderState) => ReactNode;
  /** Columns of the surrounding grid — shapes the stagger. */
  columns?: number;
  maxTilt?: number;
  /** Internal route: the whole card is one link. */
  to?: string;
  /** The whole card is one button. */
  onClick?: () => void;
  ariaLabel?: string;
  kind: "project" | "skill" | "video" | "step" | "entry";
}

export function TiltCard({ index, className, children, columns = 2, maxTilt = 6, to, onClick, ariaLabel, kind }: TiltCardProps) {
  const reduced = useReducedMotion();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const revealed = useRevealOnce(shellRef, 0.2);
  const [staticMode] = useState(isSlowDeviceMarked);
  const [hover, setHover] = useState(false);
  // The 3D path is only switched on while the pointer is actually over the card.
  const [tilting, setTilting] = useState(false);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, TILT_SPRING);
  const sry = useSpring(ry, TILT_SPRING);
  const mx = useMotionValue(50);
  const my = useMotionValue(0);
  const sheen = useSpring(0, { stiffness: 300, damping: 30 });
  const lift = useSpring(0, { stiffness: 500, damping: 30 });
  const depth = useSpring(0, { stiffness: 200, damping: 25 });
  const mxPct = useMotionTemplate`${mx}%`;
  const myPct = useMotionTemplate`${my}%`;

  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType === "touch") return;
    if (!tilting) setTilting(true);
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    ry.set((px - 0.5) * 2 * maxTilt);
    rx.set(-(py - 0.5) * 2 * maxTilt);
    mx.set(px * 100);
    my.set(py * 100);
  };
  const enter = () => {
    setHover(true);
    if (reduced) return;
    sheen.set(1);
    lift.set(-5);
    depth.set(1);
  };
  const leave = () => {
    setHover(false);
    rx.set(0);
    ry.set(0);
    sheen.set(0);
    lift.set(0);
    depth.set(0);
  };

  const handlers = {
    onPointerMove: onMove,
    onPointerEnter: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== "touch") enter();
    },
    onPointerLeave: leave,
    onFocus: (e: { currentTarget: Element; target: EventTarget }) => {
      if ((e.target as Element).matches?.(":focus-visible")) enter();
    },
    onBlur: (e: { currentTarget: Element; relatedTarget: EventTarget | null }) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) leave();
    },
    "data-hover": hover ? "true" : "false",
  };

  const body = (
    <>
      {tilting ? (
        <motion.span
          className="card__sheen"
          aria-hidden="true"
          style={{ ["--mx" as string]: mxPct, ["--my" as string]: myPct, ["--sheen" as string]: sheen }}
        />
      ) : null}
      {children({ hover, depth })}
    </>
  );

  return (
    <motion.div
      ref={shellRef}
      className="card-shell"
      initial={staticMode ? false : reduced ? { opacity: 0.01 } : { opacity: 0.01, y: 36, scale: 0.98 }}
      animate={revealed ? (reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }) : undefined}
      transition={staticMode ? { duration: 0 } : { ...REVEAL_SPRING, delay: reduced ? 0 : (index % columns) * 0.09 + Math.floor(index / columns) * 0.04 }}
      data-reveal-card={kind}
      data-revealed={revealed ? "true" : "false"}
    >
      <motion.div style={tilting ? { rotateX: srx, rotateY: sry, y: lift, height: "100%", transformPerspective: 1000 } : { y: lift, height: "100%" }}>
        {to ? (
          <Link to={to} className={className} aria-label={ariaLabel} {...handlers}>
            {body}
          </Link>
        ) : onClick ? (
          <button type="button" className={className} onClick={onClick} aria-label={ariaLabel} {...handlers}>
            {body}
          </button>
        ) : (
          <div className={className} {...handlers}>
            {body}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

const SOFT = { opacity: 0, filter: "blur(6px)" };
const SHARP = { opacity: 1, filter: "blur(0px)" };

/**
 * SwapText — the hover micro-detail beyond tilt and sheen: the meta line swaps
 * to a second piece of information with a short blur → sharp pulse.
 * Only used where the second text says something the first does not.
 */
export function SwapText({ hot, idle, active, className }: { hot: boolean; idle: ReactNode; active: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <span className={className ? `card__meta ${className}` : "card__meta"}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={hot ? "active" : "idle"}
          data-card-meta={hot ? "active" : "idle"}
          initial={reduced ? { opacity: 0 } : { ...SOFT, y: 8 }}
          animate={reduced ? { opacity: 1 } : { ...SHARP, y: 0 }}
          exit={reduced ? { opacity: 0 } : { ...SOFT, y: -8 }}
          transition={{ type: "spring", stiffness: 500, damping: 34 }}
        >
          {hot ? active : idle}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
