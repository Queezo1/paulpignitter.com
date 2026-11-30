/**
 * Geometrie der Leitlinien (PenLine auf der Startseite, TrackBody auf den
 * Unterseiten) — EINE Umsetzung für beide.
 */
export type Cubic = [number, number, number, number, number, number, number, number];

/** Wellen- und gerade Fassung der Leitlinie durch die Knoten (Home-Stift, Unterseiten-Linie). */
export function wavePaths(width: number, height: number, nodeYs: number[], ampFactor: number) {
  const cx = width / 2;
  const amp = width * ampFactor;
  const knots = [0, ...nodeYs, height];
  const cubics = (amplitude: number): Cubic[] =>
    knots.slice(0, -1).map((y0, i) => {
      const y1 = knots[i + 1];
      const dy = y1 - y0;
      const s = i % 2 === 0 ? 1 : -1;
      return [cx, y0, cx + s * amplitude, y0 + dy * 0.36, cx + s * amplitude, y1 - dy * 0.36, cx, y1];
    });
  const toD = (list: Cubic[]) =>
    list.reduce((d, [, , ax, ay, bx, by, x, y]) => `${d} C ${ax} ${ay} ${bx} ${by} ${x} ${y}`, `M ${cx} 0`);
  const waveCubics = cubics(amp);
  return { wave: toD(waveCubics), straight: toD(cubics(0)), waveCubics };
}

/**
 * Tastet die Wellenform in gleichen BOGENLÄNGEN-Schritten ab — rechnerisch
 * (Iteration 4, QA-Befund F-15). Vorher 721 × `getPointAtLength` am
 * DOM-Pfad: jeder Aufruf läuft den Pfad von vorn ab, zusammen 150–210 ms
 * Main-Thread, und das bis zu dreimal je Seitenaufruf (Mount, Schriften,
 * ResizeObserver). Hier: jede Kurve fein in Polygonzüge zerlegt, Längen
 * aufsummiert, dann auf SAMPLES gleiche Längenanteile umgerechnet — < 1 ms,
 * Abweichung zur Browser-Messung unter einem Promille.
 */
export function sampleByArcLength(list: Cubic[], samples: number) {
  const STEPS = 48;
  const px: number[] = [list[0]?.[0] ?? 0];
  const py: number[] = [list[0]?.[1] ?? 0];
  const len: number[] = [0];
  for (const [x0, y0, ax, ay, bx, by, x1, y1] of list) {
    for (let k = 1; k <= STEPS; k++) {
      const t = k / STEPS;
      const u = 1 - t;
      const x = u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1;
      const y = u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1;
      const i = px.length - 1;
      len.push(len[i] + Math.hypot(x - px[i], y - py[i]));
      px.push(x);
      py.push(y);
    }
  }
  const total = len[len.length - 1] || 1;
  const xs = new Float32Array(samples + 1);
  const ys = new Float32Array(samples + 1);
  let j = 0;
  for (let i = 0; i <= samples; i++) {
    const target = (i / samples) * total;
    while (j < len.length - 2 && len[j + 1] < target) j++;
    const span = len[j + 1] - len[j] || 1;
    const f = Math.min(1, Math.max(0, (target - len[j]) / span));
    xs[i] = px[j] + (px[j + 1] - px[j]) * f;
    ys[i] = py[j] + (py[j + 1] - py[j]) * f;
  }
  return { xs, ys };
}
