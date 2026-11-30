import { clamp, type Rect, type Viewport } from "./projection";
import { SCATTER_PX, constellation, dust, knight } from "./shapes";
import type { PixelStage } from "./buildMotif";
import { whenScrollQuiet } from "../lib/scrollQuiet";

/**
 * homeLayout.ts — misst das echte Layout der Startseite und leitet daraus die
 * fünf Stages samt Scroll-Ankern ab (TRANSITIONS_STORYBOARD.md 0).
 *
 * Kein Import von three: das Modul läuft auch im Hauptbundle (Messung in
 * `pages/Home.tsx`), die GPU-Seite bekommt nur das Ergebnis.
 */

/** Stiftspitze: fester Viewport-Punkt, 42 % der Fensterhöhe (Storyboard 0). */
export const PEN_Y = 0.42;

export interface MediaCurve {
  /** Partikel-Deckkraft 1 → 0 zwischen diesen Rohfortschritten. */
  fadeOutStart: number;
  fadeOutEnd: number;
  /** Partikel-Deckkraft 0 → 1 zwischen diesen Rohfortschritten. */
  fadeInStart: number;
  fadeInEnd: number;
}

export interface HomeGeometry {
  viewport: Viewport;
  stages: PixelStage[];
  /** Roher Scroll-Fortschritt, bei dem Stage i ausgeformt ist. */
  anchors: number[];
  media: MediaCurve;
  /** Stiftspitze in Viewport-px. */
  pen: { x: number; y: number };
  /** true = echte Messung, false = synchrone Rückfall-Geometrie. */
  measured: boolean;
  /** Scrollbare Strecke in px — für das Mitscrollen nach dem letzten Anker. */
  maxScroll: number;
}

export const STAGE_IDS = ["knight", "dissolve", "dust-in", "dust-out", "constellation"] as const;

function viewportRectAt(el: Element, scrollNow: number, anchorScroll: number): Rect {
  const r = el.getBoundingClientRect();
  const dy = scrollNow - anchorScroll;
  return { left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy };
}

/** Anker streng monoton halten — auf sehr kurzen Viewports fallen Anker sonst zusammen. */
function monotonic(anchors: number[]): number[] {
  const out = anchors.map((a) => clamp(a, 0, 1));
  const gap = 0.004;
  for (let i = 1; i < out.length; i++) {
    if (out[i] < out[i - 1] + gap) out[i] = out[i - 1] + gap;
  }
  const over = out[out.length - 1] - 1;
  if (over > 0) {
    for (let i = 0; i < out.length; i++) out[i] = Math.max(0, out[i] - over * (i / (out.length - 1)));
  }
  return out;
}

function curve(anchors: number[]): MediaCurve {
  const [a0, aWeg, , aOut, aOrt] = anchors;
  return {
    // The knight dissolves into dust and is gone well before the laptop opens.
    fadeOutStart: a0 + (aWeg - a0) * 0.28,
    fadeOutEnd: a0 + (aWeg - a0) * 0.66,
    fadeInStart: aOut,
    fadeInEnd: aOut + (aOrt - aOut) * 0.62,
  };
}

function buildStages(
  count: number,
  hero: Rect,
  _weg: Rect,
  _pen: { x: number; y: number },
  ort: Rect
): PixelStage[] {
  // Both ends of the invisible stretch are the SAME dust cloud around the contact field:
  // the re-entry after the paused simulation is jump-free, and the constellation condenses out of it.
  const penPts = dust(count, ort, 31);
  return [
    { id: "knight", pts: knight(count, hero), scatterPx: SCATTER_PX.knight },
    { id: "dissolve", pts: dust(count, hero, 17), scatterPx: SCATTER_PX.dust },
    // Beide Stift-Stages sind IDENTISCH — genau das macht den Wiedereintritt
    // nach der angehaltenen Simulation sprungfrei (Storyboard Ü5).
    { id: "dust-in", pts: penPts, scatterPx: SCATTER_PX.dust },
    { id: "dust-out", pts: penPts, scatterPx: SCATTER_PX.dust },
    { id: "constellation", pts: constellation(count, ort), scatterPx: SCATTER_PX.constellation },
  ];
}

export interface HomeScroll {
  maxScroll: number;
  /** Scrollpositionen der fünf Stages (px). */
  scrolls: number[];
  anchors: number[];
  media: MediaCurve;
  pen: { x: number; y: number };
  /** Stift-Rinne in Dokument-px. */
  track: { top: number; bottom: number };
}

/**
 * DIE eine Anker-Messung. Host (Partikel) UND Linie rufen genau diese
 * Funktion auf — zwei Kopien derselben Rechnung würden auseinanderdriften,
 * und der Medienwechsel hinge dann an zwei verschiedenen Scrollpositionen.
 */
export function measureHomeScroll(): HomeScroll | null {
  const phil = document.querySelector('[data-motif-slot="intro"]');
  const kontakt = document.querySelector('[data-motif-slot="contact"]');
  const track = document.querySelector("[data-pen-track]");
  const rail = document.querySelector("[data-pen-rail]");
  if (!phil || !kontakt || !track || !rail) return null;

  const vh = window.innerHeight;
  const scrollNow = window.scrollY;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
  const centreScroll = (el: Element) => {
    const r = el.getBoundingClientRect();
    return clamp(r.top + scrollNow + r.height / 2 - vh / 2, 0, maxScroll);
  };

  const trackRect = track.getBoundingClientRect();
  const trackTop = trackRect.top + scrollNow;
  const trackBottom = trackTop + trackRect.height;
/*
   * The particles stay at zero beyond the line track: other media follow it
   * (marquee, ribbon, reel). They return only after the element marked
   * `data-motif-return` has passed the pen height.
   */
  const ret = document.querySelector("[data-motif-return]");
  const returnBottom = ret ? ret.getBoundingClientRect().bottom + scrollNow : trackBottom;
  const railRect = rail.getBoundingClientRect();
  const penY = PEN_Y * vh;

  const raw = [
    0,
    centreScroll(phil),
    clamp(trackTop - penY, 0, maxScroll),
    clamp(returnBottom - penY, 0, maxScroll),
    centreScroll(kontakt),
  ];
  const anchors = monotonic(raw.map((s) => s / maxScroll));
  return {
    maxScroll,
    scrolls: anchors.map((a) => a * maxScroll),
    anchors,
    media: curve(anchors),
    pen: { x: railRect.left + railRect.width / 2, y: penY },
    track: { top: trackTop, bottom: trackBottom },
  };
}

export function measureHomeGeometry(count: number): HomeGeometry | null {
  const hero = document.querySelector('[data-motif-slot="hero"]');
  const phil = document.querySelector('[data-motif-slot="intro"]');
  const kontakt = document.querySelector('[data-motif-slot="contact"]');
  const scroll = measureHomeScroll();
  if (!hero || !phil || !kontakt || !scroll) return null;

  const scrollNow = window.scrollY;
  const stages = buildStages(
    count,
    viewportRectAt(hero, scrollNow, scroll.scrolls[0]),
    viewportRectAt(phil, scrollNow, scroll.scrolls[1]),
    scroll.pen,
    viewportRectAt(kontakt, scrollNow, scroll.scrolls[4])
  );

  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    stages,
    anchors: scroll.anchors,
    media: scroll.media,
    pen: scroll.pen,
    measured: true,
    maxScroll: scroll.maxScroll,
  };
}

/**
 * Wartet bis nach dem nächsten gezeichneten Frame UND auf Scroll-Ruhe: hat der
 * Besucher zwischen zwei Scheiben zu scrollen begonnen, ruht der Aufbau.
 */
const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => window.setTimeout(resolve, 0))).then(() =>
    whenScrollQuiet()
  );

/**
 * Dieselbe Messung wie `measureHomeGeometry`, aber in Scheiben (Iteration 4,
 * QA-Befund F-15): Layout-Messung und jede der vier Formberechnungen laufen in
 * einem eigenen Task mit einem gezeichneten Frame dazwischen. Am Stück waren
 * es 120–180 ms — genau dann, wenn Besucher früh zu scrollen beginnen. Nur für
 * den ersten Aufbau; Ergebnis identisch zur synchronen Fassung.
 */
export async function measureHomeGeometrySliced(count: number): Promise<HomeGeometry | null> {
  const hero = document.querySelector('[data-motif-slot="hero"]');
  const phil = document.querySelector('[data-motif-slot="intro"]');
  const kontakt = document.querySelector('[data-motif-slot="contact"]');
  const scroll = measureHomeScroll();
  if (!hero || !phil || !kontakt || !scroll) return null;
  const scrollNow = window.scrollY;
  const heroRect = viewportRectAt(hero, scrollNow, scroll.scrolls[0]);
  const ortRect = viewportRectAt(kontakt, scrollNow, scroll.scrolls[4]);
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  await nextFrame();
  const zahn = knight(count, heroRect);
  await nextFrame();
  const weg = dust(count, heroRect, 17);
  await nextFrame();
  const penPts = dust(count, ortRect, 31);
  const ort = constellation(count, ortRect);
  const stages: PixelStage[] = [
    { id: "knight", pts: zahn, scatterPx: SCATTER_PX.knight },
    { id: "dissolve", pts: weg, scatterPx: SCATTER_PX.dust },
    { id: "dust-in", pts: penPts, scatterPx: SCATTER_PX.dust },
    { id: "dust-out", pts: penPts, scatterPx: SCATTER_PX.dust },
    { id: "constellation", pts: ort, scatterPx: SCATTER_PX.constellation },
  ];
  await nextFrame();
  return {
    viewport,
    stages,
    anchors: scroll.anchors,
    media: scroll.media,
    pen: scroll.pen,
    measured: true,
    maxScroll: scroll.maxScroll,
  };
}

/**
 * Initial-Render-Pflicht (CONCEPT.md 5.3): synchron, ohne DOM-Messung, nur
 * aus den Viewport-Maßen. Der Zahn steht damit ab dem ersten Frame ungefähr
 * dort, wo ihn die Messung gleich darauf hinsetzt.
 */
export function fallbackHomeGeometry(count: number): HomeGeometry {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const narrow = vw < 900;
  const hero: Rect = narrow
    ? { left: vw * 0.12, right: vw * 0.88, top: vh * 0.1, bottom: vh * 0.42 }
    : { left: vw * 0.56, right: vw * 0.95, top: vh * 0.16, bottom: vh * 0.9 };
  const weg: Rect = narrow
    ? { left: vw * 0.1, right: vw * 0.9, top: vh * 0.2, bottom: vh * 0.6 }
    : { left: vw * 0.06, right: vw * 0.4, top: vh * 0.14, bottom: vh * 0.86 };
  const ort: Rect = narrow
    ? { left: vw * 0.12, right: vw * 0.88, top: vh * 0.25, bottom: vh * 0.7 }
    : { left: vw * 0.06, right: vw * 0.46, top: vh * 0.2, bottom: vh * 0.8 };
  const pen = { x: narrow ? 26 : vw * 0.07, y: PEN_Y * vh };
  const anchors = [0, 0.2, 0.32, 0.78, 0.94];
  return {
    viewport: { width: vw, height: vh },
    stages: buildStages(count, hero, weg, pen, ort),
    anchors,
    media: curve(anchors),
    pen,
    measured: false,
    maxScroll: Math.max(1, document.documentElement.scrollHeight - vh),
  };
}

/** Partikel-Deckkraft aus dem Medienwechsel (Storyboard 2). */
export function mediaOpacity(p: number, m: MediaCurve): number {
  const smooth = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / Math.max(b - a, 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  };
  if (p <= m.fadeOutEnd) return 1 - smooth(m.fadeOutStart, m.fadeOutEnd, p);
  if (p < m.fadeInStart) return 0;
  return smooth(m.fadeInStart, m.fadeInEnd, p);
}
