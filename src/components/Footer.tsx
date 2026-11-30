import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import { UI } from "../content/ui";
import { PROFILE } from "../content/profile";
import { scrollToTop } from "../lib/lenis";
import { ExternalLink, Magnetic } from "./Interactions";
import { SpringLink } from "./SpringLink";
import { useSpot } from "./Premium";

interface Measured {
  renderer: string;
  particles: string;
  lcp: string;
  transfer: string;
}

/**
 * Honest numbers, measured in THIS browser at the moment the drawer opens —
 * not copied from a lab report. Whatever cannot be measured is left out.
 */
function measure(): Measured {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  const bytes = (nav?.transferSize ?? 0) + resources.reduce((sum, r) => sum + (r.transferSize || 0), 0);
  const frames = window.__motifFrames;
  const particles = frames ? Math.max(0, ...Object.values(frames).map((f) => f.particles)) : 0;
  return {
    renderer: window.__motifRenderer ?? "",
    particles: particles > 0 ? particles.toLocaleString("en-GB") : "",
    lcp: lcpMs > 0 ? `${(lcpMs / 1000).toFixed(2)} s` : "",
    transfer: bytes > 0 ? `${Math.round(bytes / 1024).toLocaleString("en-GB")} kB` : "",
  };
}

let lcpMs = 0;
if (typeof PerformanceObserver !== "undefined") {
  try {
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) lcpMs = last.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    /* not supported: the row is simply not shown */
  }
}

function BuiltDrawer() {
  const [open, setOpen] = useState(false);
  const [m, setM] = useState<Measured | null>(null);
  useEffect(() => {
    if (open) setM(measure());
  }, [open]);
  const rows: { k: string; v: string }[] = m
    ? [
        { k: UI.built.measured.lcp, v: m.lcp },
        { k: UI.built.measured.transfer, v: m.transfer },
        { k: UI.built.measured.particles, v: m.particles },
        { k: UI.built.measured.gpu, v: m.renderer },
      ].filter((r) => r.v !== "")
    : [];
  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <Drawer.Trigger asChild>
        <button type="button" className="btn btn--ghost" data-built-trigger>
          {UI.footer.built}
        </button>
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer drawer--narrow" aria-describedby="built-intro">
          <div className="drawer__handle" aria-hidden="true" />
          <div className="drawer__body">
            <Drawer.Title className="drawer__title">{UI.built.title}</Drawer.Title>
            <p id="built-intro" className="prose">
              {UI.built.intro}
            </p>
            <dl className="spec">
              {UI.built.rows.map((row) => (
                <div key={row.k}>
                  <dt className="meta">{row.k}</dt>
                  <dd>{row.v}</dd>
                </div>
              ))}
            </dl>
            {rows.length ? (
              <>
                <p className="meta">{UI.built.measuredTitle}</p>
                <dl className="spec" data-built-measured>
                  {rows.map((row) => (
                    <div key={row.k}>
                      <dt className="meta">{row.k}</dt>
                      <dd>{row.v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
            <div className="drawer__foot">
              <Magnetic className="btn btn--primary" onClick={() => setOpen(false)}>
                {UI.built.close}
              </Magnetic>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export function Footer() {
  const spot = useSpot();
  return (
    <footer className="footer spot" {...spot}>
      <div className="container">
        <div className="footer__top">
          <div className="footer__col">
            <span className="meta">{UI.contact.email}</span>
            <a className="footer__mail ulink" href={`mailto:${PROFILE.email}`}>
              {PROFILE.email}
            </a>
            <span className="meta">{UI.footer.line}</span>
          </div>
          <nav className="footer__col" aria-label={UI.a11y.footerNav}>
            <span className="meta">{UI.nav.menuTitle}</span>
            {UI.nav.items.map((item) => (
              <SpringLink key={item.to} to={item.to}>
                {item.label}
              </SpringLink>
            ))}
          </nav>
          <div className="footer__col">
            <span className="meta">{UI.contact.elsewhere}</span>
            <ExternalLink href={PROFILE.links.github}>{UI.contact.github}</ExternalLink>
            <ExternalLink href={PROFILE.links.linkedin}>{UI.contact.linkedin}</ExternalLink>
            <ExternalLink href={PROFILE.links.tiktok}>{UI.contact.tiktok}</ExternalLink>
          </div>
        </div>
        {/* Fitted to the container at every width: the SVG scales, the text is stretched to the view box. */}
        <svg className="footer__word" viewBox="0 0 1560 190" aria-hidden="true" focusable="false">
          <text x="0" y="160" textLength="1560" lengthAdjust="spacingAndGlyphs">
            {PROFILE.name.toUpperCase()}
          </text>
        </svg>
        <div className="footer__bar">
          <span className="meta">{UI.footer.rights(new Date().getFullYear())}</span>
          <div className="row">
            <BuiltDrawer />
            <SpringLink to="/imprint">{UI.footer.imprint}</SpringLink>
            <SpringLink to="/privacy">{UI.footer.privacy}</SpringLink>
            <button type="button" className="ulink" onClick={scrollToTop}>
              {UI.footer.top} ↑
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
