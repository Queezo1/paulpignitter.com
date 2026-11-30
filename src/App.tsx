import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { MotionConfig, motion } from "motion/react";
import { Toaster } from "sonner";
import type Lenis from "lenis";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { DecorBoundary } from "./components/ErrorBoundary";
import { RouteBar, ScrollProgress } from "./components/PageChrome";
import { effectsReduced } from "./lib/environment";
import { setupLenis } from "./lib/lenis";
import { MotifTargetProvider } from "./motif/MotifTarget";
import { motifIdForPath } from "./motif/subpageMotif";
import { motifContentRects } from "./motif/projection";
import { Home } from "./pages/Home";
import { ProjectDetail, Work } from "./pages/Work";
import { About, Contact, Imprint, NotFound, Privacy } from "./pages/Misc";
import { UI } from "./content/ui";
import { RouteWipe } from "./components/Premium";
import { projectBySlug } from "./content/projects";

/** Word the route sheet shows while it covers the page. */
function wipeLabel(pathname: string): string {
  const project = pathname.startsWith("/work/") ? projectBySlug(pathname.slice(6)) : undefined;
  if (project) return project.title;
  return UI.nav.items.find((item) => item.to === pathname)?.label ?? "";
}

const GLASS_ROOT_ID = "glass-root";

/**
 * The 3D bundle (R3F + three + three-stdlib) is its own chunk behind this
 * dynamic `import()`: Three.js is not in the initial bundle, but it is
 * guaranteed to be part of the build (no `manualChunks`).
 */
const MotifHost = lazy(() => import("./motif/MotifHost").then((m) => ({ default: m.MotifHost })));
/** ⌘K is loaded on first use. */
const CommandMenu = lazy(() => import("./components/CommandMenu").then((m) => ({ default: m.CommandMenu })));

function routeNeedsMotif(pathname: string): boolean {
  return pathname === "/" || motifIdForPath(pathname) !== null;
}

function DocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const known = UI.site.titles[pathname];
    // Project and 404 pages set their own title.
    if (known) document.title = known;
  }, [pathname]);
  return null;
}

export default function App() {
  const lenisRef = useRef<Lenis | null>(null);
  // Lenis + GSAP ticker; destroyed explicitly on unmount.
  useEffect(() => {
    const { lenis, destroy } = setupLenis();
    lenisRef.current = lenis;
    window.__motifContentRects = motifContentRects;
    return () => {
      lenisRef.current = null;
      destroy();
    };
  }, []);

  const { pathname } = useLocation();

  // Route change: start at the top (also in Lenis' own state).
  useEffect(() => {
    lenisRef.current?.scrollTo(0, { immediate: true, force: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  // The particle instance loads on the first visit to a motif route and then
  // stays (on deeper pages hidden and paused, not torn down).
  const [motifMounted, setMotifMounted] = useState(() => routeNeedsMotif(pathname));
  useEffect(() => {
    if (routeNeedsMotif(pathname)) setMotifMounted(true);
  }, [pathname]);

  const [commandOpen, setCommandOpen] = useState(false);
  const [commandLoaded, setCommandLoaded] = useState(false);
  useEffect(() => {
    if (commandOpen) setCommandLoaded(true);
  }, [commandOpen]);
  useEffect(() => {
    if (commandLoaded) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandLoaded]);

  return (
    <MotionConfig reducedMotion={effectsReduced() ? "always" : "user"}>
      <MotifTargetProvider>
        <div id={GLASS_ROOT_ID} className="clip-x">
          <DocumentTitle />
          <div className="glass-backdrop" aria-hidden="true" />
          <a className="skip-link" href="#content">
            {UI.a11y.skip}
          </a>
          <Navbar glassRootId={GLASS_ROOT_ID} onSearch={() => setCommandOpen(true)} />
          {motifMounted ? (
            <DecorBoundary>
              <Suspense fallback={null}>
                <MotifHost />
              </Suspense>
            </DecorBoundary>
          ) : null}
          {/* Content crossfade on route change (deeper pages: the ONLY transition). */}
          <motion.main key={pathname} id="content" tabIndex={-1} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18, ease: "linear" }}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/work" element={<Work />} />
              <Route path="/work/:slug" element={<ProjectDetail />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/imprint" element={<Imprint />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </motion.main>
          <Footer />
          <Toaster position="bottom-center" closeButton={false} />
        </div>
        {/* OUTSIDE #glass-root: the glass library rasterises that subtree. */}
        <ScrollProgress />
        <RouteBar />
        <RouteWipe labelFor={wipeLabel} />
        {commandLoaded ? (
          <Suspense fallback={null}>
            <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />
          </Suspense>
        ) : null}
      </MotifTargetProvider>
    </MotionConfig>
  );
}
