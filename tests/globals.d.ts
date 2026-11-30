export {};

declare global {
  interface Window {
    __motifFrames?: Record<string, { frames: number; particles: number }>;
    __motifOpacity?: number;
    __motifMode?: string;
    __homeProgress?: number;
    __homeAnchors?: { anchors: number[]; media: Record<string, number>; measured: boolean };
    __setMotifPointsVisible?: (visible: boolean) => void;
    __setMotifFieldVisible?: (visible: boolean) => void;
    __disableGlass?: boolean;
    __motifContentRects?: () => { left: number; right: number; top: number; bottom: number }[];
    __penLine?: { drawn: number; strokeWidth: number; morph: number; glow: number; nodes?: number[] };
    __motifRenderer?: string;
    __laptop?: { open: number; frames: number };
    __cover?: { mode: string; reveal: number; frames: number; running: boolean };
    __motifWave?: { count: number; to: string };
    __motifRendered?: { ids: string[]; stages: Float32Array[] };
  }
}
