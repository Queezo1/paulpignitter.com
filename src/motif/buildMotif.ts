import type { MotifStage } from "./GPGPUMotifParticles";
import { hash01, pixelsToWorld, worldPerPixel, type Pt, type Viewport } from "./projection";

/** Tiefenstaffelung in Weltkoordinaten (perspektivisch kompensiert). */
export const DEPTH_AMPLITUDE = 0.9;

/** Angestrebte Wolkendicke; pro Stage über `scatterPx` gedeckelt. */
export const SPREAD_WORLD = 0.3;

/** Eine Stage in Viewport-Pixeln, wie sie die Layout-Messung liefert. */
export interface PixelStage {
  id: string;
  pts: Pt[];
  /** Obergrenze der volumetrischen Streuung dieser Form in Pixeln. */
  scatterPx: number;
}

export interface MotifData {
  stages: MotifStage[];
  /** Senkrechte Ausdehnung je Stage in Viewport-Pixeln (Footer-Blende). */
  stageBounds: { top: number; bottom: number }[];
  controlPositions: { c1: Float32Array; c2: Float32Array }[];
  stageRadii: Float32Array[];
  controlRadii: { c1: Float32Array; c2: Float32Array }[];
}

declare global {
  interface Window {
    /** Ausgeformte Stage-Positionen in Viewport-px (x,y interleaved) — QA-Brücke. */
    __motifRendered?: { ids: string[]; stages: Float32Array[] };
    __motifBuildMs?: number;
    __motifBuilds?: number;
  }
}

function constRadii(count: number, world: number): Float32Array {
  return new Float32Array(count).fill(world);
}

/**
 * Kubische Bézier-Stützpunkte je Partikel: auf dem Drittel- und
 * Zweidrittelpunkt der Verbindung, seitlich versetzt. Alle Partikel biegen
 * zur SELBEN Seite aus (mit leicht variierender Stärke) — der Übergang liest
 * sich als Strömung statt als Explosion. Über Text liegende Zwischenpunkte
 * zeichnet die Textmaske im Shader nicht.
 */
function controlPixels(a: Pt[], b: Pt[], salt: number): { c1: Pt[]; c2: Pt[] } {
  const c1: Pt[] = [];
  const c2: Pt[] = [];
  for (let i = 0; i < a.length; i++) {
    const A = a[i];
    const B = b[i] ?? A;
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len = Math.hypot(dx, dy);
    const nx = len > 0 ? -dy / len : 0;
    const ny = len > 0 ? dx / len : 0;
    const bend = len * (0.1 + 0.12 * hash01(i + salt));
    c1.push({ x: A.x + dx / 3 + nx * bend, y: A.y + dy / 3 + ny * bend, z: A.z });
    c2.push({ x: A.x + (2 * dx) / 3 + nx * bend * 0.6, y: A.y + (2 * dy) / 3 + ny * bend * 0.6, z: B.z });
  }
  return { c1, c2 };
}

export function buildMotifData(stages: PixelStage[], vp: Viewport): MotifData {
  const t0 = performance.now();
  const wpp = worldPerPixel(vp);
  const count = stages[0]?.pts.length ?? 0;

  const built: MotifStage[] = stages.map((s) => ({
    id: s.id,
    positions: pixelsToWorld(s.pts, vp, DEPTH_AMPLITUDE),
  }));
  const stageRadii = stages.map((s) => constRadii(count, s.scatterPx * wpp));

  const controlPositions: MotifData["controlPositions"] = [];
  const controlRadii: MotifData["controlRadii"] = [];
  for (let i = 0; i < stages.length - 1; i++) {
    const { c1, c2 } = controlPixels(stages[i].pts, stages[i + 1].pts, i * 1013);
    controlPositions.push({
      c1: pixelsToWorld(c1, vp, DEPTH_AMPLITUDE),
      c2: pixelsToWorld(c2, vp, DEPTH_AMPLITUDE),
    });
    const r = Math.max(stages[i].scatterPx, stages[i + 1].scatterPx) * wpp;
    controlRadii.push({ c1: constRadii(count, r), c2: constRadii(count, r) });
  }

  const stageBounds = stages.map((s) => {
    let top = Infinity;
    let bottom = -Infinity;
    for (const p of s.pts) {
      if (p.y < top) top = p.y;
      if (p.y > bottom) bottom = p.y;
    }
    return Number.isFinite(top) ? { top, bottom } : { top: 0, bottom: 0 };
  });

  window.__motifRendered = {
    ids: stages.map((s) => s.id),
    stages: stages.map((s) => {
      const flat = new Float32Array(s.pts.length * 2);
      s.pts.forEach((p, i) => {
        flat[i * 2] = p.x;
        flat[i * 2 + 1] = p.y;
      });
      return flat;
    }),
  };
  window.__motifBuildMs = performance.now() - t0;
  window.__motifBuilds = (window.__motifBuilds ?? 0) + 1;

  return { stages: built, stageBounds, controlPositions, stageRadii, controlRadii };
}
