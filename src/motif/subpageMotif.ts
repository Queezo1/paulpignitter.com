import type { PixelStage } from "./buildMotif";
import type { Rect, Viewport } from "./projection";
import { SCATTER_PX, boardGrid, paperPlane, timelineDots } from "./shapes";

/**
 * Resting motifs of the top-level pages — each one its own, derived from what
 * the page is about (CONCEPT.md 5). No two routes share a shape.
 */
export type SubpageMotifId = "board" | "timeline" | "plane";

export const SUBPAGE_MOTIF_BY_PATH: Record<string, SubpageMotifId> = {
  "/work": "board",
  "/contact": "plane",
};

export function motifIdForPath(pathname: string): SubpageMotifId | null {
  return SUBPAGE_MOTIF_BY_PATH[pathname.replace(/\/+$/, "") || "/"] ?? null;
}

/**
 * Shape + VARIANT: variant 0 and 1 are the same shape in two states; the host
 * sways slowly between them (GPU spring interpolation). Movement inside the
 * resting shape — not a multi-stage scroll choreography.
 */
function shapeFor(id: SubpageMotifId, n: number, rect: Rect, v: 0 | 1): PixelStage {
  const sid = v === 0 ? id : `${id}-b`;
  switch (id) {
    case "board":
      return { id: sid, pts: boardGrid(n, rect, v), scatterPx: SCATTER_PX.boardGrid };
    case "timeline":
      return { id: sid, pts: timelineDots(n, rect, v * 0.9), scatterPx: SCATTER_PX.timelineDots };
    case "plane":
      return { id: sid, pts: paperPlane(n, rect, v * 0.16), scatterPx: SCATTER_PX.paperPlane };
  }
}

export interface SubpageGeometry {
  viewport: Viewport;
  stages: PixelStage[];
  /** Slot in DOCUMENT coordinates — basis for scroll-following and visibility. */
  area: { top: number; bottom: number };
  measured: boolean;
}

/**
 * Measures the slot in the page head and places the shape in DOCUMENT
 * coordinates (= viewport coordinates at scroll position 0). The host shifts
 * the formation by `scrollY`, so the motif sticks to the page head like any
 * other layout element.
 */
export function measureSubpage(id: SubpageMotifId, slot: HTMLElement, count: number): SubpageGeometry {
  const r = slot.getBoundingClientRect();
  const sy = window.scrollY;
  const rect: Rect = { left: r.left, right: r.right, top: r.top + sy, bottom: r.bottom + sy };
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    stages: [shapeFor(id, count, rect, 0), shapeFor(id, count, rect, 1)],
    area: { top: rect.top, bottom: rect.bottom },
    measured: true,
  };
}

/** Initial-render duty: slot estimate from the viewport, without the DOM. */
export function fallbackSubpage(id: SubpageMotifId, count: number): SubpageGeometry {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const narrow = vw < 900;
  const rect: Rect = narrow
    ? { left: vw * 0.14, right: vw * 0.86, top: vh * 0.12, bottom: vh * 0.4 }
    : { left: vw * 0.58, right: vw * 0.95, top: vh * 0.18, bottom: vh * 0.82 };
  return {
    viewport: { width: vw, height: vh },
    stages: [shapeFor(id, count, rect, 0), shapeFor(id, count, rect, 1)],
    area: { top: rect.top, bottom: rect.bottom },
    measured: false,
  };
}
