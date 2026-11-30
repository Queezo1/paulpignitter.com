import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import * as THREE from "three";
import { GPGPUMotifParticles } from "./GPGPUMotifParticles";
import { MOTIF_CAMERA, clamp, navbarBottomPx, worldPerPixel, type Viewport } from "./projection";
import { buildMotifData, DEPTH_AMPLITUDE, SPREAD_WORLD, type MotifData } from "./buildMotif";
import { fallbackHomeGeometry, mediaOpacity, type HomeGeometry, type MediaCurve } from "./homeLayout";
import { fallbackSubpage, measureSubpage } from "./subpageMotif";
import { POSTPROCESSING_MIN_WIDTH, pickMaxDpr, pickTextureSize } from "./config";
import { MotifPostprocessing, PlainRenderer, type WaveState } from "./MotifPostprocessing";
import { warmupPrograms } from "./programWarmup";
import { confirmMotifWebGL } from "../lib/environment";
import { whenScrollQuiet } from "../lib/scrollQuiet";
import { SLOW_DEVICE_EVENT } from "../lib/scrollFrameProbe";
import { confirmSlowDevice } from "../lib/frameBaseline";
import { HeroFieldPlane } from "./HeroFieldPlane";
import { FrameProbe } from "./FrameProbe";
import { useMotifTarget } from "./MotifTarget";
import { useTextOcclusion, type TextOcclusion } from "./textOcclusion";
import { clearSlowStrike, markSlowDevice, motifEnabled, rememberSlowDevice } from "../lib/motifSupport";
import { useMotifVisibility } from "../lib/useMotifVisibility";
import { WAVE_EVENT, currentTheme } from "../lib/theme";

/**
 * MotifHost — die EINE Partikelinstanz der ganzen Seite.
 *
 * Hängt in `App` über dem Router und wird beim Routenwechsel NICHT neu
 * gemountet: dieselben Partikel, die auf der Startseite den Zahn bilden, bilden
 * auf `/kontakt` das Zifferblatt (TRANSITIONS_STORYBOARD 3). Dafür sind alle
 * Werte, die in die Abhängigkeiten des Simulations-Effekts eingehen
 * (`textureSize`, `spread`, `jitter`, Maus- und Federparameter), über alle
 * Modi konstant; sie hängen nur an der Viewport-Breite.
 *
 * EIN Zustand, ZWEI Konsumenten (CONCEPT.md 5.4): `opacity` treibt die
 * CSS-Deckkraft des Layers UND `frameloop`. Während des Medienwechsels
 * (Deckkraft 0) steht die Simulation damit tatsächlich still.
 */

const BASE_DAMPING = 0.86;
const END_DAMPING = 0.92;
const SCATTER_MS = 420;
const SCATTER_BOOST = 1.6;
/** Maximale Maus-Auslenkung in Weltkoordinaten (hart begrenzt, siehe GPGPU-Kopf). */
const MOUSE_MAX_DISPLACEMENT = 0.16;
/** Weiche Blende unter der Navbar, in px. */
const NAVBAR_FADE_PX = 28;
/** Konstanter Fortschritt für die Lichtfläche auf Unterseiten. */
const ZERO_REF = { current: 0 };


interface ActiveMotif {
  data: MotifData;
  viewport: Viewport;
  anchors: number[];
  heroSegmentEnd: number | null;
  media: MediaCurve | null;
  area: { top: number; bottom: number } | null;
  /** Nur Startseite: scrollbare Strecke (Mitscrollen nach dem letzten Anker). */
  maxScroll: number | null;
}

function OcclusionUpdater({ occlusion }: { occlusion: TextOcclusion | null }) {
  useFrame(() => {
    occlusion?.update();
  }, -1);
  return null;
}

/** Nachführung von Dämpfung (weiches Einrasten am Timeline-Ende) und Streuzustand beim Seitenwechsel. */
function MotionTuner({
  progressRef,
  dampingRef,
  spreadRef,
  scatterUntilRef,
  isHome,
}: {
  progressRef: { current: number };
  dampingRef: { current: number };
  spreadRef: { current: number };
  scatterUntilRef: { current: number };
  isHome: boolean;
}) {
  useFrame(() => {
    const t = isHome ? clamp((progressRef.current - 0.85) / 0.15, 0, 1) : 0;
    dampingRef.current = BASE_DAMPING + (END_DAMPING - BASE_DAMPING) * t;
    const left = scatterUntilRef.current - performance.now();
    const k = left > 0 ? Math.sin((Math.PI * (SCATTER_MS - left)) / SCATTER_MS) : 0;
    spreadRef.current = SPREAD_WORLD * (1 + SCATTER_BOOST * Math.max(0, k));
  });
  return null;
}

/**
 * Der eine Fortschrittswert. Startseite: gescrubbter Scroll. Unterseite:
 * langsames Pendeln zwischen den zwei Zuständen des Ruhemotivs (Periode
 * 11 s, weiche Umkehr) — Bewegung in der Ruheform.
 */
const SWAY_PERIOD_S = 11;
function ProgressDriver({ source, out }: { source: { current: number } | null; out: { current: number } }) {
  useFrame((state) => {
    out.current = source
      ? source.current
      : 0.5 - 0.5 * Math.cos((state.clock.elapsedTime * 2 * Math.PI) / SWAY_PERIOD_S);
  });
  return null;
}

/**
 * Kamerafahrt, an denselben Fortschritt gekoppelt (pausierte GSAP-Timeline,
 * `progress()` pro Frame — kein eigener ScrollTrigger). Endet exakt auf der
 * kanonischen Kamera am Ende des Hero-Segments; ab dort rechnet die
 * Projektion pixelgenau wie die Layout-Messung.
 */
function CameraRig({ progressRef, heroSegmentEnd }: { progressRef: { current: number }; heroSegmentEnd: number }) {
  const { camera } = useThree();
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  useEffect(() => {
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(
      camera.position,
      { x: -0.08, y: 0.05, z: MOTIF_CAMERA.z + 0.3 },
      { x: 0, y: 0, z: MOTIF_CAMERA.z, ease: "power2.inOut", duration: 1 },
      0
    ).fromTo(camera.rotation, { z: 0.007, x: 0.004 }, { z: 0, x: 0, ease: "power2.inOut", duration: 1 }, 0);
    tl.progress(0);
    timelineRef.current = tl;
    return () => {
      tl.kill();
      timelineRef.current = null;
      camera.position.set(0, 0, MOTIF_CAMERA.z);
      camera.rotation.set(0, 0, 0);
    };
  }, [camera]);
  useFrame(() => {
    timelineRef.current?.progress(clamp(progressRef.current / Math.max(heroSegmentEnd, 1e-3), 0, 1));
  });
  return null;
}

/**
 * Startet den Frameloop erst, wenn alle Shader-Programme parallel kompiliert
 * sind (Iteration 4, QA-Befund F-15; Details in `programWarmup.ts`). Steht als
 * LETZTES Kind im Canvas: React führt Effekte der Geschwister in Baum-
 * reihenfolge aus, Simulation und Composer sind hier also schon angemeldet.
 * Schlägt die Aufwärmung fehl, läuft das Motiv trotzdem an — dann eben mit
 * synchronem Kompilieren im ersten Frame wie zuvor.
 */
function ProgramWarmup({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let cancelled = false;
    performance.mark("motif:warmup-start");
    warmupPrograms(gl, scene, camera, () => cancelled)
      .catch((error) => console.warn("[motif] shader warm-up failed:", error))
      // Der erste echte Frame übersetzt noch Partikel und Lichtfläche — nicht im Scroll.
      .then(() => whenScrollQuiet())
      .finally(() => {
        performance.mark("motif:warmup-end");
        if (!cancelled) onReady();
      });
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, onReady]);
  return null;
}

/**
 * Meldet dem Dokument, dass die Partikel tatsächlich zeichnen (zwei Frames
 * mit Daten). Erst dann blenden die Brücken-Poster in den Slots aus —
 * Initial-Render-Pflicht (QA-Befund F-8: Slot 230–840 ms leer, bis der
 * 3D-Chunk geladen und der erste Frame gezeichnet war).
 */
function ReadySignal() {
  const frames = useRef(0);
  useFrame(() => {
    if (frames.current > 2) return;
    frames.current += 1;
    if (frames.current === 2) document.documentElement.dataset.motifReady = "true";
  });
  return null;
}

/**
 * GEMESSENER GERÄTE-FALLBACK (Iteration 3, QA-Befund F-3; CLAUDE.md 3:
 * „Low-End-Device-Fallbacks für jede aufwendige Animation zwingend").
 *
 * Manche Geräte melden WebGL2 + Float-Targets, komponieren eine WebGL-Canvas
 * über einer scrollenden Seite aber ohne GPU (gemessen: Playwright-WebKit
 * unter Windows — jede WebGL-Canvas senkt die Seite auf ~13 fps;
 * `failIfMajorPerformanceCaveat` meldet es NICHT). Das ist nur am laufenden
 * System erkennbar: liegt der Median der ersten 15 Frames, in denen das
 * Motiv sichtbar läuft, über 40 ms UND ist der Haupt-Thread dabei belegt (frameBaseline.ts), schaltet sich das Motiv für
 * DIESES Gerät ab und die statischen Poster übernehmen (`data-motif-failed`).
 * Der Median ignoriert einzelne Ausreisser (Routenwechsel, Schriftwechsel);
 * Geräte mit GPU liegen bei 16,7 ms und lösen ihn nicht aus. Kein
 * projektweiter Verzicht — dieselbe Regel wie der WebGL2-Fallback.
 */
/*
 * 15 statt 60 Frames (Iteration 4, QA-Befund F-3): die Probe lief unter
 * Software-Komposition bei ~11 fps 7,5–8,5 s mit voller Last — genau der
 * Erstbesuch, der beim Pitch zählt. Seit die Shader VOR dem ersten Frame
 * kompiliert sind (programWarmup.ts), sind schon die ersten Frames
 * repräsentativ; der Median über 15 ist gegen einzelne Ausreisser robust.
 */
const PROBE_FRAMES = 15;
const PROBE_SKIP = 3;
function PerfGuard({ onSlow, onFast }: { onSlow: () => void; onFast: () => void }) {
  const samples = useRef<number[]>([]);
  const done = useRef(false);
  useFrame((_, delta) => {
    if (done.current || document.hidden) return;
    samples.current.push(delta * 1000);
    if (samples.current.length < PROBE_FRAMES + PROBE_SKIP) return;
    done.current = true;
    const s = samples.current.slice(PROBE_SKIP).sort((a, b) => a - b);
    const median = s[Math.floor(s.length / 2)];
    (window as unknown as { __motifProbeMedianMs?: number }).__motifProbeMedianMs = median;
    // Langsam nur, wenn der Haupt-Thread wirklich belegt ist (lib/frameBaseline.ts, F-17).
    void confirmSlowDevice(median).then((slow) => (slow ? onSlow() : onFast()));
  });
  return null;
}

/** QA-Schalter (nur Punkte bzw. nur Hero-Fläche ausblenden) + Renderer-Kennung. */
function QaBridge() {
  const { scene, gl } = useThree();
  useEffect(() => {
    const set = (key: "motifPoints" | "motifField", visible: boolean) => {
      scene.traverse((obj) => {
        if (obj.userData?.[key]) obj.visible = visible;
      });
    };
    window.__setMotifPointsVisible = (v: boolean) => set("motifPoints", v);
    window.__setMotifFieldVisible = (v: boolean) => set("motifField", v);
    try {
      const ctx = gl.getContext();
      const ext = ctx.getExtension("WEBGL_debug_renderer_info");
      window.__motifRenderer = ext
        ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL))
        : String(ctx.getParameter(ctx.RENDERER));
    } catch {
      window.__motifRenderer = "unknown";
    }
    return () => {
      delete window.__setMotifPointsVisible;
      delete window.__setMotifFieldVisible;
    };
  }, [scene, gl]);
  return null;
}

export function MotifHost() {
  const target = useMotifTarget();
  const [enabledInitially] = useState(() => motifEnabled());
  const [slowDevice, setSlowDevice] = useState(false);
  const enabled = enabledInitially && !slowDevice;
  const onSlow = useCallback(() => {
    markSlowDevice();
    rememberSlowDevice();
    setSlowDevice(true);
  }, []);
  // Dieselbe Entscheidung kann auch die Scroll-Probe treffen (lib/scrollFrameProbe.ts).
  useEffect(() => {
    const off = () => setSlowDevice(true);
    window.addEventListener(SLOW_DEVICE_EVENT, off);
    return () => window.removeEventListener(SLOW_DEVICE_EVENT, off);
  }, []);

  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const textureSize = pickTextureSize(viewportWidth);
  const count = textureSize * textureSize;
  const usePostprocessing = viewportWidth >= POSTPROCESSING_MIN_WIDTH;

  const tabVisible = useMotifVisibility();
  const progressRef = useRef(0);
  const dampingRef = useRef(BASE_DAMPING);
  const spreadRef = useRef(SPREAD_WORLD);
  const scatterUntilRef = useRef(0);
  const offsetRef = useRef({ x: 0, y: 0 });
  const occlusion = useTextOcclusion(enabled);

  /*
   * COLOUR WAVE: a click on any particle field moves the whole site to the
   * next colour scheme (lib/theme.ts). Here the particles follow: a ring
   * spreads from the click point, behind it the ink is the new accent.
   * Interruptible: a click during a running wave completes the old one first.
   */
  const waveRef = useRef<WaveState>({ from: currentTheme().accent, to: currentTheme().accent, x: 0.5, y: 0.5, radius: 0 });
  const [flatInk, setFlatInk] = useState<string>(() => currentTheme().accent);
  useEffect(() => {
    let tween: gsap.core.Tween | null = null;
    const onWave = (event: Event) => {
      const detail = (event as CustomEvent<{ x: number; y: number; to: string }>).detail;
      const wave = waveRef.current;
      tween?.kill();
      wave.from = wave.radius > 0 ? wave.to : wave.from;
      wave.to = detail.to;
      wave.x = detail.x / Math.max(window.innerWidth, 1);
      wave.y = 1 - detail.y / Math.max(window.innerHeight, 1);
      wave.radius = 0;
      setFlatInk(detail.to);
      window.__motifWave = { count: (window.__motifWave?.count ?? 0) + 1, to: detail.to };
      tween = gsap.to(wave, {
        radius: 2.4,
        duration: 1.1,
        ease: "power2.out",
        onComplete: () => {
          wave.from = detail.to;
          wave.radius = 0;
        },
      });
    };
    window.addEventListener(WAVE_EVENT, onWave);
    return () => {
      tween?.kill();
      window.removeEventListener(WAVE_EVENT, onWave);
    };
  }, []);

  // Routenwechsel → kurzer Streuzustand (Storyboard 3).
  const routeKey = target?.kind === "subpage" ? target.motifId : (target?.kind ?? "none");
  const prevRouteRef = useRef(routeKey);
  useEffect(() => {
    if (prevRouteRef.current !== routeKey) {
      prevRouteRef.current = routeKey;
      scatterUntilRef.current = performance.now() + SCATTER_MS;
    }
  }, [routeKey]);

  const fromHome = useCallback((geo: HomeGeometry): ActiveMotif => {
    window.__homeAnchors = {
      anchors: geo.anchors,
      media: { ...geo.media },
      measured: geo.measured,
    };
    return {
      data: buildMotifData(geo.stages, geo.viewport),
      viewport: geo.viewport,
      anchors: geo.anchors,
      heroSegmentEnd: geo.anchors[1] ?? 0.2,
      media: geo.media,
      area: null,
      maxScroll: geo.maxScroll,
    };
  }, []);

  const compute = useCallback((): ActiveMotif | null => {
    if (target?.kind === "home") {
      return fromHome(target.measure(count) ?? fallbackHomeGeometry(count));
    }
    if (target?.kind === "subpage") {
      const slot = target.slotRef.current;
      const geo = slot ? measureSubpage(target.motifId, slot, count) : fallbackSubpage(target.motifId, count);
      return {
        data: buildMotifData(geo.stages, geo.viewport),
        viewport: geo.viewport,
        anchors: [0, 1],
        heroSegmentEnd: null,
        media: null,
        area: geo.area,
        maxScroll: null,
      };
    }
    return null;
  }, [target, count, fromHome]);

  /*
   * Erster Aufbau SYNCHRON (Initial-Render-Pflicht: kein Frame ohne
   * Formation), jeder weitere im Leerlauf — die Aufbereitung ist der teuerste
   * synchrone Posten und darf nicht mitten in einen Scroll-Frame fallen. Eine
   * kurz veraltete Form ist unkritisch: die Textmaske im Shader garantiert
   * die Kollisionsregel unabhängig von der Geometrie.
   */
  const [active, setActive] = useState<ActiveMotif | null>(null);
  const builtRef = useRef(false);
  /** Der Erstaufbau hat wirklich ein Motiv gesetzt (nicht nur begonnen). */
  const firstDoneRef = useRef(false);
  /*
   * ROUTENWECHSEL = SYNCHRONER NEUAUFBAU. Nur Neumessungen DERSELBEN Route
   * (Resize, Schriftwechsel) gehen in den Leerlauf. Erster Befund dieses
   * Durchlaufs: lief auch der Routenwechsel über `requestIdleCallback`, hing
   * der Host bis zu dessen Ausführung mit dem ALTEN Ziel und neuer Route fest
   * — die Deckkraft fiel dazwischen auf 0, der Seitenwechsel bekam einen
   * harten Schnitt statt des Streuzustands (Storyboard 3).
   */
  const builtKeyRef = useRef<string>("");
  useEffect(() => {
    if (!enabled) return;
    const key = target?.kind === "subpage" ? `subpage:${target.motifId}` : (target?.kind ?? "none");
    if (!builtRef.current) {
      /*
       * Allererster Aufbau NACH dem nächsten gezeichneten Frame (Iteration 4,
       * QA-Befund F-15): synchron lagen Layout-Messung (~80 ms erzwungenes
       * Layout) und Canvas-/Kontext-Aufbau (~80 ms) in EINEM Task von
       * 150–250 ms — genau beim frühen Scrollen. Nach dem Frame ist das Layout
       * sauber (Messung billig), und der Canvas-Aufbau folgt im eigenen Task.
       * Die Initial-Render-Pflicht trägt bis dahin das Brücken-Poster
       * (`MotifSlot`, bis `html[data-motif-ready]`). Scrollt der Besucher
       * gerade, wartet der unteilbare Aufbau auf Scroll-Ruhe (lib/scrollQuiet).
       */
      builtRef.current = true;
      builtKeyRef.current = key;
      let cancelled = false;
      let t = 0;
      const raf = requestAnimationFrame(() => {
        void whenScrollQuiet().then(async () => {
          if (cancelled) return;
          performance.mark("motif:build-start");
          // Startseite: Messung + Formen in Scheiben (homeLayout.measureHomeGeometrySliced).
          if (target?.kind === "home" && target.measureSliced) {
            const geo = await target.measureSliced(count);
            performance.mark("motif:measured");
            // Canvas-Aufbau (Kontext, Simulation, Texturen) nur in Scroll-Ruhe.
            await whenScrollQuiet();
            if (!cancelled) {
              firstDoneRef.current = true;
              setActive(fromHome(geo ?? fallbackHomeGeometry(count)));
            }
            return;
          }
          t = window.setTimeout(() => {
            if (cancelled) return;
            firstDoneRef.current = true;
            setActive(compute());
          }, 0);
        });
      });
      return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
        window.clearTimeout(t);
        /*
         * NUR zurücksetzen, wenn der Erstaufbau abgebrochen wurde, bevor er ein
         * Motiv gesetzt hat (Iteration 5b, QA-Befund F-18). Vorher setzte
         * JEDER Effekt-Neulauf `builtRef` zurück — jeder Seitenwechsel lief
         * dadurch wieder durch den Erstaufbau samt 1,8 s Scroll-Ruhe-Wartezeit:
         * gemessen ~2 s alte Form bzw. leerer Slot nach dem Klick (Pixel 7 in
         * 9 von 9 Wechseln) — genau die Auftraggeber-Beobachtung.
         */
        if (!firstDoneRef.current) builtRef.current = false;
      };
    }
    if (builtKeyRef.current !== key) {
      // Routenwechsel: EIN Frame nach dem Paint der neuen Seite, nicht im
      // selben Task wie der Klick. Gemessen lag der synchrone Aufbau mit dem
      // Seitenwechsel in einem Long Task von 244 ms — ein INP-Risiko. Bis
      // dahin steht die bisherige Formation sichtbar weiter (kein Leerframe).
      builtKeyRef.current = key;
      const raf = requestAnimationFrame(() => setActive(compute()));
      return () => cancelAnimationFrame(raf);
    }
    const ric = window.requestIdleCallback?.bind(window);
    if (!ric) {
      const t = window.setTimeout(() => setActive(compute()), 0);
      return () => window.clearTimeout(t);
    }
    const h = ric(() => setActive(compute()), { timeout: 300 });
    return () => window.cancelIdleCallback?.(h);
  }, [compute, enabled, target, count, fromHome]);

  const lastActiveRef = useRef<ActiveMotif | null>(null);
  if (active) lastActiveRef.current = active;
  const shown = active ?? lastActiveRef.current;

  /*
   * SICHTBARKEIT — EIN Wert.
   * Startseite: Medienwechsel-Kurve × Footer-Deckung, gemeldet von der
   *   Timeline selbst (auch im Scrub-Nachlauf).
   * Unterseite: Anteil des Slots, der unterhalb der Navbar im Bild ist;
   *   dazu wird die Formation mit dem Dokument mitgeführt.
   */
  const [scrollOpacity, setScrollOpacity] = useState(1);
  const setOpacityIfChanged = useCallback((v: number) => {
    setScrollOpacity((prev) => (Math.abs(prev - v) < 0.01 && !(v === 0 && prev !== 0) ? prev : v));
  }, []);

  useEffect(() => {
    if (!enabled || !shown) return;
    if (target?.kind === "home" && shown.media) {
      const media = shown.media;
      const lastBounds = shown.data.stageBounds[shown.data.stageBounds.length - 1];
      const lastAnchor = shown.anchors[shown.anchors.length - 1] ?? 1;
      const maxScroll = shown.maxScroll ?? 1;
      const wpp = worldPerPixel(shown.viewport);
      offsetRef.current.x = 0;
      offsetRef.current.y = 0;
      const apply = (p: number) => {
        /*
         * NACH DEM LETZTEN ANKER SCROLLT DIE FORMATION MIT DEM DOKUMENT
         * (Iteration 2): Die Standort-Ringe blieben bis zum Footer
         * viewport-fest stehen — der Auftraggeber empfand das als „steif",
         * und mobil lagen sie dadurch auf der Adresse (QA-Befund F-2, 66.742
         * Motivpixel auf Textzeilen). Ab dem Anker wandern sie mit ihrem
         * Slot nach oben wie jedes Layout-Element. Treiber bleibt derselbe
         * Fortschritt p.
         */
        const tailPx = Math.max(0, p - lastAnchor) * maxScroll;
        offsetRef.current.y = tailPx * wpp;
        let cover = 1;
        const footer = document.querySelector("footer.footer");
        if (footer && lastBounds) {
          const top = footer.getBoundingClientRect().top;
          const span = Math.max(lastBounds.bottom - lastBounds.top + 32, 1);
          cover = clamp((top - (lastBounds.top - tailPx - 16)) / span, 0, 1);
        }
        /*
         * OBEN AUS DEM BILD (Iteration 3, QA-Befund F-11): seit die Formation
         * mitscrollt, verlässt sie den Bildschirm nach OBEN — die Footer-
         * Rechnung allein sah das nicht, das Motiv lief bei Deckkraft 1 mit
         * 60 fps weiter, obwohl kein Partikel mehr im Bild war. Sichtbar ist
         * nur der Teil unterhalb der Navbar; ist er weg, geht die Deckkraft
         * (und damit der Frameloop) auf 0.
         */
        let above = 1;
        if (lastBounds) {
          const nav = navbarBottomPx();
          const visibleBottom = lastBounds.bottom - tailPx;
          const ramp = Math.max(40, (lastBounds.bottom - lastBounds.top) * 0.35);
          above = clamp((visibleBottom - nav) / ramp, 0, 1);
        }
        setOpacityIfChanged(mediaOpacity(p, media) * cover * above);
      };
      const unsubscribe = target.subscribeProgress(apply);
      const onScroll = () => apply(target.progressRef.current);
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        unsubscribe();
        window.removeEventListener("scroll", onScroll);
      };
    }
    if (target?.kind === "subpage" && shown.area) {
      const area = shown.area;
      const wpp = worldPerPixel(shown.viewport);
      const apply = () => {
        const sy = window.scrollY;
        offsetRef.current.x = 0;
        offsetRef.current.y = sy * wpp;
        const nav = navbarBottomPx();
        const top = area.top - sy;
        const bottom = area.bottom - sy;
        const clear = Math.min(bottom, window.innerHeight) - Math.max(top, nav);
        const ramp = Math.max(40, Math.min(160, (bottom - top) * 0.5));
        setOpacityIfChanged(clamp(clear / ramp, 0, 1));
      };
      apply();
      window.addEventListener("scroll", apply, { passive: true });
      window.addEventListener("resize", apply);
      return () => {
        window.removeEventListener("scroll", apply);
        window.removeEventListener("resize", apply);
      };
    }
    // Tiefere Seite (Ziel `null`): ausblenden UND pausieren. Passen Ziel und
    // angezeigte Form (noch) nicht zusammen, bleibt der letzte Wert stehen —
    // kein Zwischenframe mit Deckkraft 0.
    if (!target) setOpacityIfChanged(0);
    return undefined;
  }, [enabled, shown, target, setOpacityIfChanged]);

  // Unter 0,05 ist die Formation praktisch unsichtbar — dort wird hart auf 0
  // gesetzt, damit der Frameloop nicht für einen Hauch weiterläuft (QA-Hinweis:
  // am Seitenende lief er bei 0,044).
  const rawOpacity = target && tabVisible ? scrollOpacity : 0;
  const opacity = rawOpacity < 0.05 ? 0 : rawOpacity;
  const running = opacity > 0;
  const [programsReady, setProgramsReady] = useState(false);
  const onProgramsReady = useCallback(() => setProgramsReady(true), []);

  useEffect(() => {
    window.__motifOpacity = opacity;
    window.__motifMode = target?.kind ?? "none";
  }, [opacity, target?.kind]);

  const [navZone, setNavZone] = useState(0);
  useEffect(() => {
    const m = () => setNavZone(navbarBottomPx());
    m();
    window.addEventListener("resize", m);
    return () => window.removeEventListener("resize", m);
  }, []);

  if (!enabled || !shown) return null;

  // Unter der Navbar wird nichts gezeichnet: die Menülabels sind Text, und die
  // Kollisionsregel kennt keine Ausnahme für Glas.
  const mask = `linear-gradient(to bottom, transparent 0px, transparent ${navZone}px, #000 ${
    navZone + NAVBAR_FADE_PX
  }px, #000 100%)`;

  /*
   * Portal in den Body — ausserhalb von #glass-root: die Glasbibliothek
   * rastert JEDES direkte Kind ihres Roots; diese dekorative, viewport-feste
   * Ebene wäre dort nur ein weiterer, teurer Rasterschritt.
   */
  return createPortal(
    <div
      aria-hidden="true"
      data-motif-layer="particles"
      data-motif-mode={target?.kind ?? "none"}
      data-subpage-motif={target?.kind === "subpage" ? target.motifId : undefined}
      data-motif-visible={running ? "true" : "false"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 4,
        pointerEvents: "none",
        opacity,
        transition: "opacity 200ms linear",
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    >
      <Canvas
        dpr={[1, pickMaxDpr(viewportWidth)]}
        frameloop={running && programsReady ? "always" : "never"}
        onCreated={({ gl: renderer }) => {
          // Die Fehlerprüfung fragt Link-Status/Log SYNCHRON ab und hebelt damit
          // das parallele Kompilieren aus (F-15). Im Build aus; im Dev bleibt sie.
          renderer.debug.checkShaderErrors = import.meta.env.DEV;
          // The capability question is answered here, on the real context (no probe context at start).
          confirmMotifWebGL(Boolean(renderer.getContext().getExtension("EXT_color_buffer_float")));
        }}
        camera={{ position: [0, 0, MOTIF_CAMERA.z], fov: MOTIF_CAMERA.fov }}
        gl={{ alpha: true, antialias: true }}
        style={{ background: "transparent", pointerEvents: "none" }}
      >
        <Suspense fallback={null}>
          <FrameProbe layer={target?.kind === "subpage" ? "subpage" : "home"} particles={count} />
          <QaBridge />
          <ReadySignal />
          <PerfGuard onSlow={onSlow} onFast={clearSlowStrike} />
          <OcclusionUpdater occlusion={occlusion} />
          <MotionTuner
            progressRef={progressRef}
            dampingRef={dampingRef}
            spreadRef={spreadRef}
            scatterUntilRef={scatterUntilRef}
            isHome={target?.kind === "home"}
          />
          <ProgressDriver source={target?.kind === "home" ? target.progressRef : null} out={progressRef} />
          {shown.heroSegmentEnd !== null ? (
            <>
              <CameraRig progressRef={progressRef} heroSegmentEnd={shown.heroSegmentEnd} />
              <HeroFieldPlane progressRef={progressRef} fadeEnd={shown.heroSegmentEnd} />
            </>
          ) : (
            /* Unterseiten: dieselbe Lichtfläche als zweite Technik unter dem
               Ruhemotiv (Auftraggeber: „verschiedene Effekte kombinieren").
               Konstanter Fortschritt 0 → volle, leise Deckkraft; sie blendet
               mit dem Layer aus, sobald der Seitenkopf das Bild verlässt. */
            <HeroFieldPlane progressRef={ZERO_REF} fadeEnd={1} />
          )}
          <GPGPUMotifParticles
            stages={shown.data.stages}
            controlPositions={shown.data.controlPositions}
            stageRadii={shown.data.stageRadii}
            controlRadii={shown.data.controlRadii}
            worldToPx={1 / worldPerPixel(shown.viewport)}
            progressRef={progressRef}
            offsetRef={offsetRef}
            anchors={shown.anchors}
            velocityRef={target?.kind === "home" ? target.velocityRef : undefined}
            textureSize={textureSize}
            color={usePostprocessing ? "#ffffff" : flatInk}
            blending={usePostprocessing ? THREE.AdditiveBlending : THREE.NormalBlending}
            opacity={0.5}
            opacityScale={usePostprocessing ? 1 : 1.5}
            jitter={0.012}
            spread={SPREAD_WORLD}
            sizeMin={1.8}
            sizeMax={usePostprocessing ? 5.5 : 3.6}
            depthAmplitude={DEPTH_AMPLITUDE}
            mouseStrength={MOUSE_MAX_DISPLACEMENT}
            mouseRadius={1.4}
            // Cursor-Reaktion ist die zugesagte 3D-Micro-Interaction: auf der
            // Startseite im Hero, auf den Unterseiten dauerhaft (mouseFadeEnd 2).
            mouseFadeEnd={target?.kind === "home" ? (shown.heroSegmentEnd ?? 0.2) * 0.9 : 2}
            // …and again in the contact field, once the constellation has formed.
            mouseReturnStart={target?.kind === "home" ? (shown.anchors[shown.anchors.length - 1] ?? 1) - 0.02 : 2}
            occlusionTexture={occlusion?.texture ?? null}
            occlusionBandRef={occlusion?.bandRef ?? null}
            dampingRef={dampingRef}
            spreadRef={spreadRef}
          />
          {usePostprocessing ? (
            <MotifPostprocessing inkColor={flatInk} strength={0.2} radius={0.22} opacity={1} gamma={1.05} waveRef={waveRef} />
          ) : (
            <PlainRenderer />
          )}
          <ProgramWarmup onReady={onProgramsReady} />
        </Suspense>
      </Canvas>
    </div>,
    document.body
  );
}
