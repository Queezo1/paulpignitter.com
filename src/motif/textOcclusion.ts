import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MASK_PAD, collectContentElements, textRect } from "./projection";
import { REVEAL_SETTLED_EVENT } from "../lib/revealSystem";

/**
 * TEXTMASKE FÜR DIE PARTIKEL — die Kollisionsgarantie über den ganzen
 * Scrollbereich.
 *
 * Die gemessene Geometrie (`layoutMotif.ts`) hält die Formation um den Text
 * herum. Sie ist aber an ENDLICH VIELEN Stellen der Scrollstrecke bereinigt:
 * an den fünf Stage-Ankern und an drei Stützstellen je Übergang. Dazwischen
 * bewegen sich Formation und Text gleichzeitig, und dort galt die Regel nicht.
 * Ein Sweep über die ganze Startseite fand bis zu 7.033 Motivpixel über
 * Fliesstext — an den Ankern dagegen null, was genau zeigt, dass nur die
 * geprüften Stellen sauber waren.
 *
 * Mehr Stützstellen lösen das nicht: eine kubische Kurve hat je Partikel zwei
 * freie Kontrollpunkte und kann nicht beliebig viele Bedingungen zugleich
 * erfüllen. Die Maske löst es dagegen vollständig — was über Text läge, wird
 * nicht gezeichnet, in jedem Zwischenzustand.
 *
 * ── DIE MASKE STEHT IN DOKUMENT-KOORDINATEN ──────────────────────────────
 *
 * Die erste Fassung rasterte sie pro Frame neu in Bildschirmkoordinaten und
 * lud dabei eine 256 × 256 grosse RGBA-Textur in JEDEM Frame hoch. Jetzt deckt
 * die Textur ein BAND des Dokuments ab, und der Shader rechnet seine
 * Bildschirmposition über die aktuelle Scrollposition in Dokumentkoordinaten
 * um. Beim Scrollen ändert sich damit nur noch ein Uniform-Vektor; neu
 * gerastert wird ausschliesslich, wenn sich das Layout ändert oder der Blick
 * das Band verlässt — etwa viermal über die ganze Startseite statt
 * tausendfach. Ein Kanal statt vier halbiert die Datenmenge zusätzlich.
 *
 * ZUR EHRLICHKEIT, weil die Vermutung naheliegt und falsch war: dieser Umbau
 * ist KEINE Behebung der langen Frames im ersten Scroll-Durchgang. Eine erste
 * Einzelmessung legte das nahe (ohne Maske 0 Frames über 100 ms, mit ihr 2).
 * Über je fünf Kaltläufe gemessen ist der Unterschied verschwunden — mit Maske
 * 1 bis 2 solcher Frames, ohne Maske ebenfalls 1 bis 2. Die Einzelmessung war
 * ein Ausreisser. Der Umbau bleibt, weil er unabhängig davon der sparsamere
 * Weg ist; die langen Frames haben eine andere Ursache (siehe den
 * Scroll-Jank-Test in `runtime.spec.ts`).
 */

/**
 * Auflösung der Maske. Die Breite deckt das Fenster ab, die Höhe das Band.
 * Gerundet wird nach AUSSEN — die maskierte Fläche ist nie kleiner als die
 * Textfläche.
 */
const GRID_W = 256;
const GRID_H = 512;

/** Höhe des abgedeckten Bands in Vielfachen der Fensterhöhe. */
const BAND_FACTOR = 3;

/** Breite des weichen Saums vor dem harten Maskenkern, in px. */
const FEATHER_PX = 28;

interface DocBox {
  left: number;
  right: number;
  topDoc: number;
  bottomDoc: number;
}

export interface OcclusionBand {
  /** Oberkante des Bands in Dokument-px. */
  top: number;
  /** Höhe des Bands in px. */
  height: number;
  /** Fensterhöhe in px. */
  viewportH: number;
  /** Aktuelle Scrollposition in px. */
  scrollY: number;
}

export interface TextOcclusion {
  texture: THREE.DataTexture;
  /** Lage des Bands — wird vom Shader pro Frame als Uniform gelesen. */
  bandRef: { current: OcclusionBand };
  /** Pro Frame aufzurufen: aktualisiert die Lage, rastert nur wenn nötig. */
  update: () => void;
}

export function useTextOcclusion(enabled: boolean): TextOcclusion | null {
  const boxesRef = useRef<DocBox[]>([]);
  const needsMeasureRef = useRef(true);
  const needsBakeRef = useRef(true);
  const bandRef = useRef<OcclusionBand>({ top: 0, height: 1, viewportH: 1, scrollY: 0 });

  const occlusion = useMemo(() => {
    if (!enabled) return null;
    // Ein Kanal genügt: die Maske ist eine Ja/Nein-Aussage.
    const data = new Uint8Array(GRID_W * GRID_H);
    const texture = new THREE.DataTexture(data, GRID_W, GRID_H, THREE.RedFormat);
    // Linear gefiltert: die Maske hat seit Iteration 2 einen weichen Saum
    // (siehe `bake`), der Shader liest Zwischenwerte als Ausblend-Faktor.
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return { texture, data };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const invalidate = () => {
      needsMeasureRef.current = true;
      needsBakeRef.current = true;
    };
    window.addEventListener("resize", invalidate);
    // Text-Reveals (Iteration 6) verschieben Textflächen um ihren Hub — nach
    // dem Ausklingen neu messen, sonst stünde die Maske um den Hub versetzt.
    window.addEventListener(REVEAL_SETTLED_EVENT, invalidate);

    /*
     * DIESELBEN AUSLÖSER WIE DIE HAARLINIE — und warum das hier noch
     * wichtiger ist.
     *
     * Diese Maske trägt nach `CONCEPT.md` 5.3a die Kollisionsgarantie „in
     * jedem Zwischenzustand und an jeder Scrollposition". Sie kannte
     * trotzdem nur zwei Auslöser: `resize` und DOM-Mutationen. Genau die
     * beiden, die `SETUP_LOG` 6k für die HAARLINIE als unzureichend
     * beschrieben hat — dort wurde nachgebessert, hier nicht. Die
     * Härtung hat die Maske bekommen, die die Garantie nicht trägt
     * (Prüfbefund N51).
     *
     * Der Fall, an dem es aufgefallen ist, ist der Normalfall eines
     * Erstbesuchs: die Schrift ist mit `font-display: swap` eingebunden und
     * trifft bei kaltem Cache erst nach dem ersten Bild ein. Die Geometrie
     * wird daraufhin neu gemessen (`useHomeMotif` hängt an
     * `document.fonts.ready`), die Textkästen verschieben sich um bis zu
     * 392 px Dokumenthöhe — und die Maske zeigte weiter auf die alten.
     * Gemessen auf 390 × 844 unmittelbar nach einer Scrollbewegung:
     * **420 bis 496 Motivpixel über Fliesstext**, grösster Farbabstand 484,
     * also voll deckende Partikel; vor dem Schriftwechsel an denselben
     * Stellen 0.
     */
    let ruheTimer: number | null = null;
    const nachRuhe = () => {
      if (ruheTimer !== null) window.clearTimeout(ruheTimer);
      ruheTimer = window.setTimeout(invalidate, 180);
    };
    window.addEventListener("scroll", nachRuhe, { passive: true });
    let abgebrochen = false;
    document.fonts?.ready.then(() => {
      if (!abgebrochen) invalidate();
    });

    /*
     * Der Beobachter muss die eigenen Nebenwirkungen ausblenden. Motiv und
     * Haarlinie schreiben selbst in den Body-Teilbaum; ohne diese Prüfung
     * meldete er diese Änderungen zurück, und die Seite würde in jedem Frame
     * neu vermessen.
     */
    const observer = new MutationObserver((records) => {
      for (const rec of records) {
        const node = rec.target;
        const el = node.nodeType === 1 ? (node as Element) : (node.parentElement ?? null);
        if (el?.closest("[data-motif-layer]")) continue;
        invalidate();
        return;
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      window.removeEventListener("resize", invalidate);
      window.removeEventListener(REVEAL_SETTLED_EVENT, invalidate);
      window.removeEventListener("scroll", nachRuhe);
      if (ruheTimer !== null) window.clearTimeout(ruheTimer);
      abgebrochen = true;
      observer.disconnect();
    };
  }, [enabled]);

  // Textur beim Abbau freigeben (CLAUDE.md 2c — kein "fire and forget").
  useEffect(() => {
    const texture = occlusion?.texture;
    return () => {
      texture?.dispose();
    };
  }, [occlusion]);

  return useMemo(() => {
    if (!occlusion) return null;
    const { texture, data } = occlusion;

    const measure = () => {
      const scrollY = window.scrollY;
      const next: DocBox[] = [];
      for (const el of collectContentElements(document.body)) {
        if (el.closest("nav.navbar")) continue;
        if (el.classList.contains("skip-link")) continue;
        const r = textRect(el);
        if (r.width <= 0 || r.height <= 0) continue;
        next.push({
          left: r.left - MASK_PAD,
          right: r.right + MASK_PAD,
          topDoc: r.top + scrollY - MASK_PAD,
          bottomDoc: r.bottom + scrollY + MASK_PAD,
        });
      }
      boxesRef.current = next;
      vermesseneSignatur = `${window.innerWidth}x${window.innerHeight}x${document.documentElement.scrollHeight}`;
      needsMeasureRef.current = false;
    };

    const bake = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const height = vh * BAND_FACTOR;
      // Das Band um den aktuellen Ausschnitt zentrieren.
      const top = window.scrollY - vh;
      data.fill(0);

      /*
       * WEICHER SAUM (Iteration 2, Auftraggeber-Feedback „Partikel manchmal
       * abgeschnitten"): Der KERN (Textfläche + MASK_PAD) bleibt 255 — dort
       * wird nie gezeichnet, die Kollisionsregel gilt unverändert. Davor liegt
       * ein Saum von FEATHER_PX, in dem der Wert linear auf 0 fällt; der
       * Shader blendet Partikel dort aus, statt sie an einer harten
       * Rechteckkante abzuschneiden.
       */
      const cellW = vw / GRID_W;
      const cellH = height / GRID_H;
      for (const b of boxesRef.current) {
        const ox0 = b.left - FEATHER_PX;
        const ox1 = b.right + FEATHER_PX;
        const oy0 = b.topDoc - FEATHER_PX;
        const oy1 = b.bottomDoc + FEATHER_PX;
        if (oy1 <= top || oy0 >= top + height) continue;
        if (ox1 <= 0 || ox0 >= vw) continue;

        const cx0 = Math.max(0, Math.floor(ox0 / cellW));
        const cx1 = Math.min(GRID_W - 1, Math.ceil(ox1 / cellW));
        const cy0 = Math.max(0, Math.floor((oy0 - top) / cellH));
        const cy1 = Math.min(GRID_H - 1, Math.ceil((oy1 - top) / cellH));
        if (cx1 < cx0 || cy1 < cy0) continue;

        for (let cy = cy0; cy <= cy1; cy++) {
          const row = cy * GRID_W;
          // Zellmitte in Dokument-px; der Kern wird nach AUSSEN gerundet
          // (Zelle berührt den Kern → voll 255), nie nach innen.
          const y0c = top + cy * cellH;
          const y1c = y0c + cellH;
          const dy = y1c < b.topDoc ? b.topDoc - y1c : y0c > b.bottomDoc ? y0c - b.bottomDoc : 0;
          for (let cx = cx0; cx <= cx1; cx++) {
            const x0c = cx * cellW;
            const x1c = x0c + cellW;
            const dx = x1c < b.left ? b.left - x1c : x0c > b.right ? x0c - b.right : 0;
            const d = Math.hypot(dx, dy);
            const v = d <= 0 ? 255 : Math.max(0, Math.round(255 * (1 - d / FEATHER_PX)) - 12);
            if (v > data[row + cx]) data[row + cx] = v;
          }
        }
      }

      bandRef.current.top = top;
      bandRef.current.height = height;
      texture.needsUpdate = true;
      needsBakeRef.current = false;
    };

    /**
     * Billige Layout-Signatur, jeden Frame geprüft.
     *
     * Ein Schriftwechsel, ein nachgeladenes Bild oder eine erscheinende
     * Bildlaufleiste verschieben Textkästen, ohne ein Kindelement zu ändern
     * und ohne ein `resize` auszulösen. Die Dokumenthöhe ändert sich dabei
     * fast immer — im gemessenen Fall um 392 px.
     */
    let vermesseneSignatur = "";
    const signatur = () =>
      `${window.innerWidth}x${window.innerHeight}x${document.documentElement.scrollHeight}`;

    const update = () => {
      const vh = window.innerHeight;
      const scrollY = window.scrollY;
      bandRef.current.viewportH = vh;
      bandRef.current.scrollY = scrollY;

      if (signatur() !== vermesseneSignatur) {
        needsMeasureRef.current = true;
        needsBakeRef.current = true;
      }

      if (needsMeasureRef.current) {
        measure();
        needsBakeRef.current = true;
      }
      /*
       * Neu rastern nur, wenn der Ausschnitt das mittlere Drittel des Bands
       * verlässt. Beim Scrollen bleibt damit pro Frame genau eine
       * Uniform-Zuweisung übrig.
       */
      const band = bandRef.current;
      const margin = vh * 0.5;
      if (
        needsBakeRef.current ||
        scrollY < band.top + margin ||
        scrollY + vh > band.top + band.height - margin ||
        Math.abs(band.height - vh * BAND_FACTOR) > 1
      ) {
        bake();
      }
    };

    return { texture, bandRef, update };
  }, [occlusion]);
}
