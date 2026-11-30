import { useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { Drawer } from "vaul";
import { UI } from "../content/ui";
import { PROFILE } from "../content/profile";
import { effectsReduced, toggleEffects } from "../lib/environment";
import { SPRING, useReducedMotion, useSpringGestures } from "../lib/springGestures";
import { useLiquidGlass } from "../lib/useLiquidGlass";
import { scrollToTop } from "../lib/lenis";
import { PulseDot, RollLabel, useMouseHot } from "./Interactions";

/**
 * Navbar — signature UI element no. 1: a liquid-glass pill.
 *
 * `useLiquidGlass` runs a real WebGL refraction layer over the page content
 * scrolling behind the bar; until it stands (and where it does not run) the
 * enriched CSS glass carries it (`.navbar[data-glass="css"]`).
 *
 * The glass element must be a DIRECT child of the glass root, so this
 * component returns the <nav> itself; drawers render through a portal.
 */
const MotionNavLink = motion.create(NavLink);
const MotionLink = motion.create(Link);
const MARK_SPRING = { type: "spring" as const, stiffness: 320, damping: 16, mass: 0.7 };

/**
 * Monogram: two identical, solid P shapes side by side on a dark tile, closed
 * by a point in the accent colour. On hover the second P steps in from the
 * right and the point drops in — two springs, nothing else.
 */
const P_SHAPE = "M0 0h5.2a4.6 4.6 0 0 1 0 9.2H2.7V15H0zM2.7 2.5v4.2h2.3a2.1 2.1 0 0 0 0-4.2z";
function Mark({ drawing }: { drawing: boolean }) {
  const reduced = useReducedMotion();
  const play = drawing && !reduced;
  return (
    <svg className="navbar__mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9.5" className="mark__tile" />
      <path d={P_SHAPE} transform="translate(5.6 8.5)" className="mark__p" fillRule="evenodd" />
      <motion.path
        d={P_SHAPE}
        className="mark__p"
        fillRule="evenodd"
        initial={false}
        animate={{ x: play ? [19.5, 14.6] : 14.6, y: 8.5 }}
        transition={play ? MARK_SPRING : { duration: 0 }}
      />
      <motion.circle
        cx="26.2"
        r="1.75"
        className="mark__dot"
        initial={false}
        animate={{ cy: play ? [14, 21.7] : 21.7 }}
        transition={play ? { type: "spring", stiffness: 420, damping: 11 } : { duration: 0 }}
      />
    </svg>
  );
}

/** Icon of the effects switch: a waveform that goes flat when effects are reduced. */
function FxGlyph({ reduced }: { reduced: boolean }) {
  return (
    <svg className="fx-glyph" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <motion.path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        initial={false}
        animate={{ d: reduced ? "M2 9 L6 9 L9 9 L12 9 L16 9" : "M2 9 L6 4 L9 13 L12 6 L16 9" }}
        transition={SPRING}
      />
    </svg>
  );
}

export function Navbar({ glassRootId, onSearch }: { glassRootId: string; onSearch: () => void }) {
  const navRef = useRef<HTMLElement | null>(null);
  const glassMode = useLiquidGlass(navRef, glassRootId);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [brandHot, setBrandHot] = useState(false);
  const [reduced] = useState(() => effectsReduced());
  const talk = useMouseHot();
  const menu = useMouseHot();
  const itemGestures = useSpringGestures({ whileHover: { y: -2 }, whileTap: { y: 0, scale: 0.97 } });
  const pillGestures = useSpringGestures({ whileHover: { scale: 1.04 }, whileTap: { scale: 0.95 } });

  const isCurrent = (to: string) => (to === "/" ? location.pathname === "/" : location.pathname === to || location.pathname.startsWith(to + "/"));

  return (
    <nav ref={navRef} className="navbar" data-glass={glassMode} aria-label={UI.a11y.mainNav}>
      <Link
        to="/"
        className="navbar__brand"
        aria-label={UI.a11y.home}
        onClick={(e) => {
          if (location.pathname === "/") {
            e.preventDefault();
            scrollToTop();
          }
        }}
        onMouseEnter={() => setBrandHot(true)}
        onMouseLeave={() => setBrandHot(false)}
        onFocus={() => setBrandHot(true)}
        onBlur={() => setBrandHot(false)}
      >
        <Mark drawing={brandHot} />
        <span>{PROFILE.name}</span>
      </Link>

      <ul className="navbar__links">
        {UI.nav.items
          .filter((item) => item.to !== "/")
          .map((item) => (
            <li key={item.to} className="nav-item">
              <MotionNavLink to={item.to} className="nav-item__link" {...itemGestures} transition={SPRING} style={{ display: "inline-block" }}>
                {item.label}
              </MotionNavLink>
              {isCurrent(item.to) ? <motion.span layoutId="nav-underline" className="nav-item__underline" transition={SPRING} /> : null}
            </li>
          ))}
      </ul>

      <div className="navbar__tools">
        <motion.button
          type="button"
          className="pill pill--icon"
          aria-pressed={reduced}
          aria-label={UI.nav.effectsOn}
          title={UI.nav.effectsHint}
          onClick={toggleEffects}
          data-effects-toggle
          {...pillGestures}
          transition={SPRING}
        >
          <FxGlyph reduced={reduced} />
        </motion.button>

        <MotionLink to="/contact" className="pill pill--dark pill--talk" {...talk.handlers} {...pillGestures} transition={SPRING}>
          <RollLabel hot={talk.hot}>{UI.nav.talk}</RollLabel>
          <PulseDot hot={talk.hot} />
        </MotionLink>

        <Drawer.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Drawer.Trigger asChild>
            <motion.button type="button" className="pill" aria-controls="site-menu" {...menu.handlers} {...pillGestures} transition={SPRING}>
              <RollLabel hot={menu.hot || menuOpen}>{UI.nav.menu}</RollLabel>
              <span className="pill__dots" aria-hidden="true">
                <motion.i animate={{ x: menu.hot || menuOpen ? 2 : 0 }} transition={SPRING} />
                <motion.i animate={{ x: menu.hot || menuOpen ? -2 : 0 }} transition={SPRING} />
              </span>
            </motion.button>
          </Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Overlay className="drawer-overlay" />
            <Drawer.Content
              className="drawer"
              id="site-menu"
              aria-describedby={undefined}
              onOpenAutoFocus={(e) => {
                // Vaul suppresses auto focus; without focus INSIDE, the focus trap never engages.
                e.preventDefault();
                (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("a")?.focus();
              }}
            >
              <div className="drawer__handle" aria-hidden="true" />
              <Drawer.Title className="visually-hidden">{UI.nav.menuTitle}</Drawer.Title>
              <nav className="drawer__body" aria-label={UI.a11y.menuNav}>
                <div className="drawer__group">
                  {UI.nav.items.map((item, i) => (
                    <NavLink key={item.to} to={item.to} end={item.to === "/"} style={{ ["--di" as string]: i }} onClick={() => setMenuOpen(false)}>
                      <span className="meta" aria-hidden="true">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {item.label}
                    </NavLink>
                  ))}
                </div>
                <div className="drawer__foot" style={{ ["--di" as string]: UI.nav.items.length }}>
                  <a className="btn btn--primary" href={`mailto:${PROFILE.email}`}>
                    <span className="btn__dot" aria-hidden="true" />
                    {UI.nav.talk}
                  </a>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setMenuOpen(false);
                      onSearch();
                    }}
                  >
                    {UI.nav.search} · {UI.nav.searchHint}
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={toggleEffects}>
                    {reduced ? UI.nav.effectsOff : UI.nav.effectsOn}
                  </button>
                </div>
              </nav>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </div>
    </nav>
  );
}
