import { forwardRef, useEffect, useMemo, useState } from "react";
import { motifEnabled } from "../lib/motifSupport";
import { useTheme } from "../lib/theme";
import type { Pt, Rect } from "../motif/projection";
import { boardGrid, constellation, knight, paperPlane, searchTree, timelineDots } from "../motif/shapes";

/**
 * MotifSlot — a reserved, TEXT-FREE area for one motif shape (collision rule).
 * While the WebGL motif runs, the slot draws nothing itself: the particle host
 * measures it and places the shape inside.
 *
 * Per-device fallback: without WebGL2/float targets, with reduced motion or
 * with "Reduce effects" on, the slot shows a STATIC poster of the same shape,
 * sampled from the same shape functions with 1,100 instead of 14,400 points.
 * With WebGL the same poster bridges the time until the first particle frame
 * — the slot is never empty.
 */
export type PosterShape = "knight" | "tree" | "constellation" | "board" | "timeline" | "plane";

const POSTER_BOX: Rect = { left: 0, top: 0, right: 480, bottom: 520 };

function posterPoints(shape: PosterShape): Pt[] {
  const n = 1100;
  switch (shape) {
    case "knight":
      return knight(n, POSTER_BOX);
    case "tree":
      return searchTree(n, POSTER_BOX);
    case "constellation":
      return constellation(n, POSTER_BOX);
    case "board":
      return boardGrid(n, POSTER_BOX);
    case "timeline":
      return timelineDots(n, POSTER_BOX);
    case "plane":
      return paperPlane(n, POSTER_BOX);
  }
}

/** One rasterised image instead of 1,100 SVG circles in the DOM. */
function posterDataUrl(shape: PosterShape, ink: string): string {
  const circles = posterPoints(shape)
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(1.1 + (p.z + 1) * 0.55).toFixed(2)}" fill-opacity="${(
          0.35 +
          (p.z + 1) * 0.25
        ).toFixed(2)}"/>`
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 520"><g fill="${ink}">${circles}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function Poster({ shape, label }: { shape: PosterShape; label: string }) {
  const theme = useTheme();
  const src = useMemo(() => posterDataUrl(shape, theme.accent), [shape, theme.accent]);
  return <img className="poster" src={src} alt={label} data-motif-poster={shape} decoding="sync" draggable={false} />;
}

export const MotifSlot = forwardRef<HTMLDivElement, { id: string; shape: PosterShape; label: string; className?: string }>(
  function MotifSlot({ id, shape, label, className }, ref) {
    const [webgl] = useState(() => motifEnabled());
    const [bridge, setBridge] = useState(true);
    useEffect(() => {
      if (!webgl) return;
      const root = document.documentElement;
      let timer: number | null = null;
      // If the motif fails later (error boundary or measured slow device), the poster returns.
      const check = () => {
        if (timer !== null) window.clearTimeout(timer);
        if (root.dataset.motifFailed === "true") {
          setBridge(true);
          return;
        }
        if (root.dataset.motifReady === "true") timer = window.setTimeout(() => setBridge(false), 400);
      };
      check();
      const mo = new MutationObserver(check);
      mo.observe(root, { attributes: true, attributeFilter: ["data-motif-ready", "data-motif-failed"] });
      return () => {
        mo.disconnect();
        if (timer !== null) window.clearTimeout(timer);
      };
    }, [webgl]);
    return (
      <div
        ref={ref}
        className={className}
        data-motif-slot={id}
        data-motif-bridge={webgl ? "true" : undefined}
        aria-hidden={webgl ? "true" : undefined}
      >
        {!webgl || bridge ? <Poster shape={shape} label={label} /> : null}
      </div>
    );
  }
);
