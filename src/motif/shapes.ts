import { clamp, hash01, type Pt, type Rect } from "./projection";

/**
 * shapes.ts — target shapes of the particle motif (CONCEPT.md 5).
 *
 * Every shape is built in its own 3D model space (y up, z towards the camera),
 * rotated there and then fitted UNIFORMLY into a measured, text-free slot
 * rectangle (`fitToRect`). No point of a settled stage lies outside its slot,
 * and slots contain no text by layout — the collision rule holds by
 * construction; the text mask in the shader covers the in-between states.
 *
 * Point order is deliberate: each shape emits its points along a meaningful
 * parameter, so particle i sits at related places in consecutive shapes and
 * the knight flows into the tree instead of exploding.
 *
 * All randomness is deterministic (index hash): a resize rescales a shape, it
 * never reshuffles it.
 */

type V3 = [number, number, number];

/** Deterministische Pseudo-Zufallsfolge je Form. */
function rng(seed: number) {
  let k = 0;
  return () => hash01(seed * 7919 + k++ * 104729 + 0.5);
}

function gauss(r: () => number): number {
  // Box-Muller, deterministisch.
  const u = Math.max(r(), 1e-6);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function rotate(p: V3, rx: number, ry: number, rz = 0): V3 {
  let [x, y, z] = p;
  // um y
  let c = Math.cos(ry);
  let s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  // um x
  c = Math.cos(rx);
  s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  // um z
  if (rz !== 0) {
    c = Math.cos(rz);
    s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

/**
 * Passt Modellpunkte uniform (Seitenverhältnis bleibt) in `rect` ein.
 * y wird gespiegelt (Modell: oben = +y, Bildschirm: oben = kleines y).
 * z wird auf [-1, 1] normiert (grösster Betrag = 1).
 */
export function fitToRect(model: V3[], rect: Rect, margin = 0.08): Pt[] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = 1e-6;
  for (const [x, y, z] of model) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (Math.abs(z) > maxZ) maxZ = Math.abs(z);
  }
  const w = Math.max(rect.right - rect.left, 1);
  const h = Math.max(rect.bottom - rect.top, 1);
  const mw = Math.max(maxX - minX, 1e-6);
  const mh = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((w * (1 - 2 * margin)) / mw, (h * (1 - 2 * margin)) / mh);
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  const mx = (minX + maxX) / 2;
  const my = (minY + maxY) / 2;
  return model.map(([x, y, z]) => ({
    x: cx + (x - mx) * scale,
    y: cy - (y - my) * scale,
    z: z / maxZ,
  }));
}

/** Verteilt `n` auf Anteile, Summe exakt `n`. */
function split(n: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const out = weights.map((w) => Math.floor((n * w) / total));
  out[0] += n - out.reduce((a, b) => a + b, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Sampling helpers
// ---------------------------------------------------------------------------

type P2 = [number, number];

/** Chaikin corner cutting on a closed polygon: turns a hand-drawn outline into a smooth one. */
function smoothClosed(poly: P2[], rounds: number): P2[] {
  let pts = poly;
  for (let k = 0; k < rounds; k++) {
    const next: P2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = next;
  }
  return pts;
}

/**
 * Even-odd point-in-polygon test, prepared once per polygon: the
 * edges are sorted into horizontal bands, so a point is only tested against the
 * few edges that can cross its height instead of against all of them. Same
 * result, a small fraction of the work (the knight outline has ~300 edges).
 */
function polygonTester(poly: P2[]): (x: number, y: number) => boolean {
  const BANDS = 96;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of poly) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(1e-9, maxY - minY);
  const bands: number[][] = Array.from({ length: BANDS }, () => []);
  const band = (y: number) => Math.min(BANDS - 1, Math.max(0, Math.floor(((y - minY) / span) * BANDS)));
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const lo = band(Math.min(poly[i][1], poly[j][1]));
    const hi = band(Math.max(poly[i][1], poly[j][1]));
    for (let b = lo; b <= hi; b++) bands[b].push(i, j);
  }
  return (x, y) => {
    if (y < minY || y > maxY) return false;
    const edges = bands[band(y)];
    let inside = false;
    for (let k = 0; k < edges.length; k += 2) {
      const [xi, yi] = poly[edges[k]];
      const [xj, yj] = poly[edges[k + 1]];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}

/** Point at fraction t (0..1) of the perimeter of a closed polygon. */
function alongClosed(poly: P2[], lengths: number[], total: number, t: number): P2 {
  let d = t * total;
  for (let i = 0; i < poly.length; i++) {
    if (d <= lengths[i] || i === poly.length - 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const f = lengths[i] > 0 ? d / lengths[i] : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    d -= lengths[i];
  }
  return poly[0];
}

function perimeter(poly: P2[]): { lengths: number[]; total: number } {
  const lengths = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
  return { lengths, total: lengths.reduce((s, l) => s + l, 0) };
}

function lerp3(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Uniform point in a triangle. */
function inTriangle(a: V3, b: V3, c: V3, r: () => number): V3 {
  let u = r();
  let v = r();
  if (u + v > 1) {
    u = 1 - u;
    v = 1 - v;
  }
  return [
    a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
    a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
    a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
  ];
}

// ---------------------------------------------------------------------------
// Home page
// ---------------------------------------------------------------------------

/** Side profile of a chess knight, facing left, in a unit box (y up). Hand-drawn, then smoothed. */
const KNIGHT_PROFILE: P2[] = [
  [0.16, 0.0],
  [0.86, 0.0],
  [0.86, 0.09],
  [0.79, 0.12],
  [0.75, 0.19],
  [0.8, 0.32],
  [0.83, 0.48],
  [0.81, 0.64],
  [0.75, 0.78],
  [0.67, 0.89],
  [0.6, 0.95],
  [0.57, 1.0],
  [0.51, 0.92],
  [0.43, 0.9],
  [0.31, 0.81],
  [0.19, 0.67],
  [0.09, 0.57],
  [0.07, 0.5],
  [0.12, 0.44],
  [0.22, 0.44],
  [0.3, 0.48],
  [0.39, 0.5],
  [0.37, 0.42],
  [0.31, 0.32],
  [0.27, 0.22],
  [0.27, 0.18],
  [0.23, 0.12],
  [0.16, 0.09],
];

/** The smoothed knight profile as an SVG path in a 0–100 box (y down) — for 2D artwork. */
export function knightOutlinePath(): string {
  const poly = smoothClosed(KNIGHT_PROFILE, 3);
  return "M" + poly.map(([x, y]) => `${(x * 100).toFixed(1)} ${((1 - y) * 100).toFixed(1)}`).join("L") + "Z";
}

/**
 * Chess knight as a 3D volume: the smoothed profile, extruded with a lens-shaped
 * thickness and turned into a three-quarter view. Outline points keep the
 * silhouette crisp, interior points give it body, a ring marks the base.
 */
/** The knight in model space. Independent of the rectangle it is fitted into, so it is built once per particle count. */
const knightModels = new Map<number, V3[]>();

function knightModel(n: number): V3[] {
  const cached = knightModels.get(n);
  if (cached) return cached;
  const r = rng(11);
  const poly = smoothClosed(KNIGHT_PROFILE, 3);
  const inside = polygonTester(poly);
  const { lengths, total } = perimeter(poly);
  const [nEdge, nFill, nBase, nMane] = split(n, [34, 50, 8, 8]);
  const model: { p: V3; t: number }[] = [];
  const eye: P2 = [0.3, 0.7];
  const thickness = 0.16;

  for (let i = 0; i < nEdge; i++) {
    const [x, y] = alongClosed(poly, lengths, total, r());
    model.push({ p: [x, y, (r() * 2 - 1) * thickness * 0.75], t: y });
  }
  let guard = 0;
  let placed = 0;
  while (placed < nFill && guard < nFill * 40) {
    guard++;
    const x = r();
    const y = r();
    if (!inside(x, y)) continue;
    if (Math.hypot(x - eye[0], y - eye[1]) < 0.028) continue;
    // Lens: thicker in the middle of the body, thin towards muzzle and ear.
    const lens = thickness * (0.55 + 0.45 * Math.sin(Math.PI * clamp((x - 0.05) / 0.8, 0, 1)));
    model.push({ p: [x, y, gauss(r) * lens * 0.5], t: y });
    placed++;
  }
  for (; placed < nFill; placed++) model.push({ p: [0.5, 0.3, 0], t: 0.3 });
  // Base ring: an ellipse in the ground plane, so the piece stands on something.
  for (let i = 0; i < nBase; i++) {
    const a = r() * Math.PI * 2;
    const rr = 0.36 + gauss(r) * 0.012;
    model.push({ p: [0.51 + Math.cos(a) * rr, 0.02 + gauss(r) * 0.012, Math.sin(a) * rr * 0.62], t: 0.02 });
  }
  // Mane: a denser ridge along the back of the neck.
  for (let i = 0; i < nMane; i++) {
    const t = r();
    const x = 0.6 + 0.2 * Math.sin(Math.PI * (0.15 + 0.7 * t)) + gauss(r) * 0.008;
    const y = 0.3 + 0.62 * t;
    model.push({ p: [x - 0.04 * t, y, gauss(r) * 0.02], t: y });
  }
  model.sort((a, b) => b.t - a.t);
  const turned = model.map((m) => rotate([m.p[0] - 0.5, m.p[1], m.p[2]], 0.06, -0.52));
  knightModels.set(n, turned);
  return turned;
}

export function knight(n: number, rect: Rect): Pt[] {
  return fitToRect(knightModel(n), rect, 0.07);
}

/**
 * Search tree: a root, three children, nine leaves. One branch is drawn thinner
 * — the one alpha-beta pruning cuts off. Depth staggers the levels in z.
 */
export function searchTree(n: number, rect: Rect): Pt[] {
  const r = rng(13);
  const root: V3 = [0, 1, 0.5];
  const mids: V3[] = [-0.62, 0, 0.62].map((x) => [x, 0.52, 0] as V3);
  const leaves: { p: V3; parent: number; pruned: boolean }[] = [];
  mids.forEach((m, k) => {
    [-0.2, 0, 0.2].forEach((dx, j) => {
      leaves.push({ p: [m[0] + dx, 0.04, -0.5], parent: k, pruned: k === 2 && j > 0 });
    });
  });

  type Edge = { a: V3; b: V3; w: number };
  const edges: Edge[] = [
    ...mids.map((m) => ({ a: root, b: m, w: 1 })),
    ...leaves.map((l) => ({ a: mids[l.parent], b: l.p, w: l.pruned ? 0.22 : 0.7 })),
  ];
  type Node = { c: V3; rad: number; w: number };
  const nodes: Node[] = [
    { c: root, rad: 0.075, w: 2.4 },
    ...mids.map((m) => ({ c: m, rad: 0.055, w: 1.5 })),
    ...leaves.map((l) => ({ c: l.p, rad: l.pruned ? 0.022 : 0.036, w: l.pruned ? 0.25 : 0.8 })),
  ];

  const [nEdges, nNodes] = split(n, [46, 54]);
  const model: { p: V3; t: number }[] = [];
  const edgeCounts = split(nEdges, edges.map((e) => e.w));
  edges.forEach((e, k) => {
    for (let i = 0; i < edgeCounts[k]; i++) {
      const t = r();
      const p = lerp3(e.a, e.b, t);
      model.push({ p: [p[0] + gauss(r) * 0.006, p[1] + gauss(r) * 0.006, p[2] + gauss(r) * 0.03], t: p[1] });
    }
  });
  const nodeCounts = split(nNodes, nodes.map((nd) => nd.w));
  nodes.forEach((nd, k) => {
    for (let i = 0; i < nodeCounts[k]; i++) {
      // Shell-weighted disc: reads as a ring with a soft core.
      const rr = nd.rad * (i % 3 === 0 ? Math.sqrt(r()) : 0.86 + r() * 0.14);
      const a = r() * Math.PI * 2;
      model.push({ p: [nd.c[0] + Math.cos(a) * rr, nd.c[1] + Math.sin(a) * rr, nd.c[2] + gauss(r) * 0.04], t: nd.c[1] });
    }
  });
  model.sort((a, b) => b.t - a.t);
  return fitToRect(
    model.map((m) => rotate([m.p[0], m.p[1] - 0.5, m.p[2] * 0.5], 0.1, 0.3)),
    rect,
    0.06
  );
}

/**
 * Dust: the particles spread loosely far beyond a rectangle, with no shape at
 * all. A shape that blends towards dust reads as dissolving; dust that blends
 * towards a shape reads as condensing. Used for both ends of the particle
 * chapter, so nothing appears out of nowhere or morphs into something unrelated.
 */
export function dust(n: number, rect: Rect, seed: number): Pt[] {
  const r = rng(seed);
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  const w = rect.right - rect.left;
  const h = rect.bottom - rect.top;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ x: cx + gauss(r) * w * 0.62, y: cy + gauss(r) * h * 0.52 - h * 0.08, z: r() * 2 - 1 });
  }
  return out;
}

/** Pen tip: every particle on one point, barely scattered. Start and end of the line. */
export function penPoint(n: number, x: number, y: number): Pt[] {
  const r = rng(31);
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const rr = Math.sqrt(r()) * 3;
    const th = r() * Math.PI * 2;
    out.push({ x: x + rr * Math.cos(th), y: y + rr * Math.sin(th), z: (r() - 0.5) * 0.2 });
  }
  return out;
}

/**
 * Agent constellation: an orchestrator in the middle, satellites on three tilted
 * orbits, spokes between them. The multi-agent system as a picture.
 */
export function constellation(n: number, rect: Rect, phase = 0): Pt[] {
  const r = rng(17);
  const orbits = [
    { rad: 0.46, rx: 1.12, rz: 0.3, sats: [0.4, 3.3] },
    { rad: 0.74, rx: 1.0, rz: -0.5, sats: [1.5, 4.4] },
    { rad: 1.0, rx: 1.18, rz: 0.12, sats: [2.5, 5.6, 0.2] },
  ];
  const onOrbit = (o: (typeof orbits)[number], a: number): V3 => rotate([Math.cos(a) * o.rad, Math.sin(a) * o.rad, 0], o.rx, 0, o.rz);
  const [nCore, nOrbit, nSats, nSpokes] = split(n, [16, 38, 30, 16]);
  const model: { p: V3; t: number }[] = [];

  for (let i = 0; i < nCore; i++) {
    const rr = 0.12 * (i % 2 === 0 ? Math.cbrt(r()) : 0.9 + r() * 0.1);
    const a = r() * Math.PI * 2;
    const b = Math.acos(2 * r() - 1);
    model.push({ p: [rr * Math.sin(b) * Math.cos(a), rr * Math.sin(b) * Math.sin(a), rr * Math.cos(b)], t: 0 });
  }
  const orbitCounts = split(nOrbit, orbits.map((o) => o.rad));
  orbits.forEach((o, k) => {
    for (let i = 0; i < orbitCounts[k]; i++) {
      const p = onOrbit(o, r() * Math.PI * 2);
      model.push({ p: [p[0] + gauss(r) * 0.006, p[1] + gauss(r) * 0.006, p[2] + gauss(r) * 0.006], t: o.rad });
    }
  });
  const sats = orbits.flatMap((o, k) => o.sats.map((a) => ({ c: onOrbit(o, a + phase * (k % 2 === 0 ? 1 : -1)), rad: o.rad })));
  const satCounts = split(nSats, sats.map(() => 1));
  sats.forEach((s, k) => {
    for (let i = 0; i < satCounts[k]; i++) {
      const rr = 0.06 * Math.cbrt(r());
      const a = r() * Math.PI * 2;
      const b = Math.acos(2 * r() - 1);
      model.push({
        p: [s.c[0] + rr * Math.sin(b) * Math.cos(a), s.c[1] + rr * Math.sin(b) * Math.sin(a), s.c[2] + rr * Math.cos(b)],
        t: s.rad,
      });
    }
  });
  const spokeCounts = split(nSpokes, sats.map(() => 1));
  sats.forEach((s, k) => {
    for (let i = 0; i < spokeCounts[k]; i++) {
      const t = 0.14 + r() * 0.8;
      const p = lerp3([0, 0, 0], s.c, t);
      model.push({ p: [p[0] + gauss(r) * 0.004, p[1] + gauss(r) * 0.004, p[2]], t: s.rad * t });
    }
  });
  model.sort((a, b) => a.t - b.t);
  return fitToRect(
    model.map((m) => m.p),
    rect,
    0.06
  );
}

// ---------------------------------------------------------------------------
// Subpages — one resting shape each, derived from what the page is about
// ---------------------------------------------------------------------------

/**
 * /work — a chessboard lying in perspective. Six squares are raised and filled:
 * the project tiles. `lift` (0..1) changes how far they rise.
 */
export function boardGrid(n: number, rect: Rect, lift = 0): Pt[] {
  const r = rng(19);
  const N = 8;
  const tiles: P2[] = [
    [1, 6],
    [3, 5],
    [5, 6],
    [2, 3],
    [4, 2],
    [6, 4],
  ];
  const [nLines, nTiles, nEdge] = split(n, [44, 44, 12]);
  const model: { p: V3; t: number }[] = [];
  for (let i = 0; i < nLines; i++) {
    const k = Math.floor(r() * (N + 1));
    const t = r();
    const u = (k / N) * 2 - 1;
    const v = t * 2 - 1;
    const p: V3 = i % 2 === 0 ? [u, 0, v] : [v, 0, u];
    model.push({ p: [p[0] + gauss(r) * 0.004, 0, p[2] + gauss(r) * 0.004], t: p[2] });
  }
  const cell = 2 / N;
  for (let i = 0; i < nTiles; i++) {
    const [cx, cz] = tiles[i % tiles.length];
    const h = 0.1 + 0.16 * (((i % tiles.length) % 3) / 2) + lift * 0.16 * (i % tiles.length % 2 === 0 ? 1 : -0.5);
    const x = -1 + cx * cell + r() * cell;
    const z = -1 + cz * cell + r() * cell;
    model.push({ p: [x, Math.max(0.03, h), z], t: z });
  }
  for (let i = 0; i < nEdge; i++) {
    const t = r() * 4;
    const s = Math.floor(t);
    const f = (t - s) * 2 - 1;
    const p: V3 = s === 0 ? [f, 0, -1] : s === 1 ? [1, 0, f] : s === 2 ? [f, 0, 1] : [-1, 0, f];
    model.push({ p: [p[0], gauss(r) * 0.006, p[2]], t: p[2] });
  }
  model.sort((a, b) => a.t - b.t);
  return fitToRect(
    model.map((m) => rotate(m.p, 0.62, 0.62)),
    rect,
    0.05
  );
}

/**
 * /about — the learning path as a line of dots with four stations; the last one
 * ("now") carries a ring. `phase` lets the curve breathe.
 */
export function timelineDots(n: number, rect: Rect, phase = 0): Pt[] {
  const r = rng(23);
  const centre = (t: number): V3 => [0.34 * Math.sin(Math.PI * (1.7 * t - 0.2) + phase), 1 - 2 * t, 0.4 * Math.cos(Math.PI * 1.4 * t)];
  const stations = [0.04, 0.34, 0.66, 0.96];
  const [nLine, nStations, nRing] = split(n, [42, 46, 12]);
  const model: { p: V3; t: number }[] = [];
  for (let i = 0; i < nLine; i++) {
    const t = r();
    const c = centre(t);
    model.push({ p: [c[0] + gauss(r) * 0.012, c[1] + gauss(r) * 0.006, c[2] + gauss(r) * 0.03], t });
  }
  const counts = split(nStations, [1, 1, 1.3, 1.9]);
  stations.forEach((t, k) => {
    const c = centre(t);
    const rad = 0.07 + k * 0.014;
    for (let i = 0; i < counts[k]; i++) {
      const rr = rad * Math.cbrt(r());
      const a = r() * Math.PI * 2;
      const b = Math.acos(2 * r() - 1);
      model.push({ p: [c[0] + rr * Math.sin(b) * Math.cos(a), c[1] + rr * Math.sin(b) * Math.sin(a), c[2] + rr * Math.cos(b)], t });
    }
  });
  const last = centre(stations[3]);
  for (let i = 0; i < nRing; i++) {
    const a = r() * Math.PI * 2;
    const rr = 0.2 + gauss(r) * 0.006;
    model.push({ p: [last[0] + Math.cos(a) * rr, last[1] + Math.sin(a) * rr * 0.5, last[2] + Math.sin(a) * rr * 0.6], t: 1 });
  }
  model.sort((a, b) => a.t - b.t);
  return fitToRect(
    model.map((m) => rotate(m.p, 0, 0.35)),
    rect,
    0.06
  );
}

/**
 * /contact — a paper plane (two wings and a keel) with a dotted trail.
 * `bank` rolls it slightly.
 */
export function paperPlane(n: number, rect: Rect, bank = 0): Pt[] {
  const r = rng(29);
  const nose: V3 = [1, 0.1, 0];
  const tail: V3 = [-0.8, 0.02, 0];
  const wingL: V3 = [-1, 0.22, 0.78];
  const wingR: V3 = [-1, 0.22, -0.78];
  const keel: V3 = [-0.8, -0.34, 0];
  const tris: [V3, V3, V3][] = [
    [nose, tail, wingL],
    [nose, tail, wingR],
    [nose, tail, keel],
  ];
  const edges: [V3, V3][] = [
    [nose, wingL],
    [nose, wingR],
    [nose, keel],
    [nose, tail],
    [tail, wingL],
    [tail, wingR],
    [tail, keel],
  ];
  const [nFace, nEdges, nTrail] = split(n, [44, 42, 14]);
  const model: { p: V3; t: number }[] = [];
  for (let i = 0; i < nFace; i++) {
    const tri = tris[i % 3];
    const p = inTriangle(tri[0], tri[1], tri[2], r);
    model.push({ p, t: -p[0] });
  }
  for (let i = 0; i < nEdges; i++) {
    const e = edges[i % edges.length];
    const p = lerp3(e[0], e[1], r());
    model.push({ p: [p[0] + gauss(r) * 0.005, p[1] + gauss(r) * 0.005, p[2] + gauss(r) * 0.005], t: -p[0] });
  }
  const plane = model.map((m) => ({ p: rotate(m.p, 0.42 + bank * 0.5, 0.5, 0.36 + bank), t: m.t }));
  // Trail: a dashed arc behind the tail, added after the rotation so it stays readable.
  const tailR = rotate(tail, 0.42 + bank * 0.5, 0.5, 0.36 + bank);
  for (let i = 0; i < nTrail; i++) {
    const t = r();
    if (Math.floor(t * 9) % 2 === 1) {
      plane.push({ p: [tailR[0] - 0.1, tailR[1] - 0.06, tailR[2]], t: 2 });
      continue;
    }
    const x = tailR[0] - 0.12 - t * 1.0;
    const y = tailR[1] - 0.1 - 0.5 * t * t - 0.12 * Math.sin(t * Math.PI);
    plane.push({ p: [x + gauss(r) * 0.006, y + gauss(r) * 0.006, tailR[2] - t * 0.4], t: 2 + t });
  }
  plane.sort((a, b) => a.t - b.t);
  return fitToRect(
    plane.map((m) => m.p),
    rect,
    0.06
  );
}

/** Upper bound of the volumetric scatter per shape, in pixels. */
export const SCATTER_PX = {
  knight: 2.2,
  searchTree: 2.6,
  pen: 3,
  dust: 18,
  constellation: 3,
  boardGrid: 2.4,
  timelineDots: 3,
  paperPlane: 2.4,
} as const;

export function clampPts(pts: Pt[], rect: Rect): Pt[] {
  return pts.map((p) => ({
    x: clamp(p.x, rect.left, rect.right),
    y: clamp(p.y, rect.top, rect.bottom),
    z: p.z,
  }));
}
