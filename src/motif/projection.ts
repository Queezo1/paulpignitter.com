/**
 * projection.ts — die projektunabhängigen Grundlagen des Motivs.
 *
 * In einem früheren Hub-Projekt standen diese Funktionen in einem 3.000-Zeilen-Modul,
 * das zugleich die komplette, projektspezifische Layout-Geometrie trug. Hier
 * sind sie getrennt: dieses Modul kennt keine einzige Sektion der Seite, nur
 * Kamera, Pixel↔Welt-Umrechnung und die Erfassung von Textflächen.
 *
 * WICHTIG: Dieses Modul importiert KEIN three. Es wird auch von DOM-Bauteilen
 * (Linie, Slots) benutzt, und ein three-Import hier zöge Three.js in das
 * initiale Bundle jeder Route (CLAUDE.md Abschnitt 3).
 */

/** Kanonische Motiv-Kamera. Alle Pixel↔Welt-Umrechnungen gehen davon aus. */
export const MOTIF_CAMERA = { z: 8, fov: 45 } as const;

export interface Viewport {
  width: number;
  height: number;
}

export interface Pt {
  x: number;
  y: number;
  /** Tiefe in Weltkoordinaten (positiv = näher zur Kamera). */
  z: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Ausdehnung eines Partikels um seinen Mittelpunkt plus Kantenglättung.
 * Die Textmaske wird um diesen Betrag nach aussen erweitert.
 */
export const SPRITE_PAD = 5;
export const MASK_PAD = SPRITE_PAD + 4;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Deterministischer Hash 0..1 aus einem Index — gleiche Tiefe je Partikel über alle Stages. */
export function hash01(i: number): number {
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453123;
  return s - Math.floor(s);
}

function visibleHeightAt(depth: number): number {
  const distance = MOTIF_CAMERA.z - depth;
  return 2 * Math.tan(((MOTIF_CAMERA.fov / 2) * Math.PI) / 180) * distance;
}

/** Weltkoordinaten pro Viewport-Pixel auf der Motiv-Ebene (z = 0). */
export function worldPerPixel(vp: Viewport): number {
  return visibleHeightAt(0) / vp.height;
}

/**
 * Viewport-Pixel → Welt, perspektivisch kompensiert: der Punkt landet trotz
 * Tiefenversatz exakt auf dem übergebenen Pixel. Damit bleibt die
 * Bildschirmposition — und die Kollisionsfreiheit — unabhängig von der
 * Tiefenstaffelung.
 */
export function projectPxToWorld(
  px: number,
  py: number,
  vp: Viewport,
  depth: number
): [number, number, number] {
  const h = visibleHeightAt(depth);
  const w = h * (vp.width / vp.height);
  return [(px / vp.width - 0.5) * w, -(py / vp.height - 0.5) * h, depth];
}

/**
 * Pixelpositionen (mit eigener Tiefe je Punkt) → interleaved xyz.
 * `depthScale` begrenzt die Tiefe auf die Amplitude, mit der der Shader die
 * Größenstaffelung ableitet.
 */
export function pixelsToWorld(pts: Pt[], vp: Viewport, depthScale: number): Float32Array {
  const out = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i++) {
    const [x, y, z] = projectPxToWorld(pts[i].x, pts[i].y, vp, clamp(pts[i].z, -1, 1) * depthScale * 0.5);
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

/**
 * Roher Scroll-Fortschritt → gleichverteilter Stage-Raum (0..1 über
 * `anchors.length - 1` Segmente). Die Stages hängen an echtem Content und
 * liegen deshalb nicht gleichmässig auf der Scrollstrecke.
 */
export function remapStageProgress(raw: number, anchors: number[]): number {
  const n = anchors.length;
  if (n < 2) return 0;
  const p = clamp(raw, 0, 1);
  if (p <= anchors[0]) return 0;
  if (p >= anchors[n - 1]) return 1;
  for (let i = 0; i < n - 1; i++) {
    if (p >= anchors[i] && p <= anchors[i + 1]) {
      const span = anchors[i + 1] - anchors[i] || 1;
      return (i + (p - anchors[i]) / span) / (n - 1);
    }
  }
  return 1;
}

// ---------------------------------------------------------------------------
// Textflächen — die EINE Definition, gegen die durchgesetzt UND geprüft wird
// ---------------------------------------------------------------------------

let sharedRange: Range | null = null;

/**
 * Fläche der tatsächlichen Zeilenkästen eines Elements (per `Range`), nicht
 * seiner Box mit Innenabstand. Bei ersetzten Elementen (Formularfelder) ist
 * die Elementbox die richtige Antwort.
 */
export function textRect(el: Element): DOMRect {
  /*
   * Text-Reveals (Iteration 6) verschieben Text vorübergehend. Die Maske
   * muss den GANZEN Weg bis zur Endlage decken, sonst steht sie nach einer
   * Messung mitten im Auftritt um den Rest-Hub zu tief (Sweep: 8 Motivpixel
   * auf einer Überschrift bei y = 405).
   * - Wörter (`.w__i`): ihre Maske `.w` ist die Endlage und beschneidet
   *   alles Sichtbare — deren Box genügt.
   * - Blöcke (`data-rv="up"`): aktuelle Lage vereinigt mit der Endlage
   *   (aktueller Hub abgezogen).
   */
  const word = el.closest(".w__i")?.parentElement;
  if (word) return word.getBoundingClientRect();
  const r = rawTextRect(el);
  const host = el.closest('[data-rv="up"]');
  if (!host) return r;
  const m = getComputedStyle(host).transform;
  const dy = m && m !== "none" ? new DOMMatrixReadOnly(m).m42 : 0;
  if (!dy) return r;
  const top = Math.min(r.top, r.top - dy);
  const bottom = Math.max(r.bottom, r.bottom - dy);
  return new DOMRect(r.left, top, r.width, bottom - top);
}

function rawTextRect(el: Element): DOMRect {
  if (!sharedRange) sharedRange = document.createRange();
  try {
    sharedRange.selectNodeContents(el);
    const r = sharedRange.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  } catch {
    /* exotische Knoten — dann die Elementbox */
  }
  return el.getBoundingClientRect();
}

/**
 * Alle Elemente mit eigenem, nicht leerem Textknoten (plus Formularfelder),
 * ausserhalb der Motiv-Ebenen. Deckungsgleiche Inline-Kinder werden entfernt.
 */
export function collectContentElements(root: ParentNode): Element[] {
  const out: Element[] = [];
  for (const el of Array.from(root.querySelectorAll("*"))) {
    if (el.closest("[data-motif-layer]")) continue;
    if (el.closest("[aria-hidden='true']")) continue;
    const isField = el.matches("input, textarea, select");
    let hasOwnText = isField;
    if (!hasOwnText) {
      for (const node of Array.from(el.childNodes)) {
        if (node.nodeType === 3 && (node.textContent ?? "").trim() !== "") {
          hasOwnText = true;
          break;
        }
      }
    }
    if (!hasOwnText) continue;
    const r = textRect(el);
    if (r.width <= 0 || r.height <= 0) continue;
    out.push(el);
  }
  const found = new Set(out);
  return out.filter((el) => {
    const r = textRect(el);
    for (let a = el.parentElement; a; a = a.parentElement) {
      if (!found.has(a)) continue;
      const p = textRect(a);
      if (r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Brücke zur QA: exakt die Hindernis-Definition, die auch die Textmaske
 * benutzt — die Tests lesen sie hier ab, statt eine zweite Kopie zu pflegen.
 */
export function motifContentRects(): Rect[] {
  return collectContentElements(document.body)
    .filter((el) => !el.closest("nav.navbar") && !el.classList.contains("skip-link"))
    .map((el) => {
      const r = textRect(el);
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
}

/** Unterkante der Sticky-Navbar in Viewport-Pixeln (Maskenzone des Layers). */
export function navbarBottomPx(): number {
  const nav = document.querySelector("nav.navbar");
  if (!nav) return 0;
  return Math.max(0, nav.getBoundingClientRect().bottom);
}
