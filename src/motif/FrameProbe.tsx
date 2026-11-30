import { useFrame } from "@react-three/fiber";

declare global {
  interface Window {
    /**
     * Frame-Zähler je Motiv-Modus plus Partikelzahl — bewusst auch im
     * Produktions-Build. QA-Schritt 4 (Proof of Life: „vom Motiv exponierte
     * Partikelzahl > 0") und QA-Schritt 7 (läuft der Frameloop einer
     * unsichtbaren Instanz noch?) lassen sich sonst nur am Quelltext
     * behaupten. Reine Zustandsbeschreibung dekorativer Geometrie.
     */
    __motifFrames?: Record<string, { frames: number; particles: number }>;
    /** Aktuelle Deckkraft des Partikel-Layers (EIN Wert für CSS UND Frameloop). */
    __motifOpacity?: number;
    /** Aktueller Modus: home | subpage | none. */
    __motifMode?: string;
    /** Rohfortschritt der Startseiten-Timeline. */
    __homeProgress?: number;
    /** Anker und Medienwechsel-Kurve der Startseite (QA-Schritt 13). */
    __homeAnchors?: { anchors: number[]; media: Record<string, number>; measured: boolean };
    /** QA-Schalter: nur die Partikelpunkte aus-/einblenden (Kollisionsmessung). */
    __setMotifPointsVisible?: (visible: boolean) => void;
    /** QA-Schalter: nur die Hero-Shaderfläche aus-/einblenden. */
    __setMotifFieldVisible?: (visible: boolean) => void;
    /** QA-Schalter: WebGL-Glas nicht initialisieren (Vergleichsmessung). */
    __disableGlass?: boolean;
    /** Hindernis-Rechtecke der Kollisionsregel in Viewport-px (QA-Brücke). */
    __motifContentRects?: () => { left: number; right: number; top: number; bottom: number }[];
    /** Zeichenzustand der dominanten Linie (QA-Schritt 13). */
    __penLine?: { drawn: number; strokeWidth: number; morph: number; glow: number; nodes?: number[] };
    /** WebGL-Renderer-String des Motiv-Kontexts (Schritt 0 WebGL-Bug-Protokoll). */
    __motifRenderer?: string;
    /** Colour waves triggered so far and the ink they switch to. */
    __motifWave?: { count: number; to: string };
  }
}

/**
 * Zählt die tatsächlich ausgeführten Render-Frames. Bei `frameloop="never"`
 * wird `useFrame` nicht aufgerufen — der Zähler steht, genau das misst
 * QA-Schritt 7.
 */
export function FrameProbe({ layer, particles }: { layer: string; particles: number }) {
  useFrame(() => {
    const store = (window.__motifFrames ??= {});
    const entry = (store[layer] ??= { frames: 0, particles });
    entry.frames += 1;
    entry.particles = particles;
  });
  return null;
}
