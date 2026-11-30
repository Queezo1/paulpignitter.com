import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValue, useSpring } from "motion/react";
import { toast } from "sonner";
import { SPRING, useReducedMotion, useSpringGestures } from "../lib/springGestures";
import { PROFILE } from "../content/profile";
import { UI } from "../content/ui";

const ROLL_SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
/* Two lines of 1.2em with a 0.4em gap: the second line starts at 1.6em = 4/7
   of the track height. In percent, because Motion animates `em` on `y` as px. */
const ROLL_SHIFT = `${(-1.6 / 2.8) * 100}%`;

/** Label that rolls up to a second copy of itself on hover — spring driven, interruptible. */
export function RollLabel({ hot, children }: { hot: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <span className="roll">
      <motion.span className="roll__track" initial={false} animate={{ y: hot && !reduced ? ROLL_SHIFT : "0%" }} transition={ROLL_SPRING}>
        <span className="roll__line">{children}</span>
        <span className="roll__line" aria-hidden="true">
          {children}
        </span>
      </motion.span>
    </span>
  );
}

/** The dot of a pill sends out a ring while the pill is hot. */
export function PulseDot({ hot }: { hot: boolean }) {
  const reduced = useReducedMotion();
  return (
    <span className="btn__dot" aria-hidden="true">
      {hot && !reduced ? (
        <motion.span
          className="btn__ring"
          initial={{ scale: 1, opacity: 0.9 }}
          animate={{ scale: 3, opacity: 0 }}
          transition={{ type: "spring", stiffness: 60, damping: 14, repeat: Infinity, repeatDelay: 0.1 }}
        />
      ) : null}
    </span>
  );
}

/** Hover state from a real mouse or keyboard focus only — never a "stuck" hover after a tap. */
export function useMouseHot() {
  const [hot, setHot] = useState(false);
  return {
    hot,
    handlers: {
      onPointerEnter: (e: ReactPointerEvent) => {
        if (e.pointerType === "mouse") setHot(true);
      },
      onPointerLeave: () => setHot(false),
      onFocus: (e: { currentTarget: Element }) => {
        if (e.currentTarget.matches(":focus-visible")) setHot(true);
      },
      onBlur: () => setHot(false),
    },
  };
}

const MotionLink = motion.create(Link);

interface MagneticProps {
  className: string;
  children: ReactNode;
  ariaLabel?: string;
  dot?: boolean;
  /** Internal route. */
  to?: string;
  /** External or protocol link. */
  href?: string;
  external?: boolean;
  download?: string;
  onClick?: () => void;
}

/**
 * Magnetic pill: follows the cursor by a few pixels (spring 500/30), gives on
 * press, rolls its label. One component for internal links, external links,
 * downloads and plain buttons, so every pill on the site feels the same.
 */
export function Magnetic({ className, children, ariaLabel, dot = false, to, href, external, download, onClick }: MagneticProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement | null>(null);
  const x = useSpring(useMotionValue(0), { stiffness: 500, damping: 30 });
  const y = useSpring(useMotionValue(0), { stiffness: 500, damping: 30 });
  const gestures = useSpringGestures({ whileTap: { scale: 0.96 } });
  const { hot, handlers } = useMouseHot();
  // Fill that spreads from the point where the pointer came in.
  const fill = useSpring(0, { stiffness: 220, damping: 28 });
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  useEffect(() => fill.set(hot && !reduced ? 1 : 0), [hot, reduced, fill]);
  const enter = (e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
    handlers.onPointerEnter(e);
  };

  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType === "touch") return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    x.set(Math.max(-1, Math.min(1, dx)) * 7);
    y.set(Math.max(-1, Math.min(1, dy)) * 7);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
    handlers.onPointerLeave();
  };
  const shared = {
    className,
    "aria-label": ariaLabel,
    style: { x, y, ["--fill" as string]: fill, ["--bx" as string]: `${origin.x}%`, ["--by" as string]: `${origin.y}%` },
    onPointerMove: onMove,
    onPointerEnter: enter,
    onPointerLeave: reset,
    onFocus: handlers.onFocus,
    onBlur: handlers.onBlur,
    "data-hot": hot ? "true" : undefined,
    ...gestures,
    transition: SPRING,
  };
  const inner = (
    <>
      {dot ? <PulseDot hot={hot} /> : null}
      <RollLabel hot={hot}>{children}</RollLabel>
    </>
  );
  if (to) {
    return (
      <MotionLink ref={ref as React.Ref<HTMLAnchorElement>} to={to} onClick={onClick} {...shared}>
        {inner}
      </MotionLink>
    );
  }
  if (href) {
    return (
      <motion.a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={href}
        download={download}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        onClick={onClick}
        {...shared}
      >
        {inner}
        {external ? <span className="visually-hidden"> {UI.a11y.externalHint}</span> : null}
      </motion.a>
    );
  }
  return (
    <motion.button ref={ref as React.Ref<HTMLButtonElement>} type="button" onClick={onClick} {...shared}>
      {inner}
    </motion.button>
  );
}

/** Copies the email address and confirms with a toast — no dialog, no page change. */
export function copyEmail(): void {
  navigator.clipboard
    .writeText(PROFILE.email)
    .then(() => toast.success(UI.contact.copied, { description: PROFILE.email }))
    .catch(() => toast(UI.contact.copyFailed, { description: PROFILE.email }));
}

export function CopyEmailButton({ className = "btn btn--ghost" }: { className?: string }) {
  return (
    <Magnetic className={className} onClick={copyEmail}>
      {UI.contact.copy}
    </Magnetic>
  );
}

/** Inline text link to another site. */
export function ExternalLink({ href, children, className = "ulink" }: { href: string; children: ReactNode; className?: string }) {
  const gestures = useSpringGestures({ whileHover: { x: 3 }, whileTap: { x: 1 } });
  return (
    <motion.a href={href} className={className} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block" }} {...gestures} transition={SPRING}>
      {children}
      <span className="visually-hidden"> {UI.a11y.externalHint}</span>
    </motion.a>
  );
}
