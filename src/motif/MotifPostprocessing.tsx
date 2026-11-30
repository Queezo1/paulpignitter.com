import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer, RenderPass, ShaderPass, UnrealBloomPass } from "three-stdlib";
import { passMaterials, registerSceneTarget, registerWarmup } from "./programWarmup";

/**
 * MotifPostprocessing — Bloom-Pass über EffectComposer.
 *
 * ÜBERNAHME-VERMERK (2026-09-06): Diese Kette stammt aus
 * einem früheren Hub-Projekt und wird hier unverändert
 * weiterverwendet, weil ihr Aufbau (Dichtekarte -> Bloom -> Farb-Übertrag als
 * Deckkraft) für BEIDE Grundfälle richtig ist. Der lange Abschnitt weiter
 * unten erklärt den schwierigeren Fall (dunkle Tinte auf hellem Papier).
 * Winter ist der einfachere: goldene Partikel auf sehr dunklem Grund. Additiv
 * in ein Render-Target zu zeichnen und die aufsummierte Dichte anschliessend
 * als Deckkraft des Goldtons auszugeben, ergibt hier genau das gewünschte
 * Bild — dichte Stellen leuchten satt, der Bloom liest sich als weiches
 * Glimmen in der Dunkelheit. `inkColor` wird entsprechend auf die
 * Akzentfarbe gesetzt (siehe MotifScene.tsx).
 *
 * Umsetzung von CONCEPT.md Abschnitt 5, Punkt 3 ("Bloom/Glow-Postprocessing
 * PFLICHT — fehlt aktuell komplett") und lusion-shader-notes.md
 * ("Postprocessing-Passes nur EINMAL pro Frame kombinieren, EffectComposer
 * mit gebündelten Passes").
 *
 * ===========================================================================
 * WARUM DIESE KETTE SO AUSSIEHT — der Konflikt und seine Auflösung
 * ===========================================================================
 * Bloom und additives Blending (Punkt 4) sind Techniken für HELLE Elemente
 * auf DUNKLEM Grund. Das Ursprungsprojekt hatte das Gegenteil: eine dunkle
 * Akzentfarbe (#7a2e3a) auf cremeweissem Papier (#fbf7f1). Naiv umgesetzt
 * heben sich beide Anforderungen gegenseitig auf:
 *
 *   - Additiv direkt gegen die Seite gemischt macht dunkle Partikel HELLER,
 *     also auf cremefarbenem Grund unsichtbar.
 *   - Bloom greift über einen Luminanz-Schwellwert. Dunkle Partikel auf
 *     hellem Grund haben zu wenig Luminanz, um überhaupt zu glimmen.
 *
 * Auflösung: Die Partikel werden NICHT direkt gegen die Seite gemischt,
 * sondern zunächst WEISS und ADDITIV in ein Render-Target gezeichnet. Dort
 * ist der Hintergrund schwarz/transparent — additives Blending ist damit
 * genau richtig und ergibt eine echte Dichtekarte: wo sich viele Partikel
 * überlagern, wird der Wert höher. Auf dieser Dichtekarte arbeitet der
 * Bloom-Pass wie vorgesehen und weitet die Dichte weich auf.
 *
 * Der abschliessende `inkPass` überträgt das Ergebnis zurück in die
 * Papier-Ästhetik: Die aufsummierte Dichte wird zur DECKKRAFT der
 * Akzentfarbe. Dichte Stellen erscheinen dadurch satter und dunkler, der
 * Bloom liest sich als weiches Ausblühen der Tinte ins Papier.
 *
 * Ergebnis: alle vier Konzeptpunkte sind erfüllt (echter EffectComposer,
 * echtes additives Blending, sichtbare Verdichtung an den Ruhepunkten,
 * Glow) — ohne die Farbpalette aus CONCEPT.md Abschnitt 3 anzutasten.
 * ===========================================================================
 */

/** Überträgt die Dichtekarte des Composers als Deckkraft der Akzentfarbe. */
const inkShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uInk: { value: new THREE.Color("#7a2e3a") },
    uOpacity: { value: 1 },
    uGamma: { value: 1.9 },
    uInk2: { value: new THREE.Color("#0e1016") },
    uWave: { value: new THREE.Vector4(0.5, 0.5, 0, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uInk;
    uniform float uOpacity;
    uniform float uGamma;
    uniform vec3 uInk2;
    // xy = centre (uv), z = radius (in viewport heights), w = aspect ratio
    uniform vec4 uWave;
    varying vec2 vUv;

    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // Dichte = Helligkeit der additiv aufsummierten Partikel.
      float density = max(max(c.r, c.g), c.b);
      // Gamma > 1 drückt die schwachen Bloom-Ausläufer zurück. Ohne das legt
      // der Bloom bei Schwellwert 0 einen flächigen Schleier über die ganze
      // Seite (im ersten Render als durchgehend rosa Hintergrund sichtbar);
      // der Glow soll ein Hof um dichte Stellen sein, kein Grundton.
      density = pow(clamp(density, 0.0, 1.0), uGamma);
      // WICHTIG: vormultipliziert ausgeben. Der WebGL-Kontext arbeitet mit
      // premultipliedAlpha — schreibt man hier RGB unvormultipliziert,
      // interpretiert der Compositor die volle Tintenfarbe auch dort, wo die
      // Deckkraft nahe null ist. Ergebnis war ein flächiger rosa Schleier
      // über der gesamten Seite statt einer Wolke auf hellem Papier.
      float alpha = density * uOpacity;
      // Colour wave (contact section): inside the expanding ring the second ink,
      // with a brighter crest travelling on its edge.
      float dist = length((vUv - uWave.xy) * vec2(uWave.w, 1.0));
      float inside = 1.0 - smoothstep(uWave.z - 0.06, uWave.z, dist);
      float crest = smoothstep(uWave.z - 0.12, uWave.z - 0.04, dist) * inside;
      // The uniforms hold linear colours, this pass writes straight to the
      // screen: convert back to sRGB, or the violet turns pure blue.
      vec3 ink = pow(mix(uInk, uInk2, inside), vec3(1.0 / 2.2));
      alpha = clamp(alpha * (1.0 + crest * 0.9), 0.0, 1.0);
      gl_FragColor = vec4(ink * alpha, alpha);
    }
  `,
};

/** One colour wave: `from` → `to`, spreading from (x, y) in uv space. Radius 0 = all `from`. */
export interface WaveState {
  from: string;
  to: string;
  x: number;
  y: number;
  radius: number;
}

export function MotifPostprocessing({
  inkColor = "#7a2e3a",
  strength = 0.55,
  radius = 0.45,
  opacity = 1,
  gamma = 1.9,
  waveRef,
}: {
  /** Colour wave state, written by the host on click (see MotifHost). */
  waveRef?: { current: WaveState };
  inkColor?: string;
  strength?: number;
  radius?: number;
  opacity?: number;
  /**
   * Gamma der Dichte → Deckkraft-Abbildung. 1,9 war für Gold auf dunklem Grund
   * abgestimmt und drückt auf hellem Porzellan die dünnen Stellen einer Form
   * praktisch auf null (erster Screenshot der Ordination: Zahn nur als grauer
   * Hauch). Auf hellem Grund deshalb niedriger.
   */
  gamma?: number;
}) {
  const { gl, scene, camera, size } = useThree();

  const composer = useMemo(() => {
    const instance = new EffectComposer(gl);

    const renderPass = new RenderPass(scene, camera);
    renderPass.clearAlpha = 0;
    instance.addPass(renderPass);

    // Ein Drittel der Auflösung: Bloom ist der mit Abstand teuerste Pass der
    // Kette (gemessen ~4,6 ms/Frame bei halber Auflösung auf einer Quadro RTX
    // 5000), und der Hof ist per Definition unscharf — höhere Auflösung wäre
    // verschenkte Füllrate (CLAUDE.md Abschnitt 3, Performance-Budget).
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(size.width / 3, 1), Math.max(size.height / 3, 1)),
      strength,
      radius,
      // Schwellwert 0: im Render-Target leuchten ausschliesslich die Partikel,
      // es gibt also nichts anderes, das ungewollt glimmen könnte. Damit ist
      // die Vorgabe "nur die Partikel, nicht die ganze Szene" strukturell
      // erfüllt statt über einen justierten Schwellwert angenähert.
      0
    );
    instance.addPass(bloom);

    const inkPass = new ShaderPass(inkShader);
    inkPass.renderToScreen = true;
    instance.addPass(inkPass);

    return instance;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Größe wird unten separat nachgeführt.
  }, [gl, scene, camera, strength, radius]);

  // Alle Pass-Programme vorab parallel kompilieren (F-15, programWarmup.ts):
  // Zwischen-Passes zeichnen in Composer-Targets, nur der letzte auf den Schirm.
  useEffect(() => {
    const offscreen = () => composer.renderTarget1;
    const unregisterScene = registerSceneTarget(offscreen);
    const unregisterPasses = registerWarmup(() => [
      ...composer.passes.map((pass) => ({
        materials: passMaterials(pass),
        target: pass.renderToScreen ? null : offscreen(),
      })),
      { materials: passMaterials(composer.copyPass), target: offscreen() },
    ]);
    return () => {
      unregisterScene();
      unregisterPasses();
    };
  }, [composer]);

  useEffect(() => {
    composer.setSize(size.width, size.height);
    composer.setPixelRatio(gl.getPixelRatio());
  }, [composer, gl, size]);

  useEffect(() => {
    const pass = composer.passes[composer.passes.length - 1] as ShaderPass;
    pass.uniforms.uInk.value = new THREE.Color(inkColor);
    pass.uniforms.uOpacity.value = opacity;
    pass.uniforms.uGamma.value = gamma;
  }, [composer, inkColor, opacity, gamma]);

  // Pflicht-Cleanup aller GPU-Ressourcen (CLAUDE.md Abschnitt 2c):
  // EffectComposer hält eigene Render-Targets, UnrealBloomPass zusätzlich
  // mehrere Mip-Level-Targets sowie eigene Materialien.
  useEffect(() => {
    return () => {
      composer.passes.forEach((pass) => {
        (pass as { dispose?: () => void }).dispose?.();
      });
      composer.dispose();
    };
  }, [composer]);

  // priority 1: R3F überlässt das Rendern damit vollständig dieser Funktion.
  // Die GPGPU-Simulation läuft auf priority 0 und damit garantiert davor.
  useFrame(() => {
    const wave = waveRef?.current;
    if (wave) {
      const pass = composer.passes[composer.passes.length - 1] as ShaderPass;
      (pass.uniforms.uInk.value as THREE.Color).set(wave.from);
      (pass.uniforms.uInk2.value as THREE.Color).set(wave.to);
      (pass.uniforms.uWave.value as THREE.Vector4).set(wave.x, wave.y, wave.radius, size.width / Math.max(size.height, 1));
    }
    composer.render();
  }, 1);

  return null;
}

/**
 * Notfall-Renderer: rendert die Szene ohne Postprocessing, falls die
 * Composer-Kette nicht aufgebaut werden konnte. Ohne ihn bliebe der Canvas
 * schwarz/leer, weil R3F das automatische Rendern abgibt, sobald irgendein
 * `useFrame` mit priority > 0 existiert.
 */
export function PlainRenderer() {
  const { gl, scene, camera } = useThree();
  const ref = useRef({ gl, scene, camera });
  ref.current = { gl, scene, camera };
  useEffect(() => registerSceneTarget(() => null), []);
  useFrame(() => {
    const { gl: renderer, scene: s, camera: c } = ref.current;
    renderer.render(s, c);
  }, 1);
  return null;
}
