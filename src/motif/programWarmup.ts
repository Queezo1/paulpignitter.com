import * as THREE from "three";
import { whenScrollQuiet } from "../lib/scrollQuiet";

/**
 * Paralleles Vorab-Kompilieren aller Shader-Programme des Motivs
 * (Iteration 4, QA-Befund F-15).
 *
 * Gemessen: der erste Motiv-Frame blockierte den Main-Thread 433–494 ms, davon
 * ~370 ms in three.js' `checkShaderErrors`/`getUniforms` — also im WARTEN auf
 * synchron gelinkte Programme (Simulation, Partikel, Bloom-Kette, Tinten-Pass).
 * Wer in diesem Moment zu scrollen begann, sah einen Hänger von 550–600 ms.
 *
 * Lösung: bevor der erste Frame gezeichnet wird, werden alle Programme über
 * `renderer.compileAsync` angestoßen. Mit `KHR_parallel_shader_compile`
 * kompiliert der GPU-Prozess sie im Hintergrund, three fragt nur den
 * nicht-blockierenden Fertig-Status ab. Erst danach läuft der Frameloop an —
 * bis dahin trägt das Brücken-Poster (Initial-Render-Pflicht bleibt erfüllt).
 *
 * three bildet den Programm-Schlüssel u. a. daraus, ob in ein Render-Target
 * oder auf den Bildschirm gezeichnet wird (Tone-Mapping, Ausgabefarbraum).
 * Jede Gruppe nennt deshalb das Ziel, in das ihre Materialien später wirklich
 * zeichnen — sonst kompilierte die Aufwärmung ein anderes Programm als der
 * erste echte Frame braucht.
 */
export type WarmupGroup = {
  materials: THREE.Material[];
  /** `null` = Bildschirm; sonst irgendein Render-Target desselben Wegs. */
  target: THREE.WebGLRenderTarget | null;
};

type Provider = () => WarmupGroup[];

const providers = new Set<Provider>();
let sceneTargetProvider: (() => THREE.WebGLRenderTarget | null) | null = null;

/** Meldet Materialien zum Vorab-Kompilieren an; Rückgabe meldet ab. */
export function registerWarmup(provider: Provider): () => void {
  providers.add(provider);
  return () => {
    providers.delete(provider);
  };
}

/** Wohin die Szene selbst zeichnet (Composer-Target oder Bildschirm). */
export function registerSceneTarget(provider: () => THREE.WebGLRenderTarget | null): () => void {
  sceneTargetProvider = provider;
  return () => {
    if (sceneTargetProvider === provider) sceneTargetProvider = null;
  };
}

/** Sammelt die Materialien eines Postprocessing-Passes (eigene Felder + Vollbild-Quad). */
export function passMaterials(pass: object): THREE.Material[] {
  const found = new Set<THREE.Material>();
  const take = (value: unknown) => {
    if (value instanceof THREE.Material) found.add(value);
    else if (Array.isArray(value)) value.forEach((v) => v instanceof THREE.Material && found.add(v));
  };
  for (const value of Object.values(pass)) take(value);
  const quad = (pass as { fsQuad?: { material?: unknown } }).fsQuad;
  if (quad) take(quad.material);
  return [...found];
}

/** Wartet bis nach dem nächsten gezeichneten Frame. */
const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => window.setTimeout(resolve, 0)));

/**
 * GESTAFFELT, nicht alles auf einmal (Iteration 4, Messung): alle ~15
 * Programme gleichzeitig angestoßen hielten den GPU-Prozess ~650 ms beschäftigt
 * — der Main-Thread war frei, aber der Compositor bekam in dieser Zeit keinen
 * Frame (LoAF ohne Skript-Anteil). Einzeln, mit einem gezeichneten Frame
 * dazwischen, kostet jedes Programm nur seinen eigenen Frame.
 */
export async function warmupPrograms(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  isCancelled: () => boolean = () => false
): Promise<void> {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const holder = new THREE.Scene();
  const compileOne = async (object: THREE.Object3D, target: THREE.WebGLRenderTarget | null, lights: THREE.Scene) => {
    // Jedes Programm belegt den GPU-Prozess einen Frame lang — nie mitten im Scroll.
    await whenScrollQuiet();
    const startedAt = performance.now();
    const previous = gl.getRenderTarget();
    let pending: Promise<unknown>;
    try {
      gl.setRenderTarget(target);
      pending = gl.compileAsync(object, camera, lights);
    } finally {
      gl.setRenderTarget(previous);
    }
    await pending;
    // Nur warten, wenn das Programm im selben Frame fertig wurde — die
    // Fertig-Abfrage (10-ms-Takt) verteilt die Übersetzungen sonst schon.
    if (performance.now() - startedAt < 8) await nextFrame();
  };
  try {
    const seen = new Set<THREE.Material>();
    for (const provider of [...providers]) {
      for (const group of provider()) {
        for (const material of group.materials) {
          if (isCancelled()) return;
          if (seen.has(material)) continue;
          seen.add(material);
          const mesh = new THREE.Mesh(geometry, material);
          holder.add(mesh);
          await compileOne(mesh, group.target, holder);
          holder.remove(mesh);
        }
      }
    }
    /*
     * Die Szene selbst (Partikel, Lichtfläche) in EINEM Aufruf. Voraussetzung:
     * stabile Uniform-Objekte der Materialien (GPGPUMotifParticles) — sonst
     * lädt three nach dem Vorab-Kompilieren ein veraltetes Uniform-Objekt
     * hoch (gemessen: Zahn als Punkt in Bildmitte). Das Partikelprogramm ist
     * das teuerste der Kette (erster Frame ohne Aufwärmung bis 683 ms).
     */
    if (isCancelled()) return;
    await compileOne(scene, sceneTargetProvider?.() ?? null, scene);
  } finally {
    holder.clear();
    geometry.dispose();
  }
}
