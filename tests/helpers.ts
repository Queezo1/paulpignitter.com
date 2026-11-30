import type { Page } from "@playwright/test";

export const TOP_ROUTES = ["/work", "/about", "/contact"] as const;
export const DEEP_ROUTES = ["/work/chess-engine", "/work/multi-agent-web-hub", "/imprint", "/privacy"] as const;

export async function settle(page: Page, ms = 1600) {
  await page.waitForTimeout(ms);
}

/**
 * Wartet, bis das Motiv LIVE ist (erster gezeichneter Frame) — oder bis der
 * gemessene Geräte-Fallback greift. Seit Iteration 4 startet das Motiv erst
 * nach dem gestaffelten Shader-Kompilieren (Desktop ~2 s); bis dahin trägt das
 * Brücken-Poster den Slot. Rückgabe: "live" | "fallback".
 */
// CI runners have no GPU: the 3D layer can take much longer to come up there.
export async function waitMotifLive(page: Page, timeout = process.env.CI ? 30_000 : 12_000): Promise<"live" | "fallback"> {
  await page.waitForFunction(
    () => {
      const d = document.documentElement.dataset;
      return d.motifReady === "true" || d.motifFallback === "slow-device" || d.motifFailed === "true";
    },
    null,
    { timeout }
  );
  return page.evaluate(() =>
    document.documentElement.dataset.motifFallback === "slow-device" || document.documentElement.dataset.motifFailed === "true"
      ? "fallback"
      : "live"
  );
}

/** Scrollt und wartet, bis der gescrubbte Fortschritt nachgezogen hat. */
export async function scrollToY(page: Page, y: number, ms = 1600) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await settle(page, ms);
}

export async function homeAnchorScrolls(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    return (window.__homeAnchors?.anchors ?? []).map((a) => Math.round(a * max));
  });
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Anzahl Pixel innerhalb der Textflächen, die sich zwischen „Motivpunkte an"
 * und „Motivpunkte aus" unterscheiden — die Kollisionsregel am GERENDERTEN
 * Bild, nicht an berechneten Positionen. Nutzt die EINE Hindernis-Definition
 * der Seite (`__motifContentRects`).
 */
export async function renderedTextCollisions(page: Page): Promise<{ hits: number; boxes: number }> {
  const boxes: Box[] = await page.evaluate(() =>
    (window.__motifContentRects?.() ?? []).filter(
      (r) => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
    )
  );
  /*
   * Nur die PARTIKEL vergleichen (Iteration 5): die Lichtfläche derselben
   * WebGL-Ebene bewegt sich langsam weiter und verschob zwischen den beiden
   * Aufnahmen die Tönung ganzer Textkästen (gemessen 5 076 px im
   * Termin-Platzhalter, ohne jedes Partikel). Sie ist Seitenuntergrund, kein
   * Motivelement — für beide Aufnahmen ausgeblendet.
   */
  await page.evaluate(() => window.__setMotifFieldVisible?.(false));
  await page.waitForTimeout(120);
  const withPoints = await page.screenshot();
  await page.evaluate(() => window.__setMotifPointsVisible?.(false));
  await page.waitForTimeout(120);
  const without = await page.screenshot();
  await page.evaluate(() => {
    window.__setMotifPointsVisible?.(true);
    window.__setMotifFieldVisible?.(true);
  });
  const hits = await page.evaluate(
    async ({ a, b, boxes }) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>((res) => {
          const im = new Image();
          im.onload = () => res(im);
          im.src = src;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const c = document.createElement("canvas");
      c.width = ia.width;
      c.height = ia.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(ia, 0, 0);
      const da = ctx.getImageData(0, 0, c.width, c.height).data;
      ctx.drawImage(ib, 0, 0);
      const db = ctx.getImageData(0, 0, c.width, c.height).data;
      const scale = ia.width / innerWidth;
      let n = 0;
      for (const r of boxes) {
        const x0 = Math.max(0, Math.floor(r.left * scale));
        const x1 = Math.min(c.width - 1, Math.ceil(r.right * scale));
        const y0 = Math.max(0, Math.floor(r.top * scale));
        const y1 = Math.min(c.height - 1, Math.ceil(r.bottom * scale));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const i = (y * c.width + x) * 4;
            /*
             * Helligkeit statt Kanal-Summe (Iteration 5): Chrome wechselt je
             * nach Ebenen-Aufbau zwischen Graustufen- und Subpixel-Glättung
             * der Schrift — gemessen genau zwischen den beiden Aufnahmen, die
             * farbigen Subpixel-Säume zählten als 5 079 „Kollisions"-Pixel ohne
             * ein einziges Partikel. Die Helligkeit ändert sich dabei kaum;
             * blaue Partikeltinte auf hellem Grund ändert sie stark.
             */
            const la = 0.299 * da[i] + 0.587 * da[i + 1] + 0.114 * da[i + 2];
            const lb = 0.299 * db[i] + 0.587 * db[i + 1] + 0.114 * db[i + 2];
            if (Math.abs(la - lb) > 14) n++; // ≙ alte Schwelle (Kanal-Summe 40 ≈ Partikel ab ~11 % Deckkraft)
          }
        }
      }
      return n;
    },
    {
      a: `data:image/png;base64,${withPoints.toString("base64")}`,
      b: `data:image/png;base64,${without.toString("base64")}`,
      boxes,
    }
  );
  return { hits, boxes: boxes.length };
}

/** Anteil der Pixel in einer Box, die deutlich vom Seitengrund abweichen. */
export async function inkedPixels(page: Page, box: Box): Promise<number> {
  const shot = await page.screenshot();
  return page.evaluate(
    async ({ src, box }) => {
      const im = await new Promise<HTMLImageElement>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.src = src;
      });
      const c = document.createElement("canvas");
      c.width = im.width;
      c.height = im.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(im, 0, 0);
      const s = im.width / innerWidth;
      const x0 = Math.max(0, Math.floor(box.left * s));
      const y0 = Math.max(0, Math.floor(box.top * s));
      const w = Math.max(1, Math.min(c.width - x0, Math.floor((box.right - box.left) * s)));
      const h = Math.max(1, Math.min(c.height - y0, Math.floor((box.bottom - box.top) * s)));
      const d = ctx.getImageData(x0, y0, w, h).data;
      // Page ground #eef0f6 — „Tinte" = deutlich blauer/dunkler als der Grund.
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (245 - d[i] > 30 && d[i + 2] - d[i] > 20) n++;
      }
      return n;
    },
    { src: `data:image/png;base64,${shot.toString("base64")}`, box }
  );
}
