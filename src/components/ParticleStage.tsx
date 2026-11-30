import { forwardRef, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { MotifSlot, type PosterShape } from "./MotifSlot";
import { THEMES, cycleTheme, useTheme } from "../lib/theme";
import { UI } from "../content/ui";

/** How long the pointer has to rest inside a particle field before the hint appears. */
const REST_MS = 2200;
/** Movement below this (px) still counts as resting. */
const REST_SLOP = 6;

/**
 * ParticleStage — every particle field on the site is one of these: a
 * text-free area the motif settles into, and a button. A click (or Enter /
 * Space) moves the WHOLE site to the next colour scheme, spreading from the
 * click point.
 *
 * Nothing follows the pointer. Only when it has rested inside the field for a
 * couple of seconds does a small, quiet hint appear next to it (frosted pill,
 * the four schemes as dots); it leaves again on the first movement.
 *
 * `bare` drops the panel and leaves only the particles.
 */
export const ParticleStage = forwardRef<
  HTMLDivElement,
  { id: string; shape: PosterShape; label: string; className?: string; bare?: boolean }
>(function ParticleStage({ id, shape, label, className, bare = false }, ref) {
  const theme = useTheme();
  const [hint, setHint] = useState<{ x: number; y: number } | null>(null);
  const timer = useRef<number | null>(null);
  const last = useRef({ x: 0, y: 0 });
  const base = bare ? "stage-bare" : "stage";

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  // Scrolling moves the field away from under the pointer: the hint goes with it.
  useEffect(() => {
    if (!hint) return;
    const hide = () => setHint(null);
    window.addEventListener("scroll", hide, { passive: true, once: true });
    return () => window.removeEventListener("scroll", hide);
  }, [hint]);

  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (Math.hypot(x - last.current.x, y - last.current.y) < REST_SLOP && (hint || timer.current !== null)) return;
    last.current = { x, y };
    if (hint) setHint(null);
    clear();
    // Viewport coordinates: the pill is drawn above everything (also above the
    // particle canvas). Keep it on screen and flip it above the pointer near the bottom.
    const px = Math.min(Math.max(e.clientX, 110), window.innerWidth - 110);
    const py = e.clientY > window.innerHeight - 90 ? e.clientY - 58 : e.clientY + 26;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHint({ x: px, y: py });
    }, REST_MS);
  };
  const leave = () => {
    clear();
    setHint(null);
  };

  return (
    <>
    <button
      type="button"
      className={className ? `${base} ${className}` : base}
      data-wave-field
      aria-label={UI.a11y.recolour}
      onPointerMove={onMove}
      onPointerLeave={leave}
      onClick={(e) => {
        leave();
        const r = e.currentTarget.getBoundingClientRect();
        // Keyboard activation has no pointer position: start from the centre.
        const fromKeyboard = e.detail === 0;
        cycleTheme(fromKeyboard ? r.left + r.width / 2 : e.clientX, fromKeyboard ? r.top + r.height / 2 : e.clientY);
      }}
    >
      <MotifSlot ref={ref} id={id} shape={shape} label={label} />
    </button>
      {createPortal(
      <AnimatePresence>
        {hint ? (
          <motion.span
            className="rest-hint"
            aria-hidden="true"
            data-rest-hint
            style={{ left: hint.x, top: hint.y }}
            initial={{ opacity: 0, scale: 0.92, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 2 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <span className="rest-hint__dots">
              {THEMES.map((t) => (
                <i key={t.id} style={{ background: t.accent }} data-current={t.id === theme.id ? "true" : undefined} />
              ))}
            </span>
            {UI.hint.recolour}
          </motion.span>
        ) : null}
      </AnimatePresence>,
        document.body
      )}
    </>
  );
});
