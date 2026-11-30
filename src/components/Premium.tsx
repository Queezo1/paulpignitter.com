import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, useMotionTemplate, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useReducedMotion } from "../lib/springGestures";
import { useRevealOnce } from "../lib/useRevealOnce";

/* ==========================================================================
   Premium — effects in the vocabulary of the studios this site is measured
   against (activetheory.net, makemepulse.com, resn.co.nz, noomoagency.com,
   unseen.co, utsubo.com — looked at, nothing copied; see CONCEPT.md, pass 4):

     RouteWipe      a curved sheet sweeps over the page on every route change
     Decode         mono labels resolve out of shuffled glyphs
     InvertPanel    a dark panel that opens from an inset card to full width
     StackCards     cards that pin and stack, the covered one sinks back
     HoldButton     a glass disc you press and hold; a ring fills, then it acts
     SpotText       a lens of accent colour inside large type, under the cursor
     useSpot        a soft light that follows the pointer on dark surfaces
     StatementLink  one large sentence as a link, underline drawn on hover
   ========================================================================== */

// ---------------------------------------------------------------- RouteWipe

const SHEET = {
  below: "M 0 100 Q 50 100 100 100 L 100 100 Q 50 100 0 100 Z",
  rising: "M 0 58 Q 50 6 100 58 L 100 100 Q 50 100 0 100 Z",
  full: "M 0 0 Q 50 0 100 0 L 100 100 Q 50 100 0 100 Z",
  leaving: "M 0 0 Q 50 0 100 0 L 100 42 Q 50 94 0 42 Z",
  above: "M 0 0 Q 50 0 100 0 L 100 0 Q 50 0 0 0 Z",
} as const;
const SHEET_EASE = [0.76, 0, 0.24, 1] as const;

/**
 * Covers the page with a curved sheet before a route change and lifts it off
 * afterwards. Internal link clicks are caught once, here: the sheet rises, THEN
 * the router navigates, then the sheet leaves upwards. Keyboard navigation,
 * modified clicks, new tabs, downloads and reduced motion pass straight through.
 */
export function RouteWipe({ labelFor }: { labelFor: (pathname: string) => string }) {
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [phase, setPhase] = useState<"idle" | "cover" | "reveal">("idle");
  const [label, setLabel] = useState("");
  const pending = useRef<string | null>(null);
  const here = useRef(pathname);
  here.current = pathname;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    if (reduced) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === here.current) return;
      e.preventDefault();
      // Already rising: that navigation wins. While the sheet is lifting off, a new
      // click simply sends it up again — no click is ever swallowed.
      if (phaseRef.current === "cover") return;
      pending.current = url.pathname + url.search + url.hash;
      setLabel(labelFor(url.pathname));
      setPhase("cover");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [reduced, labelFor]);

  if (reduced) return null;
  const covering = phase === "cover";
  return (
    <div className="wipe" aria-hidden="true" data-wipe={phase}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <motion.path
          initial={false}
          animate={{ d: phase === "idle" ? SHEET.below : covering ? [SHEET.below, SHEET.rising, SHEET.full] : [SHEET.full, SHEET.leaving, SHEET.above] }}
          transition={phase === "idle" ? { duration: 0 } : { duration: covering ? 0.62 : 0.7, ease: SHEET_EASE, times: [0, 0.5, 1] }}
          onAnimationComplete={() => {
            if (phase === "cover" && pending.current) {
              const to = pending.current;
              navigate(to);
              // Give the new page one frame under the sheet before lifting it.
              requestAnimationFrame(() => requestAnimationFrame(() => setPhase("reveal")));
            } else if (phase === "reveal") {
              pending.current = null;
              setPhase("idle");
            }
          }}
        />
      </svg>
      <motion.p
        className="wipe__label"
        initial={false}
        animate={{ opacity: covering ? 1 : 0, y: covering ? 0 : phase === "reveal" ? -40 : 40 }}
        transition={{ duration: 0.4, ease: SHEET_EASE, delay: covering ? 0.18 : 0 }}
      >
        {label}
      </motion.p>
    </div>
  );
}

// ------------------------------------------------------------------- Decode

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>_#";

/**
 * A mono label that resolves out of shuffled glyphs, left to right, when it
 * scrolls into view (and again on hover). The real text is always present for
 * assistive technology; the shuffling copy is hidden from it.
 */
export function Decode({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const outRef = useRef<HTMLSpanElement | null>(null);
  const shown = useRevealOnce(ref, 0.6);
  const raf = useRef(0);
  const run = () => {
    const out = outRef.current;
    if (!out || reduced) return;
    cancelAnimationFrame(raf.current);
    const start = performance.now();
    const duration = 380 + text.length * 22;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const solid = Math.floor(t * text.length);
      let s = text.slice(0, solid);
      for (let i = solid; i < text.length; i++) {
        const c = text[i];
        s += c === " " || c === "•" ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      out.textContent = s;
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => {
    if (shown) run();
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the label appears
  }, [shown]);
  return (
    <span ref={ref} className="decode" onPointerEnter={(e) => e.pointerType === "mouse" && run()}>
      <span className="visually-hidden">{text}</span>
      <span ref={outRef} aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

// ------------------------------------------------------------------ useSpot

/** Soft light that follows the pointer: sets `--sx` / `--sy` on the element (CSS draws it). */
export function useSpot() {
  return {
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== "mouse") return;
      const r = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--sx", `${e.clientX - r.left}px`);
      e.currentTarget.style.setProperty("--sy", `${e.clientY - r.top}px`);
    },
  };
}

// -------------------------------------------------------------- InvertPanel

/**
 * A dark panel inside the light page. It enters as an inset, strongly rounded
 * card and opens to the full container width while it scrolls in; everything
 * inside it runs on inverted colour tokens.
 */
export function InvertPanel({ children, className, labelledBy }: { children: ReactNode; className?: string; labelledBy?: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement | null>(null);
  const spot = useSpot();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.3"] });
  const open = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const clipPath = useTransform(open, (v) => {
    const k = 1 - v;
    return `inset(${(k * 7).toFixed(2)}% ${(k * 9).toFixed(2)}% ${(k * 2).toFixed(2)}% round ${(24 + k * 56).toFixed(1)}px)`;
  });
  return (
    <motion.section
      ref={ref}
      className={className ? `invert spot ${className}` : "invert spot"}
      aria-labelledby={labelledBy}
      style={reduced ? undefined : { clipPath }}
      data-invert
      {...spot}
    >
      {children}
    </motion.section>
  );
}

// --------------------------------------------------------------- StackCards

/**
 * Cards that pin under the navigation and stack: each new card slides over the
 * previous one, which sinks back (smaller, dimmer). Pure layout (`position:
 * sticky`) plus one scroll listener; reduced motion gets a plain list.
 */
export function StackCards({ children }: { children: ReactNode[] }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const host = ref.current;
    if (!host || reduced) return;
    const items = Array.from(host.children) as HTMLElement[];
    let raf = 0;
    const apply = () => {
      raf = 0;
      for (let i = 0; i < items.length - 1; i++) {
        const a = items[i].getBoundingClientRect();
        const b = items[i + 1].getBoundingClientRect();
        // 0 while the next card is still a full card height away, 1 when it covers this one.
        const t = Math.min(1, Math.max(0, 1 - (b.top - a.top) / Math.max(a.height, 1)));
        const inner = items[i].firstElementChild as HTMLElement | null;
        if (inner) {
          inner.style.transform = `scale(${(1 - 0.06 * t).toFixed(4)})`;
          inner.style.opacity = (1 - 0.45 * t).toFixed(3);
        }
      }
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
    <div ref={ref} className="stack-cards" data-stack-cards data-static={reduced ? "true" : undefined}>
      {children.map((child, i) => (
        <div key={i} className="stack-card" style={{ ["--i" as string]: i } as CSSProperties}>
          <div className="stack-card__inner">{child}</div>
        </div>
      ))}
    </div>
  );
}

// --------------------------------------------------------------- HoldButton

const HOLD_MS = 850;

/**
 * A glass disc you press and hold. A ring fills around it; when it closes, the
 * action runs and the disc confirms. Letting go early lets the ring fall back
 * on a spring. Keyboard users just press Enter or Space.
 */
export function HoldButton({ label, doneLabel, hint, onDone }: { label: string; doneLabel: string; hint: string; onDone: () => void }) {
  const reduced = useReducedMotion();
  const progress = useMotionValue(0);
  const ring = useSpring(progress, { stiffness: 260, damping: 30 });
  const dash = useTransform(ring, (v) => 1 - v);
  const press = useSpring(1, { stiffness: 500, damping: 30 });
  const [done, setDone] = useState(false);
  const raf = useRef(0);
  const started = useRef(0);
  const reset = useRef<number | null>(null);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      if (reset.current !== null) window.clearTimeout(reset.current);
    },
    []
  );

  const finish = () => {
    progress.set(1);
    setDone(true);
    press.set(1.06);
    onDone();
    if (reset.current !== null) window.clearTimeout(reset.current);
    reset.current = window.setTimeout(() => {
      setDone(false);
      progress.set(0);
      press.set(1);
    }, 1900);
  };
  const start = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (done) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.set(0.94);
    started.current = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started.current) / HOLD_MS);
      progress.set(t);
      if (t >= 1) finish();
      else raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(raf.current);
    if (!done) {
      progress.set(0);
      press.set(1);
    }
  };

  return (
    <motion.button
      type="button"
      className="hold"
      style={{ scale: reduced ? 1 : press }}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerCancel={stop}
      onClick={(e) => {
        // Keyboard activation (and reduced motion): act at once, no holding.
        if ((e.detail === 0 || reduced) && !done) finish();
      }}
      data-hold={done ? "done" : "idle"}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <circle cx="50" cy="50" r="47" className="hold__track" />
        <motion.circle cx="50" cy="50" r="47" className="hold__ring" pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: dash }} />
      </svg>
      <span className="hold__label">{done ? doneLabel : label}</span>
      <span className="hold__hint">{hint}</span>
    </motion.button>
  );
}

// ----------------------------------------------------------------- SpotText

/** Large type with a lens of accent colour that opens under the cursor and follows it on a spring. */
export function SpotText({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const x = useSpring(0, { stiffness: 260, damping: 28 });
  const y = useSpring(0, { stiffness: 260, damping: 28 });
  const r = useSpring(0, { stiffness: 200, damping: 24 });
  const clipPath = useMotionTemplate`circle(${r}px at ${x}px ${y}px)`;
  if (reduced) return <>{text}</>;
  return (
    <span
      className="spot-text"
      onPointerMove={(e: ReactPointerEvent<HTMLSpanElement>) => {
        if (e.pointerType !== "mouse") return;
        const b = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - b.left);
        y.set(e.clientY - b.top);
      }}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        const b = e.currentTarget.getBoundingClientRect();
        x.jump(e.clientX - b.left);
        y.jump(e.clientY - b.top);
        r.set(Math.max(70, b.height * 0.95));
      }}
      onPointerLeave={() => r.set(0)}
    >
      {text}
      <motion.span className="spot-text__lens" aria-hidden="true" style={{ clipPath }}>
        {text}
      </motion.span>
    </span>
  );
}

// ------------------------------------------------------------ StatementLink

/** One large sentence as a link: the underline draws across on hover, the arrow leans in. */
export function StatementLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="statement-link">
      <span>{children}</span>
      <i aria-hidden="true">→</i>
    </Link>
  );
}
