import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MOTIF_CAMERA } from "./projection";

/**
 * HeroFieldPlane — der Hero-Grund der Ordination (CONCEPT.md 2.2).
 *
 * Übernommen aus einem früheren Hub-Projekt. WARUM EIGENER SHADER STATT
 * `@shadergradient/react`: ShaderGradient bringt einen EIGENEN WebGL-Kontext
 * mit — zusammen mit Motiv und Liquid-Glass-Navbar wären das drei. Diese
 * Plane läuft im SELBEN Kontext wie die Partikel, wird vom SELBEN
 * `progressRef` getrieben und kostet einen Fullscreen-Draw.
 *
 * Optik hier: ein kühles, sehr leises Lichtfeld von rechts oben — wie das
 * Streiflicht einer Behandlungsleuchte auf Porzellan. Die Plane schreibt in
 * dieselbe Dichtekarte wie die Partikel; der Tinten-Pass färbt sie also im
 * selben Cyan. Auf hellem Grund deutlich zurückgenommen (0,16 statt 0,28),
 * sonst legt sie einen Schleier über den Hero-Text.
 *
 * Blendet über das Hero-Segment aus (`fadeEnd` = Anker der `weg`-Stage).
 */

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec2 uAspect;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    if (uOpacity <= 0.001) discard;

    vec2 p = (vUv - 0.5) * uAspect;

    // Zwei Oktaven, gegenläufig driftend — das Feld wiederholt sich dadurch
    // nicht sichtbar.
    float n = 0.62 * valueNoise(p * 1.7 + vec2(uTime * 0.021, -uTime * 0.014))
            + 0.38 * valueNoise(p * 3.9 - vec2(uTime * 0.033, uTime * 0.019));

    // Lichtquelle rechts oben — Streiflicht der Behandlungsleuchte.
    float d = length(p - vec2(0.72, 0.5));
    float glow = smoothstep(1.55, 0.0, d);

    float v = glow * (0.42 + 0.58 * n);
    // Sehr weiche Aufhellung entlang der oberen Kante.
    v += smoothstep(0.45, 1.1, vUv.y) * 0.1 * n;

    float a = v * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(a), a);
  }
`;

export function HeroFieldPlane({
  progressRef,
  fadeEnd,
}: {
  progressRef: { current: number };
  fadeEnd: number;
}) {
  const { viewport, size } = useThree();
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const clockRef = useRef(0);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
      uAspect: { value: new THREE.Vector2(1, 1) },
    }),
    []
  );

  useEffect(() => {
    const aspect = size.height === 0 ? 1 : size.width / size.height;
    uniforms.uAspect.value.set(Math.max(aspect, 1), Math.max(1 / Math.max(aspect, 1e-4), 1));
  }, [size.width, size.height, uniforms]);

  // Die Plane liegt hinter der Partikelebene (z = 0) und füllt das Sichtfeld
  // an ihrer Tiefe vollständig aus.
  const planeZ = -1.6;
  const distance = MOTIF_CAMERA.z - planeZ;
  const visibleHeight = 2 * Math.tan(((MOTIF_CAMERA.fov / 2) * Math.PI) / 180) * distance;
  const visibleWidth = visibleHeight * (viewport.aspect || 1);

  useFrame((_, delta) => {
    clockRef.current += delta;
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.uTime.value = clockRef.current;
    const end = Math.max(fadeEnd, 1e-3);
    const t = Math.min(Math.max(progressRef.current / end, 0), 1);
    // Über das Hero-Segment ausblenden — danach trägt allein die Partikelkette.
    mat.uniforms.uOpacity.value = 0.16 * (1 - t * t);
  });

  return (
    <mesh position={[0, 0, planeZ]} frustumCulled={false} userData={{ motifField: true }}>
      <planeGeometry args={[visibleWidth * 1.05, visibleHeight * 1.05]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}
