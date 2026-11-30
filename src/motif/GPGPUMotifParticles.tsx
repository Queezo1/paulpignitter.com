/**
 * GPGPUMotifParticles.tsx — aus einem früheren Hub-Projekt übernommen (dort QA-bestätigt)
 *
 * Ursprung: `skills-and-plugins/GPGPU_MOTIF_PARTICLES_EXAMPLE.tsx` (scroll-/
 * `stages`-getriebene Partikel-Motiv-Kette, Fidelity-Gate-Remediation).
 *
 * ===========================================================================
 * MERGE-VERMERK (2026-09-05) — Zusammenführung der beiden GPGPU-Referenzen
 * ===========================================================================
 * Diese Datei führt erstmals die Fähigkeiten der ZWEI bislang bewusst
 * getrennten Hub-Referenzen zusammen (CONCEPT.md Abschnitt 5, "Offen für die
 * Umsetzung", Punkt 3):
 *
 *   A) `GPGPU_MOTIF_PARTICLES_EXAMPLE.tsx` — scroll-/`stages`-getriebener
 *      Morph über mehrere benannte Zielformen, GPU-seitige Feder-
 *      Interpolation zwischen zwei benachbarten Zielpositions-Texturen.
 *      Liefert hier: Grundgerüst, Stage-Blending, Spring-Simulation.
 *
 *   B) `GPGPU_PARTICLES_EXAMPLE.tsx` — mausinteraktions-getriebenes
 *      Partikelsystem (CLAUDE.md Abschnitt 2d). Liefert hier: die Uniforms
 *      `uMouse3D`/`uMouseActive`, die Raycast-Projektion des Cursors auf die
 *      Partikelebene und das Listener-Cleanup-Muster.
 *
 * Wesentliche Abweichung von B), bewusst und begründet: B) addiert die
 * Mausabstoßung als KRAFT auf die Position (`pos += repel`). In einem
 * federgetriebenen System wie A) würde sich daraus eine Gleichgewichts-
 * auslenkung von `Kraft / uStiffness` ergeben — bei stiffness 0.12 also das
 * gut Achtfache der beabsichtigten Amplitude, und damit unkontrolliert. Hier
 * wird die Maus stattdessen auf das ZIEL angewandt (`target += evade`):
 * dadurch ist die Auslenkung hart durch `uMouseStrength` begrenzt, das
 * Ausweichen bleibt federgedämpft weich, und die pixelgenaue Kollisions-
 * garantie aus `layoutMotif.ts` bleibt kalkulierbar (die maximale Auslenkung
 * ist Teil von `HERO_CLEARANCE_PX`). Das erfüllt die Konzeptvorgabe
 * "dezente Ausweichbewegung ... keine harte Repulsion" (CONCEPT.md
 * Abschnitt 5, lusion-shader-notes.md Technik #1).
 *
 * Weiterer Zusatz gegenüber beiden Referenzen: `uAberration` — ein kurzer,
 * scroll-geschwindigkeitsgetriebener Chromatic-Aberration-Puls im Point-
 * Sprite (lusion-shader-notes.md Technik #2, CONCEPT.md Abschnitt 5). Bei
 * `uAberration == 0` ist das Ergebnis pixelidentisch mit dem ungestörten
 * Punkt — der Effekt ist also wirklich ein Puls und kein Dauerzustand.
 *
 * Die beiden Hub-Referenzdateien bleiben getrennt geführt (unterschiedliche
 * APIs, unterschiedliche Treiber); ihre Header verweisen auf diesen Merge.
 * ===========================================================================
 *
 * Performance (CLAUDE.md Abschnitt 3):
 * - DPR-Cap kommt vom Eltern-<Canvas dpr={[1,2]}>, hier nicht erneut gesetzt.
 * - `textureSize²` Partikel; 128 -> 16.384.
 * - Fortschritt kommt als REF, nicht als Prop: kein React-Rerender pro
 *   Scroll-Frame und kein quantisiertes Stage-Blending.
 * - Vollständiger Cleanup im useEffect-Return (Render-Targets, Stage-
 *   Texturen, Geometrie, Listener) — CLAUDE.md Abschnitt 2c, keine Ausnahme.
 * - Vor dem Mounten IMMER `supportsGPGPUParticles(gl)` prüfen UND
 *   `prefers-reduced-motion` respektieren (übernimmt `MotifScene`).
 */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GPUComputationRenderer } from "three-stdlib";
import { registerWarmup } from "./programWarmup";
import { MOTIF_CAMERA, remapStageProgress } from "./projection";

/** Kanonischer Kamera-Abstand — Bezugsgröße für die Punktgröße in Pixeln. */
const NOMINAL_CAMERA_Z = MOTIF_CAMERA.z;

export interface MotifStage {
  /** Eindeutiger Name der Stage. Nur für Logging/Debug. */
  id: string;
  /** Zielpositionen, xyz interleaved (Länge textureSize² * 3). */
  positions: Float32Array;
}

export interface GPGPUMotifParticlesProps {
  /** Geordnete Stage-Liste entlang der Scroll-Strecke, mind. 2 Einträge. */
  stages: MotifStage[];
  /**
   * Bézier-Kontrollpunkte je Übergang (je Länge stages.length - 1), xyz
   * interleaved wie `MotifStage.positions`.
   *
   * Ohne sie interpoliert die Simulation geradlinig zwischen zwei Stages —
   * und diese Gerade ist an keiner Stelle gegen Content-Boxen abgesichert.
   * Mit ihnen läuft jeder Partikel eine kubische Bézier durch zwei
   * kollisionsbereinigte Stützstellen (siehe
   * `layoutMotif.transitionControlPixels`).
   */
  controlPositions: { c1: Float32Array; c2: Float32Array }[];
  /**
   * Maximal zulässiger Streuradius je Partikel und Stage (Weltkoordinaten,
   * Länge = Partikelzahl), aus `layoutMotif.freeRadiiWorld`. Deckelt die
   * volumetrische Streuung ortsabhängig, damit die Wolke dick wird, wo Platz
   * ist, und schmal bleibt, wo Text daneben liegt.
   */
  stageRadii: Float32Array[];
  /** Zulässige Streuradien an den beiden Kontrollpunkten je Übergang. */
  controlRadii: { c1: Float32Array; c2: Float32Array }[];
  /**
   * ROHER Scroll-Fortschritt (0..1) aus der EINEN gemeinsamen
   * ScrollTrigger-Timeline. Als Ref, damit der Wert jeden Frame gelesen
   * werden kann, ohne einen React-Rerender auszulösen.
   */
  progressRef: { current: number };
  /**
   * Roher Fortschritt, bei dem die jeweilige Stage ausgeformt ist. Nötig,
   * weil die Stages an echtem Content verankert sind und deshalb nicht
   * gleichverteilt liegen (siehe `layoutMotif.remapStageProgress`).
   */
  anchors: number[];
  /** Normalisierter Scroll-Impuls (0..1) für den Aberrations-Puls. */
  velocityRef?: { current: number };
  /**
   * Verschiebung der gesamten Formation in Weltkoordinaten, pro Frame gelesen.
   *
   * Wird von den Unterseiten genutzt: dort ist das Ruhemotiv an einer festen
   * Stelle im DOKUMENT verankert, nicht im Viewport. Beim Scrollen wandert es
   * deshalb mit dem Text mit — nur so bleibt die Kollisionsfreiheit an JEDER
   * Scrollposition erhalten und nicht bloss an der, bei der gemessen wurde.
   */
  offsetRef?: { current: { x: number; y: number } };
  textureSize?: number;
  color?: THREE.ColorRepresentation;
  /**
   * Umrechnung Weltkoordinaten -> Viewport-Pixel (`layoutMotif.worldPerPixel`
   * invertiert). Der Vertex-Shader deckelt damit die Punktgröße am gemessenen
   * Freiraum.
   */
  worldToPx: number;
  /** Deckkraft eines EINZELNEN Partikels (die Dichte entsteht durch Überlagerung). */
  opacity?: number;
  /**
   * Zusätzlicher Deckkraft-Faktor. Wird gebraucht, wenn ohne
   * Postprocessing-Kette direkt gegen die Seite gerendert wird: dort fehlt
   * die Dichte-Aufsummierung im Render-Target, die Formation muss also aus
   * weniger Überlagerung dieselbe Präsenz erzeugen.
   */
  opacityScale?: number;
  /**
   * Blend-Modus des Partikelmaterials.
   *
   * `THREE.AdditiveBlending` ist der Zielzustand (CONCEPT.md Abschnitt 5,
   * Punkt 4) — er setzt aber voraus, dass die Partikel in ein Render-Target
   * mit dunklem Grund gezeichnet werden (Postprocessing-Kette). Wird ohne
   * diese Kette direkt gegen die cremefarbene Seite gemischt, ist additiv
   * genau falsch: helle Partikel auf hellem Grund sind unsichtbar. Deshalb
   * ist der Modus zusammen mit `color` von aussen steuerbar.
   */
  blending?: THREE.Blending;
  /** Angestrebte Wolkendicke in Weltkoordinaten (wird pro Partikel gedeckelt). */
  spread?: number;
  /** Kleinste Partikelgröße in CSS-Pixeln. */
  sizeMin?: number;
  /** Größte Partikelgröße in CSS-Pixeln (nur wo genug Freiraum ist). */
  sizeMax?: number;
  /** Amplitude der vorberechneten Tiefenstaffelung (für die Größenableitung). */
  depthAmplitude?: number;
  springStiffness?: number;
  springDamping?: number;
  jitter?: number;
  /** Maximale Maus-Ausweichung in Weltkoordinaten. */
  mouseStrength?: number;
  /** Wirkradius der Maus-Ausweichung in Weltkoordinaten. */
  mouseRadius?: number;
  /**
   * Roher Fortschritt, ab dem die Maus-Interaktion vollständig ausgeblendet
   * ist. Begrenzt sie auf den Hero (CONCEPT.md Abschnitt 5) und hält die
   * Kollisionsgarantie ab der `branch`-Stage exakt.
   */
  mouseFadeEnd?: number;
  /** Raw progress from which the cursor reaction fades back in (contact section). */
  mouseReturnStart?: number;
  /**
   * Viewport-Maske der Textflächen. Partikel, deren Bildschirmposition darin
   * liegt, werden nicht gezeichnet — Begründung im Vertex-Shader.
   */
  occlusionTexture?: THREE.DataTexture | null;
  /** Lage des Maskenbands; wird pro Frame ausgelesen, nicht als Prop erneuert. */
  occlusionBandRef?: {
    current: { top: number; height: number; viewportH: number; scrollY: number };
  } | null;
  /** Dämpfung der Feder, pro Frame gelesen (Ü4 des Storyboards). */
  dampingRef?: { current: number } | null;
  /** Streuradius, pro Frame gelesen (Streuzustand beim Routenwechsel). */
  spreadRef?: { current: number } | null;
}

const POSITION_VAR = "texturePosition";
const VELOCITY_VAR = "textureVelocity";

/**
 * Kodiert Zielpositionen in eine RGBA32F-DataTexture. Der A-Kanal trägt den
 * zulässigen Streuradius dieses Partikels in Weltkoordinaten (siehe
 * `layoutMotif.freeRadiiWorld`) — er war vorher ungenutzt.
 */
function buildStageTexture(
  positions: Float32Array,
  radii: Float32Array | undefined,
  textureSize: number
): THREE.DataTexture {
  const count = textureSize * textureSize;
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    data[i * 4 + 0] = positions[i * 3 + 0] ?? 0;
    data[i * 4 + 1] = positions[i * 3 + 1] ?? 0;
    data[i * 4 + 2] = positions[i * 3 + 2] ?? 0;
    data[i * 4 + 3] = radii?.[i] ?? 0;
  }
  const tex = new THREE.DataTexture(data, textureSize, textureSize, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return tex;
}

function buildZeroTexture(textureSize: number): THREE.DataTexture {
  const data = new Float32Array(textureSize * textureSize * 4);
  const tex = new THREE.DataTexture(data, textureSize, textureSize, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Prüft, ob das Device GPGPU-Partikel (Float-Render-Targets) unterstützt.
 * IMMER vor dem Mounten aufrufen; bei `false` (oder `prefers-reduced-motion`)
 * auf den statischen Fallback zurückfallen (CLAUDE.md Abschnitt 3).
 */
export function supportsGPGPUParticles(gl: THREE.WebGLRenderer): boolean {
  const isWebGL2 = gl.capabilities.isWebGL2;
  const hasFloatBuffer = gl.extensions.has("EXT_color_buffer_float");
  return Boolean(isWebGL2 && hasFloatBuffer);
}

// texturePosition/textureVelocity werden von GPUComputationRenderer anhand der
// Dependencies automatisch injiziert — hier NICHT erneut deklarieren.
const positionShader = /* glsl */ `
  uniform sampler2D uTargetA;
  uniform sampler2D uTargetC1;
  uniform sampler2D uTargetC2;
  uniform sampler2D uTargetB;
  uniform float uBlend;
  uniform float uStiffness;
  uniform float uDamping;
  uniform float uJitter;
  uniform float uTime;

  // --- aus GPGPU_PARTICLES_EXAMPLE.tsx übernommen (siehe Merge-Vermerk) ---
  uniform vec3 uMouse3D;
  uniform float uMouseActive;
  uniform float uMouseStrength;
  uniform float uMouseRadius;

  // Volumetrische Streuung (CONCEPT.md Abschnitt 5, Punkt 1).
  uniform float uSpread;
  // Verschiebung der ganzen Formation (Unterseiten: Scroll-Mitführung).
  uniform vec2 uOffset;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec3 hash3(vec2 p) {
    return vec3(
      hash(p + 0.11),
      hash(p + 3.71),
      hash(p + 7.13)
    );
  }

  // Billige Value-Noise mit trilinearer Glättung — reicht, damit der
  // Streuradius langsam "atmet", statt eine starre Röhre zu bilden.
  float valueNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash(i.xy + i.z * 57.0);
    float n100 = hash(i.xy + vec2(1.0, 0.0) + i.z * 57.0);
    float n010 = hash(i.xy + vec2(0.0, 1.0) + i.z * 57.0);
    float n110 = hash(i.xy + vec2(1.0, 1.0) + i.z * 57.0);
    float n001 = hash(i.xy + (i.z + 1.0) * 57.0);
    float n101 = hash(i.xy + vec2(1.0, 0.0) + (i.z + 1.0) * 57.0);
    float n011 = hash(i.xy + vec2(0.0, 1.0) + (i.z + 1.0) * 57.0);
    float n111 = hash(i.xy + vec2(1.0, 1.0) + (i.z + 1.0) * 57.0);
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;

    vec4 pos = texture2D(texturePosition, uv);
    vec4 vel = texture2D(textureVelocity, uv);

    // A-Kanal der Zieltexturen trägt den zulässigen Streuradius.
    vec4 rawA = texture2D(uTargetA, uv);
    vec4 rawC1 = texture2D(uTargetC1, uv);
    vec4 rawC2 = texture2D(uTargetC2, uv);
    vec4 rawB = texture2D(uTargetB, uv);
    vec3 targetA = rawA.xyz;
    vec3 targetB = rawB.xyz;
    // KUBISCHE Bézier A -> C1 -> C2 -> B statt Geraden- oder quadratischer
    // Interpolation. C1/C2 sind so berechnet, dass die Kurve exakt durch zwei
    // kollisionsbereinigte Stützstellen läuft (layoutMotif.
    // transitionControlPixels). Gegenüber der quadratischen Fassung mit nur
    // EINEM herausgeschobenen Mittelpunkt entfällt damit der Knick, der sich
    // zusammen mit der volumetrischen Streuung als pfeilartige Form quer über
    // den Fließtext zeigte. Bei uBlend 0 bzw. 1 ist das Ergebnis exakt
    // targetA bzw. targetB — die ausgeformten Stages bleiben unverändert.
    float t = uBlend;
    float mt = 1.0 - t;
    vec3 target = mt * mt * mt * targetA
      + 3.0 * mt * mt * t * rawC1.xyz
      + 3.0 * mt * t * t * rawC2.xyz
      + t * t * t * targetB;

    // langsam wandernder Jitter statt statischem Offset — bricht die
    // "zu perfekte" CGI-Optik, ohne dass die Zielform instabil wirkt.
    float n = hash(uv + floor(uTime * 0.5));
    target += (n - 0.5) * uJitter;

    // Maus-Ausweichung auf das ZIEL statt als Kraft auf die Position: die
    // Auslenkung ist dadurch hart durch uMouseStrength begrenzt und bleibt
    // federgedämpft weich (siehe Merge-Vermerk im Dateikopf).
    vec2 away = target.xy - uMouse3D.xy;
    float d = length(away);
    float influence = uMouseActive * smoothstep(uMouseRadius, 0.0, d);
    target.xy += normalize(away + vec2(1e-4)) * influence * uMouseStrength;

    // --- Volumetrische, noise-modulierte Streuung -----------------------
    // Ohne sie liegen alle Partikel exakt AUF der 1D-Layout-Kurve und
    // verschmelzen aus normalem Betrachtungsabstand immer zu einem Strich,
    // egal wie viele es sind (CONCEPT.md Abschnitt 5, Punkt 1).
    //
    // Richtung: pro Partikel konstant (sonst zappelt die Wolke), nur der
    // Betrag atmet über die Zeit. Ausschliesslich in der xy-Ebene, damit die
    // perspektivische Kompensation der vorberechneten Tiefe exakt bleibt und
    // die Kollisionsgarantie nicht aufgeweicht wird.
    // Betrag: gedeckelt durch den kleinsten gemessenen Freiraum der drei
    // beteiligten Stützpunkte — konservativ, weil der Partikel auf dem Weg
    // dazwischen alle drei passiert.
    float allowed = min(min(rawA.w, rawB.w), min(rawC1.w, rawC2.w));
    vec3 rnd = hash3(uv);
    float angle = rnd.x * 6.2831853;
    vec2 dir = vec2(cos(angle), sin(angle));
    // Noise auf der WELTPOSITION, nicht auf der Partikel-UV: die UV ist das
    // Texturraster, und benachbarte Texel liegen benachbart auf der Kurve.
    // Ein Noise darüber erzeugt deshalb periodische Dichtebänder — im ersten
    // Render als regelmässige Klumpenkette entlang der Kurve sichtbar.
    // Über die Weltposition ist das Rauschen räumlich kohärent.
    // Zwei Oktaven: eine niedrige Grundfrequenz für lange, weiche
    // Schwankungen der Wolkendicke, eine höhere für Feinstruktur. Mit nur
    // einer mittleren Frequenz entstand eine auffällig regelmässige
    // "Perlenkette" entlang der Kurve, die als Muster statt als Natur las.
    float breath = 0.40
      + 0.42 * valueNoise(vec3(target.xy * 0.55, uTime * 0.10))
      + 0.18 * valueNoise(vec3(target.xy * 2.30, uTime * 0.17));
    // Wurzel-Verteilung -> Partikel füllen die Kreisfläche gleichmässig,
    // statt sich am Rand zu häufen.
    float amount = min(uSpread * sqrt(rnd.y) * breath, allowed);
    target.xy += dir * amount;

    target.xy += uOffset;

    vec3 force = (target - pos.xyz) * uStiffness;
    vel.xyz = vel.xyz * uDamping + force;
    pos.xyz += vel.xyz;

    // A-Kanal weiterreichen: der Vertex-Shader deckelt damit die Punktgröße.
    gl_FragColor = vec4(pos.xyz, allowed);
  }
`;

const velocityShader = /* glsl */ `
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    // Velocity wird bereits im Position-Pass fortgeschrieben; dieser Pass
    // hält den Wert nur (GPUComputationRenderer verlangt getrennte
    // Doppelpuffer-FBOs pro Variable).
    gl_FragColor = texture2D(textureVelocity, uv);
  }
`;

// Punktgröße: `uSize` ist die Zielgröße in CSS-Pixeln beim kanonischen
// Kamera-Abstand `uNominalZ`; die Division durch -mvPosition.z liefert die
// perspektivische Verkleinerung der tiefer liegenden Partikel.
//
// KORREKTUR gegenüber der Hub-Referenz (im ersten echten GPU-Screenshot
// aufgefallen): dort stand `gl_PointSize = uSize * (300.0 / -mvPosition.z)`.
// Bei Kamera-z 8 ergibt das den Faktor 37.5 — ein Partikel mit uSize 2.4 wurde
// also 90 px gross. 16.384 solcher Punkte verschmolzen zu deckenden Flächen,
// die trotz pixelgenau kollisionsfreier Punkt-POSITIONEN grossflächig über
// Headlines lagen. Die Kollisionsregel gilt für das, was man sieht, nicht nur
// für den Mittelpunkt eines Sprites — deshalb ist die Formel jetzt in echten
// Pixeln definiert und zusätzlich mit `uPixelRatio` auf den Framebuffer
// umgerechnet (gl_PointSize zählt Framebuffer-, nicht CSS-Pixel).
const particleVertexShader = /* glsl */ `
  uniform sampler2D texturePosition;
  uniform float uSizeMin;
  uniform float uSizeMax;
  uniform float uPixelRatio;
  uniform float uNominalZ;
  uniform float uDepthAmplitude;
  uniform float uWorldToPx;
  uniform float uSpread;
  /*
   * TEXTMASKE — die Kollisionsgarantie über den GANZEN Scrollbereich.
   *
   * Die gemessene Geometrie hält die Formation um den Text herum, aber sie
   * ist an endlich vielen Stellen der Scrollstrecke bereinigt: an den fünf
   * Stage-Ankern und an drei Stützstellen je Übergang. Zwischen diesen
   * Stellen ändern sich Formation UND Textposition gleichzeitig, und dort war
   * die Regel nicht durchgesetzt — eine Messung über die ganze Startseite fand
   * bis zu 7.033 Motivpixel über Fliesstext.
   *
   * Mehr Stützstellen lösen das nicht: eine kubische Kurve hat je Partikel
   * zwei freie Kontrollpunkte und kann nicht beliebig viele Bedingungen
   * gleichzeitig erfüllen. Die Maske löst es dagegen vollständig und ohne
   * Annahmen: ein Partikel, dessen Bildschirmposition in einer Textfläche
   * liegt, wird nicht gezeichnet — in JEDEM Zwischenzustand, bei jeder
   * Scrollposition. Dieselbe Lösung trägt seit dem letzten Durchgang die
   * morphende Haarlinie.
   */
  uniform sampler2D uOcclusion;
  uniform float uOcclusionOn;
  /**
   * x = Oberkante des Maskenbands in Dokument-px
   * y = Höhe des Bands in px
   * z = Fensterhöhe in px
   * w = aktuelle Scrollposition in px
   *
   * Die Maske steht in DOKUMENT-Koordinaten. Beim Scrollen aendert sich damit
   * nur dieser Vektor, nicht die Textur; neu gerastert wird sie erst, wenn der
   * Blick das Band verlaesst (Begruendung in textOcclusion.ts).
   */
  uniform vec4 uOcclusionBand;
  attribute vec2 reference;
  varying float vDepth;
  varying float vNarrow;
  // Ausblend-Faktor im weichen Saum der Textmaske (1 = frei, 0 = am Kern).
  varying float vFree;

  float hash12(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec4 data = texture2D(texturePosition, reference);
    vec3 pos = data.xyz;
    float allowedWorld = data.w;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);

    // Größenvarianz (CONCEPT.md Abschnitt 5, Punkt 2): zwischen uSizeMin und
    // uSizeMax, überwiegend tiefenbasiert — Partikel weiter vorn werden
    // grösser. Das erzeugt echten Tiefeneindruck statt einer Fläche aus
    // Gleichgrossem. Ein Rest Zufall verhindert, dass die Grössenverteilung
    // als Muster lesbar wird.
    float depthT = clamp(pos.z / uDepthAmplitude + 0.5, 0.0, 1.0);
    vDepth = depthT;
    // 0 = voller Streuraum vorhanden, 1 = die Formation muss hier schmal
    // bleiben (enge Lücke, z. B. zwischen zwei Leistungskarten).
    vNarrow = 1.0 - clamp(allowedWorld / max(uSpread, 1e-4), 0.0, 1.0);
    float mixT = mix(hash12(reference), depthT, 0.65);
    float sizePx = mix(uSizeMin, uSizeMax, mixT);

    // Deckelung an den gemessenen Freiraum: ein Sprite darf nicht breiter
    // werden, als neben ihm Platz ist — sonst würde ausgerechnet die
    // Größenvarianz die Kollisionsregel wieder aufweichen.
    float allowedPx = max(uSizeMin, allowedWorld * uWorldToPx * 2.0);
    sizePx = min(sizePx, allowedPx);

    gl_PointSize = sizePx * uPixelRatio * (uNominalZ / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;

    // Bildschirmposition -> Maskenkoordinate. Die Maske liegt in
    // Viewport-Koordinaten vor und wird ausserhalb pro Frame nachgeführt.
    vFree = 1.0;
    if (uOcclusionOn > 0.5 && gl_Position.w > 0.0) {
      vec2 ndc = gl_Position.xy / gl_Position.w;
      float sx = ndc.x * 0.5 + 0.5;
      // Bildschirmposition von oben, dann in Dokumentkoordinaten.
      float viewY = (1.0 - (ndc.y * 0.5 + 0.5)) * uOcclusionBand.z;
      float docY = viewY + uOcclusionBand.w;
      float sy = (docY - uOcclusionBand.x) / max(uOcclusionBand.y, 1.0);
      if (sx >= 0.0 && sx <= 1.0 && sy >= 0.0 && sy <= 1.0) {
        // Weicher Saum (Iteration 2): Werte zwischen 0 und dem Kern blenden
        // aus statt hart abzuschneiden. Ab 0.94 ist der Punkt im Kern —
        // dort wird wie bisher gar nicht gezeichnet.
        float occ = texture2D(uOcclusion, vec2(sx, sy)).r;
        vFree = 1.0 - smoothstep(0.0, 0.94, occ);
        if (occ > 0.94) {
          // Punkt vollständig unterdrücken: Grösse null UND aus dem
          // Clip-Volumen schieben, damit auch der Rasterizer nichts mehr
          // zu tun bekommt.
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      }
    }
  }
`;

// Chromatic Aberration im Point-Sprite: die drei Kanäle sampeln dieselbe
// Scheibe mit horizontalem Versatz. Bei uAberration == 0 sind r == g == b == a
// und das Ergebnis ist exakt der ungestörte Punkt (kein Dauerzustand,
// lusion-shader-notes.md Technik #2).
const particleFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAberration;
  uniform float uOpacity;
  uniform float uTransition;
  varying float vDepth;
  varying float vNarrow;
  varying float vFree;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float off = uAberration * 0.22;
    float r = smoothstep(0.5, 0.0, length(c - vec2(off, 0.0)));
    float g = smoothstep(0.5, 0.0, length(c));
    float b = smoothstep(0.5, 0.0, length(c + vec2(off, 0.0)));
    float a = max(r, max(g, b));
    if (a < 0.02) discard;
    vec3 col = uColor * (vec3(r, g, b) / a);

    // Weiter hinten liegende Partikel tragen weniger bei — zusammen mit der
    // Größenvarianz ergibt das Tiefenschichtung statt einer flachen Fläche.
    float depthFade = mix(0.45, 1.0, vDepth);

    // Deckkraft-Ausgleich für schmale Abschnitte: Wo die Kollisionsregel nur
    // ein dünnes Band zulässt, verteilt sich dieselbe Partikelmenge auf viel
    // weniger Fläche — ohne Ausgleich wirkt die Formation dort blass und
    // franst aus, während sie im weiten Hero-Band trägt. Der Faktor hält die
    // wahrgenommene "Tintenmenge" pro Kurvenlänge annähernd konstant.
    // Der Ausgleichsfaktor war für ein helles Papier-Design abgestimmt. Auf
    // dunklem Grund mit additivem Bloom liess er die schmalen Abschnitte
    // (z. B. die Steiger zwischen den Hengst-Karten) so dicht werden, dass
    // ihr Hof über den Kartentext trug — deshalb auf 1.8 gedeckelt.
    float narrowBoost = mix(1.0, 1.8, vNarrow);

    // Deckkraft-Delle in der Mitte eines Übergangs (siehe uTransition).
    gl_FragColor = vec4(col, a * uOpacity * depthFade * narrowBoost * (1.0 - 0.45 * uTransition) * vFree);
  }
`;

export function GPGPUMotifParticles({
  stages,
  controlPositions,
  stageRadii,
  controlRadii,
  worldToPx,
  progressRef,
  anchors,
  velocityRef,
  offsetRef,
  textureSize = 128,
  color = "#ffffff",
  blending = THREE.AdditiveBlending,
  opacity = 0.55,
  opacityScale = 1,
  spread = 0.34,
  sizeMin = 2,
  sizeMax = 10,
  depthAmplitude = 0.9,
  springStiffness = 0.12,
  springDamping = 0.86,
  jitter = 0.02,
  mouseStrength = 0.05,
  mouseRadius = 1.6,
  mouseFadeEnd = 0.14,
  mouseReturnStart = 2,
  occlusionTexture = null,
  occlusionBandRef = null,
  dampingRef = null,
  spreadRef = null,
}: GPGPUMotifParticlesProps) {
  const { gl, camera } = useThree();
  const gpuComputeRef = useRef<GPUComputationRenderer | null>(null);
  const positionVarRef = useRef<ReturnType<GPUComputationRenderer["addVariable"]> | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  /*
   * EIN stabiles Uniform-Objekt (Iteration 4): three merkt sich beim
   * Kompilieren das Uniform-Objekt des Materials. Ein bei jedem Render neues
   * Objekt-Literal ersetzte `material.uniforms`, three lud aber weiter das
   * alte hoch — mit `texturePosition: null`. Seit die Programme VOR dem ersten
   * Frame kompiliert werden (programWarmup.ts), fiel der Zahn dadurch auf
   * einen Punkt zusammen. Werte werden unten nachgeführt, das Objekt bleibt.
   */
  const particleUniforms = useMemo(
    () => ({
      texturePosition: { value: null as THREE.Texture | null },
      uSizeMin: { value: sizeMin },
      uSizeMax: { value: sizeMax },
      uPixelRatio: { value: 1 },
      uNominalZ: { value: NOMINAL_CAMERA_Z },
      uDepthAmplitude: { value: depthAmplitude },
      uSpread: { value: spread },
      uWorldToPx: { value: worldToPx },
      uOcclusion: { value: (occlusionTexture ?? null) as THREE.Texture | null },
      uOcclusionOn: { value: occlusionTexture ? 1 : 0 },
      uOcclusionBand: { value: new THREE.Vector4(0, 1, 1, 0) },
      // The shader writes this value straight to the screen: keep it in sRGB.
      uColor: { value: new THREE.Color(color).convertLinearToSRGB() },
      uOpacity: { value: opacity * opacityScale },
      uTransition: { value: 0 },
      uAberration: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Werte werden im Effekt unten nachgeführt.
    []
  );
  useEffect(() => {
    const u = particleUniforms;
    u.uSizeMin.value = sizeMin;
    u.uSizeMax.value = sizeMax;
    u.uDepthAmplitude.value = depthAmplitude;
    u.uWorldToPx.value = worldToPx;
    u.uSpread.value = spread;
    u.uOcclusion.value = occlusionTexture ?? null;
    u.uOcclusionOn.value = occlusionTexture ? 1 : 0;
    u.uColor.value.set(color).convertLinearToSRGB();
    u.uOpacity.value = opacity * opacityScale;
  }, [particleUniforms, sizeMin, sizeMax, depthAmplitude, worldToPx, spread, occlusionTexture, color, opacity, opacityScale]);
  const clockRef = useRef(0);
  const aberrationRef = useRef(0);

  const count = textureSize * textureSize;

  // --- Stage-Zieltexturen ---------------------------------------------------
  // Werden bei jeder Neumessung des Layouts (Resize) neu gebaut. Bewusst
  // GETRENNT vom GPUComputationRenderer-Setup: ein Rebuild der Zieltexturen
  // darf die laufende Simulation NICHT zurücksetzen — die Partikel federn
  // stattdessen weich auf die neuen Zielpositionen (genau das gewünschte
  // Verhalten bei einem Resize).
  const stageTextures = useMemo(
    () => stages.map((s, i) => buildStageTexture(s.positions, stageRadii[i], textureSize)),
    [stages, stageRadii, textureSize]
  );
  const stageTexturesRef = useRef<THREE.DataTexture[]>(stageTextures);

  useEffect(() => {
    stageTexturesRef.current = stageTextures;
    return () => {
      stageTextures.forEach((t) => t.dispose());
    };
  }, [stageTextures]);

  // Kontrollpunkt-Texturen je Übergang, gleiche Lebensdauer-Logik.
  const controlTextures = useMemo(
    () =>
      controlPositions.map((p, i) => ({
        c1: buildStageTexture(p.c1, controlRadii[i]?.c1, textureSize),
        c2: buildStageTexture(p.c2, controlRadii[i]?.c2, textureSize),
      })),
    [controlPositions, controlRadii, textureSize]
  );
  const controlTexturesRef = useRef(controlTextures);

  useEffect(() => {
    controlTexturesRef.current = controlTextures;
    return () => {
      controlTextures.forEach((pair) => {
        pair.c1.dispose();
        pair.c2.dispose();
      });
    };
  }, [controlTextures]);

  /*
   * TEXTUREN VORAB AUF DIE GPU LEGEN — verteilt über einzelne Frames.
   *
   * Jede Stage- und Kontrollpunkt-Textur ist ein RGBA32F-Bild in Rastergrösse
   * (bei 120² rund 230 KB). Three lädt eine Textur erst hoch, wenn sie zum
   * ersten Mal gebunden wird — und das passiert hier erst, wenn der Scroll das
   * jeweilige Segment erreicht. In der Frame-Profilmessung zeigte sich das als
   * wiederkehrende Ausreisser von 150 bis 180 ms mitten in der
   * Scroll-Bewegung, jeweils beim Eintritt in ein neues Segment; ohne das
   * Motiv lag derselbe Lauf bei maximal 18,5 ms.
   *
   * `initTexture` erzwingt den Upload vorab. Bewusst EINE Textur pro Frame:
   * alle auf einmal wären derselbe Block, nur an anderer Stelle.
   */
  useEffect(() => {
    const pending: THREE.DataTexture[] = [
      ...stageTextures,
      ...controlTextures.flatMap((pair) => [pair.c1, pair.c2]),
    ];
    let index = 0;
    let raf: number | null = null;
    const step = () => {
      if (index >= pending.length) {
        raf = null;
        return;
      }
      try {
        gl.initTexture(pending[index]);
      } catch {
        // Ein fehlgeschlagener Vorab-Upload ist harmlos: die Textur wird dann
        // wie bisher beim ersten Binden hochgeladen.
      }
      index++;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [gl, stageTextures, controlTextures]);

  // --- Geometrie ------------------------------------------------------------
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const reference = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      reference[i * 2 + 0] = (i % textureSize) / textureSize;
      reference[i * 2 + 1] = Math.floor(i / textureSize) / textureSize;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("reference", new THREE.BufferAttribute(reference, 2));
    return geo;
  }, [count, textureSize]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  // --- GPUComputationRenderer ----------------------------------------------
  useEffect(() => {
    if (!supportsGPGPUParticles(gl)) {
      console.warn("GPGPUMotifParticles: WebGL2 / float render targets not supported, skipping init.");
      return;
    }

    const gpuCompute = new GPUComputationRenderer(textureSize, textureSize, gl);

    const positionTexture = gpuCompute.createTexture();
    const initial = stageTexturesRef.current[0];
    if (initial) {
      // @types/three typisiert DataTexture.image.data als Union, unabhängig
      // vom zur Laufzeit über THREE.FloatType erzeugten Format. Der
      // Doppel-Cast über `unknown` ist hier korrekt (TS2352).
      (positionTexture.image.data as unknown as Float32Array).set(
        initial.image.data as unknown as Float32Array
      );
    }
    const velocityTexture = buildZeroTexture(textureSize);

    const positionVar = gpuCompute.addVariable(POSITION_VAR, positionShader, positionTexture);
    const velocityVar = gpuCompute.addVariable(VELOCITY_VAR, velocityShader, velocityTexture);
    gpuCompute.setVariableDependencies(positionVar, [positionVar, velocityVar]);
    gpuCompute.setVariableDependencies(velocityVar, [velocityVar]);

    const u = positionVar.material.uniforms;
    u.uTargetA = { value: stageTexturesRef.current[0] ?? null };
    u.uTargetC1 = { value: controlTexturesRef.current[0]?.c1 ?? stageTexturesRef.current[0] ?? null };
    u.uTargetC2 = { value: controlTexturesRef.current[0]?.c2 ?? stageTexturesRef.current[0] ?? null };
    u.uTargetB = { value: stageTexturesRef.current[1] ?? null };
    u.uBlend = { value: 0 };
    u.uStiffness = { value: springStiffness };
    u.uDamping = { value: springDamping };
    u.uJitter = { value: jitter };
    u.uTime = { value: 0 };
    u.uMouse3D = { value: new THREE.Vector3(9999, 9999, 9999) };
    u.uMouseActive = { value: 0 };
    u.uMouseStrength = { value: mouseStrength };
    u.uMouseRadius = { value: mouseRadius };
    u.uSpread = { value: spread };
    u.uOffset = { value: new THREE.Vector2(0, 0) };

    const error = gpuCompute.init();
    if (error !== null) {
      console.error("GPGPUMotifParticles: GPUComputationRenderer.init() failed:", error);
    }

    gpuComputeRef.current = gpuCompute;
    positionVarRef.current = positionVar;
    // Simulations-Programme vorab parallel kompilieren (F-15, programWarmup.ts).
    const unregisterWarmup = registerWarmup(() => [
      { materials: [positionVar.material, velocityVar.material], target: gpuCompute.getCurrentRenderTarget(positionVar) },
    ]);

    return () => {
      unregisterWarmup();
      // Pflicht-Cleanup, CLAUDE.md Abschnitt 2c — kein "fire and forget".
      gpuCompute.dispose();
      velocityTexture.dispose();
      positionTexture.dispose();
      gpuComputeRef.current = null;
      positionVarRef.current = null;
    };
  }, [gl, textureSize, springStiffness, springDamping, jitter, mouseStrength, mouseRadius, spread]);

  // --- Maus-Projektion (aus GPGPU_PARTICLES_EXAMPLE.tsx) --------------------
  // Der Canvas-Wrapper ist `pointer-events: none` (er darf keine Klicks
  // abfangen), deshalb hört der Listener am `window` statt am Canvas — die
  // Umrechnung nutzt die Canvas-Bounding-Box, die den Viewport exakt abdeckt.
  const mouseWorld = useRef(new THREE.Vector3(9999, 9999, 9999));
  const mouseActive = useRef(0);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const motifPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const canvas = gl.domElement;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      // Keine Allokation pro Event (CodeRabbit-Regel): in vorhandenen Vektor
      // schreiben statt einen neuen zu erzeugen.
      if (raycaster.ray.intersectPlane(motifPlane, hitPoint)) {
        mouseWorld.current.copy(hitPoint);
        mouseActive.current = 1;
      }
    };
    const handlePointerLeave = () => {
      mouseActive.current = 0;
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("blur", handlePointerLeave);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("blur", handlePointerLeave);
    };
  }, [gl, camera, ndc, raycaster, motifPlane, hitPoint]);

  // --- Frame ---------------------------------------------------------------
  useFrame((_, delta) => {
    const gpuCompute = gpuComputeRef.current;
    const positionVar = positionVarRef.current;
    const textures = stageTexturesRef.current;
    if (!gpuCompute || !positionVar || textures.length < 2) return;

    clockRef.current += delta;

    const raw = progressRef.current;
    const mapped = remapStageProgress(raw, anchors);

    const segmentCount = textures.length - 1;
    const segment = THREE.MathUtils.clamp(mapped, 0, 1) * segmentCount;
    const index = Math.min(Math.floor(segment), segmentCount - 1);
    const blend = segment - index;

    const u = positionVar.material.uniforms;
    u.uTargetA.value = textures[index];
    u.uTargetB.value = textures[index + 1];
    const control = controlTexturesRef.current[index];
    u.uTargetC1.value = control?.c1 ?? textures[index];
    u.uTargetC2.value = control?.c2 ?? textures[index + 1];
    u.uBlend.value = blend;
    u.uTime.value = clockRef.current;

    /*
     * Dämpfung und Streuung werden PRO FRAME nachgezogen, nicht als Props
     * gesetzt.
     *
     * Beide sind Uniforms der Simulation und könnten als Prop in die
     * Abhängigkeiten des Aufbau-Effekts geraten — dann würde jede Änderung
     * den Partikelpuffer neu aufbauen und den durchgehenden Seitenwechsel
     * zerstören. Über Refs geändert, kosten sie eine Zuweisung.
     *
     * Damit sind zwei Zusagen des Storyboards überhaupt erst umsetzbar: die
     * erhöhte Dämpfung im letzten Abschnitt der Startseiten-Timeline (Ü4) und
     * der kurze Streuzustand beim Routenwechsel.
     */
    if (dampingRef) u.uDamping.value = dampingRef.current;
    if (spreadRef) u.uSpread.value = spreadRef.current;

    // Maus-Interaktion nur im Hero (CONCEPT.md Abschnitt 5) — danach linear
    // ausgeblendet, damit ab der `branch`-Stage die pixelgenaue
    // Kollisionsgarantie aus layoutMotif.ts exakt gilt.
    const heroFade = Math.max(
      1 - THREE.MathUtils.clamp(raw / Math.max(mouseFadeEnd, 1e-4), 0, 1),
      THREE.MathUtils.clamp((raw - mouseReturnStart) / 0.03, 0, 1)
    );
    u.uMouse3D.value.copy(mouseWorld.current);
    u.uMouseActive.value = mouseActive.current * heroFade;

    if (offsetRef) {
      u.uOffset.value.set(offsetRef.current.x, offsetRef.current.y);
    }

    gpuCompute.compute();

    // Chromatic-Aberration-Puls (lusion-shader-notes.md #2, CONCEPT.md 5):
    // "NUR bei Sektionsübergängen, kurzer Puls bei hoher Scroll-
    // Geschwindigkeit, kein Dauerzustand". Zwei Bedingungen müssen deshalb
    // GLEICHZEITIG erfüllt sein:
    //   1. hohe Scroll-Geschwindigkeit  -> `impulse`
    //   2. die Formation ist wirklich ZWISCHEN zwei Stages, nicht in einer
    //      ausgeformten Stage stehengeblieben -> `transitionWeight`
    // `sin(pi * blend)` ist 0 genau auf einer Stage und 1 in der Mitte eines
    // Übergangs. Dadurch pulst der Effekt an den Sektionsübergängen und bleibt
    // beim schnellen Scrollen innerhalb einer Sektion aus.
    const transitionWeight = Math.sin(Math.PI * blend);
    const impulse = (velocityRef?.current ?? 0) * transitionWeight;
    aberrationRef.current = Math.max(aberrationRef.current * 0.9, impulse);
    if (velocityRef) velocityRef.current *= 0.9;

    if (materialRef.current) {
      const mat = materialRef.current;
      mat.uniforms.texturePosition.value = gpuCompute.getCurrentRenderTarget(positionVar).texture;
      mat.uniforms.uAberration.value = aberrationRef.current;
      mat.uniforms.uTransition.value = transitionWeight;
      // gl_PointSize zählt Framebuffer-Pixel; das DPR kann sich beim Wechsel
      // auf einen anderen Bildschirm ändern, deshalb pro Frame nachziehen
      // (nur eine Zuweisung, keine Allokation).
      mat.uniforms.uPixelRatio.value = gl.getPixelRatio();
      // Die Maske wird ausserhalb pro Frame neu befüllt; hier nur die
      // Referenz nachziehen, falls sie ersetzt wurde.
      mat.uniforms.uOcclusion.value = occlusionTexture ?? null;
      mat.uniforms.uOcclusionOn.value = occlusionTexture ? 1 : 0;
      if (occlusionBandRef) {
        const b = occlusionBandRef.current;
        /*
         * SCROLLPOSITION UND BILDHÖHE KOMMEN AUS DEM FENSTER, NICHT AUS DER
         * MASKE.
         *
         * Die Maske schreibt in `bandRef` vier Werte: Oberkante und Höhe des
         * gerasterten Bands (die gehören zur Rasterung) sowie Scrollposition
         * und Bildhöhe (die gehören zum Bild). Die letzten beiden hier aus
         * dem Ref zu lesen, macht das Ergebnis von der Reihenfolge zweier
         * Frame-Rückrufe abhängig: läuft der Partikel-Rückruf VOR dem der
         * Maske, rechnet der Shader mit der Scrollposition des letzten
         * Bildes. Bei einer Bewegung von 20 px verschiebt das die ganze
         * Maske um 20 px — und an jeder Textkante bleibt ein 20 px hoher
         * Streifen unmaskiert.
         *
         * Genau das war der Befund N59: beim Scrollen (nicht beim Springen)
         * lagen im letzten Hundertstel der Timeline 583 bis 4.289 Motivpixel
         * über Fliesstext, während die Maske an denselben Stellen „Text
         * hier" sagte. Der Widerspruch löst sich auf, sobald man sieht, dass
         * Maske und Shader zwei verschiedene Scrollpositionen benutzt haben.
         *
         * Die Bandgrenzen dürfen weiter aus dem Ref kommen: das Band ist drei
         * Bildhöhen hoch und wird neu gerastert, bevor der Ausschnitt sein
         * mittleres Drittel verlässt.
         */
        (mat.uniforms.uOcclusionBand.value as THREE.Vector4).set(
          b.top,
          b.height,
          window.innerHeight,
          window.scrollY
        );
      }
    }
  });

  if (stages.length < 2) return null;

  return (
    /*
     * `data-motif-points` gibt es nicht — Three-Objekte tragen keine
     * DOM-Attribute. Stattdessen wird das Punktobjekt ueber `userData`
     * markiert, damit die QA es gezielt ausblenden kann (siehe
     * `installMotifPointsToggle` in MotifScene.tsx). Notwendig, weil das
     * Ausblenden des ganzen Canvas auch die Hintergrundflaeche
     * (`HeroFieldPlane`) entfernt — die ist Seitenuntergrund, kein
     * Motivelement, und wuerde die Messung verfaelschen.
     */
    <points geometry={geometry} frustumCulled={false} userData={{ motifPoints: true }}>
      <shaderMaterial
        ref={materialRef}
        vertexShader={particleVertexShader}
        fragmentShader={particleFragmentShader}
        transparent
        depthWrite={false}
        // Additives Blending (CONCEPT.md Abschnitt 5, Punkt 4): Überlappung
        // wird dadurch tatsächlich heller/dichter statt nur deckend — an den
        // Ruhepunkten der fünf Auftritte verdichtet sich die Wolke sichtbar.
        //
        // Das funktioniert hier, weil die Partikel NICHT direkt gegen die
        // cremefarbene Seite gemischt werden, sondern zunächst in ein
        // Render-Target der Postprocessing-Kette (MotifScene.tsx). Dort ist
        // der Hintergrund schwarz/transparent, additiv also die richtige
        // Wahl; erst der Ausgabe-Pass überträgt die aufsummierte Dichte als
        // Deckkraft der Akzentfarbe auf die Seite. Ohne diesen Umweg würde
        // additives Blending die dunklen Partikel auf hellem Grund
        // unsichtbar machen.
        blending={blending}
        uniforms={particleUniforms}
      />
    </points>
  );
}
