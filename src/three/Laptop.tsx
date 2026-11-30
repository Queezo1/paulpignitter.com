import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment, RoundedBoxGeometry } from "three-stdlib";

/**
 * Laptop — a real, lit 3D object (no particles, no sprite): an aluminium
 * notebook that lies closed, takes the knight's particles in, and opens while
 * its section scrolls through the viewport. The screen lights up with a piece
 * of game-tree search in the site's accent colour.
 *
 * Everything is procedural (rounded boxes, an instanced keyboard, a canvas
 * texture for the screen), so there is no model file to load. Reflections come
 * from a generated room environment (PMREM), not from an image download.
 *
 * Driven from outside by plain refs — no React state per frame:
 *   progressRef  0..1, the section's way through the viewport (shared scroll driver)
 *   pointerRef   -1..1 on both axes, the cursor over the stage (3D parallax)
 *
 * Lives in its own lazy chunk next to the particle engine; the canvas only
 * renders while the stage is on screen (`active`).
 */

const W = 3.2; // width
const D = 2.2; // depth
const BASE_H = 0.12;
const LID_H = 0.07;
const OPEN_ANGLE = 1.9; // rad, ≈ 109°

const CODE: { t: string; c: "k" | "c" | "t" | "f" }[][] = [
  [{ t: "// chess AI: alpha-beta with a time limit", c: "c" }],
  [
    { t: "int ", c: "k" },
    { t: "search", c: "f" },
    { t: "(Board& b, ", c: "t" },
    { t: "int ", c: "k" },
    { t: "depth, ", c: "t" },
    { t: "int ", c: "k" },
    { t: "alpha, ", c: "t" },
    { t: "int ", c: "k" },
    { t: "beta) {", c: "t" },
  ],
  [
    { t: "  if ", c: "k" },
    { t: "(depth == 0 || clock.", c: "t" },
    { t: "expired", c: "f" },
    { t: "()) ", c: "t" },
    { t: "return ", c: "k" },
    { t: "evaluate", c: "f" },
    { t: "(b);", c: "t" },
  ],
  [
    { t: "  for ", c: "k" },
    { t: "(Move m : b.", c: "t" },
    { t: "legalMoves", c: "f" },
    { t: "()) {", c: "t" },
  ],
  [
    { t: "    b.", c: "t" },
    { t: "make", c: "f" },
    { t: "(m);", c: "t" },
  ],
  [
    { t: "    int ", c: "k" },
    { t: "score = -", c: "t" },
    { t: "search", c: "f" },
    { t: "(b, depth - 1, -beta, -alpha);", c: "t" },
  ],
  [
    { t: "    b.", c: "t" },
    { t: "undo", c: "f" },
    { t: "(m);", c: "t" },
  ],
  [
    { t: "    if ", c: "k" },
    { t: "(score >= beta) ", c: "t" },
    { t: "return ", c: "k" },
    { t: "beta;", c: "t" },
    { t: "   // prune", c: "c" },
  ],
  [
    { t: "    alpha = std::", c: "t" },
    { t: "max", c: "f" },
    { t: "(alpha, score);", c: "t" },
  ],
  [{ t: "  }", c: "t" }],
  [
    { t: "  return ", c: "k" },
    { t: "alpha;", c: "t" },
  ],
  [{ t: "}", c: "t" }],
];

/** Draws the editor window that the screen shows. */
function paintScreen(canvas: HTMLCanvasElement, accent: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#0b0c12";
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.82, h * 0.1, 0, w * 0.82, h * 0.1, w * 0.75);
  glow.addColorStop(0, accent);
  glow.addColorStop(1, "rgba(11,12,18,0)");
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  // window bar
  ctx.fillStyle = "#151722";
  ctx.fillRect(0, 0, w, 76);
  ["#3a3d4d", "#3a3d4d", accent].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(46 + i * 34, 38, 9, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.font = '500 26px "JetBrains Mono Variable", ui-monospace, monospace';
  ctx.fillStyle = "#a4a9ba";
  ctx.fillText("search.cpp", 168, 47);
  // code
  const colours = { k: accent, c: "#6a7086", t: "#e9ebf4", f: "#ffffff" };
  ctx.font = '500 31px "JetBrains Mono Variable", ui-monospace, monospace';
  CODE.forEach((line, i) => {
    const y = 146 + i * 50;
    ctx.fillStyle = "#3d4154";
    ctx.fillText(String(i + 1).padStart(2, " "), 40, y);
    let x = 112;
    for (const part of line) {
      ctx.fillStyle = colours[part.c];
      ctx.fillText(part.t, x, y);
      x += ctx.measureText(part.t).width;
    }
  });
  // caret
  ctx.fillStyle = accent;
  ctx.fillRect(112 + 19, 146 + 11 * 50 - 28, 16, 34);
}

/** Lighter version of a colour, for text on the dark screen. */
function onDark(hex: string): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.max(hsl.l, 0.72));
  return `#${c.getHexString()}`;
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      room.traverse((o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose?.();
      });
    };
  }, [gl, scene]);
  return null;
}

const KEY_COLS = 14;
const KEY_ROWS = 5;

function Model({
  progressRef,
  pointerRef,
  accent,
}: {
  progressRef: { current: number };
  pointerRef: { current: { x: number; y: number } };
  accent: string;
}) {
  const { viewport } = useThree();
  const group = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const screenMat = useRef<THREE.MeshBasicMaterial>(null);
  const glowMat = useRef<THREE.MeshBasicMaterial>(null);
  const keys = useRef<THREE.InstancedMesh>(null);
  const state = useRef({ open: 0, rx: 0, ry: 0, t: 0 });

  const baseGeo = useMemo(() => new RoundedBoxGeometry(W, BASE_H, D, 5, 0.055), []);
  const lidGeo = useMemo(() => new RoundedBoxGeometry(W, LID_H, D, 5, 0.035), []);
  const keyGeo = useMemo(() => new RoundedBoxGeometry(0.168, 0.026, 0.168, 2, 0.012), []);
  const screenCanvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 820;
    return c;
  }, []);
  const screenTex = useMemo(() => {
    const t = new THREE.CanvasTexture(screenCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [screenCanvas]);
  const shadowTex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, "rgba(10,12,20,0.55)");
      g.addColorStop(0.55, "rgba(10,12,20,0.16)");
      g.addColorStop(1, "rgba(10,12,20,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    return new THREE.CanvasTexture(c);
  }, []);

  // Dispose what was created by hand (R3F disposes what is declared in JSX).
  useEffect(
    () => () => {
      baseGeo.dispose();
      lidGeo.dispose();
      keyGeo.dispose();
      screenTex.dispose();
      shadowTex.dispose();
    },
    [baseGeo, lidGeo, keyGeo, screenTex, shadowTex]
  );

  // Screen content follows the colour scheme; repaint once the mono font is ready.
  useEffect(() => {
    let cancelled = false;
    const paint = () => {
      if (cancelled) return;
      paintScreen(screenCanvas, onDark(accent));
      screenTex.needsUpdate = true;
    };
    paint();
    void document.fonts?.ready.then(paint);
    return () => {
      cancelled = true;
    };
  }, [accent, screenCanvas, screenTex]);

  // Keyboard: one draw call for all keys.
  useEffect(() => {
    const mesh = keys.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    let i = 0;
    for (let r = 0; r < KEY_ROWS; r++) {
      for (let c = 0; c < KEY_COLS; c++) {
        m.setPosition(-1.3 + c * 0.2, BASE_H / 2 + 0.008, -0.78 + r * 0.2);
        mesh.setMatrixAt(i++, m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((_, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.05);
    s.t += dt;
    const p = progressRef.current;
    // Closed until the particles have arrived, then open; overshoot is damped, not keyed.
    const target = THREE.MathUtils.smoothstep(p, 0.2, 0.74);
    s.open = THREE.MathUtils.damp(s.open, target, 5.5, dt);
    s.rx = THREE.MathUtils.damp(s.rx, pointerRef.current.y * 0.07, 4, dt);
    s.ry = THREE.MathUtils.damp(s.ry, pointerRef.current.x * 0.16, 4, dt);
    if (lid.current) lid.current.rotation.x = -OPEN_ANGLE * s.open;
    if (group.current) {
      const turn = THREE.MathUtils.smoothstep(p, 0, 1);
      group.current.rotation.set(0.62 - 0.36 * s.open + s.rx, -0.95 + 0.5 * turn + s.ry, 0.02 * Math.sin(s.t * 0.6));
      group.current.position.y = -0.35 + 0.05 * Math.sin(s.t * 0.9) - 0.12 * s.open;
    }
    const lit = THREE.MathUtils.smoothstep(s.open, 0.3, 0.8);
    if (screenMat.current) screenMat.current.color.setScalar(lit);
    if (glowMat.current) glowMat.current.opacity = 0.1 * lit;
    window.__laptop = { open: s.open, frames: (window.__laptop?.frames ?? 0) + 1 };
  });

  const scale = Math.min(1, viewport.width / 4.9);
  return (
    <group ref={group} scale={scale}>
      {/* base */}
      <mesh geometry={baseGeo}>
        <meshPhysicalMaterial color="#c5c8d2" metalness={1} roughness={0.34} clearcoat={0.2} clearcoatRoughness={0.6} />
      </mesh>
      {/* keyboard well */}
      <mesh position={[0, BASE_H / 2 + 0.0015, -0.38]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.86, 1.04]} />
        <meshStandardMaterial color="#14151c" metalness={0.3} roughness={0.75} />
      </mesh>
      <instancedMesh ref={keys} args={[keyGeo, undefined, KEY_COLS * KEY_ROWS]}>
        <meshStandardMaterial color="#1b1d27" metalness={0.2} roughness={0.5} />
      </instancedMesh>
      {/* trackpad */}
      <mesh position={[0, BASE_H / 2 + 0.002, 0.62]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.12, 0.66]} />
        <meshPhysicalMaterial color="#b9bcc8" metalness={1} roughness={0.2} />
      </mesh>
      {/* light the open screen throws on the keyboard */}
      <mesh position={[0, BASE_H / 2 + 0.004, -0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3, 1.6]} />
        <meshBasicMaterial ref={glowMat} color={accent} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {/* lid, hinged at the back edge */}
      <group ref={lid} position={[0, BASE_H / 2 + LID_H / 2 + 0.004, -D / 2]}>
        <mesh geometry={lidGeo} position={[0, 0, D / 2]}>
          <meshPhysicalMaterial color="#c5c8d2" metalness={1} roughness={0.3} clearcoat={0.25} clearcoatRoughness={0.5} />
        </mesh>
        {/* bezel and screen on the inner face */}
        <mesh position={[0, -LID_H / 2 - 0.001, D / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[W - 0.08, D - 0.08]} />
          <meshStandardMaterial color="#07080c" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position={[0, -LID_H / 2 - 0.002, D / 2 + 0.02]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[W - 0.24, D - 0.3]} />
          <meshBasicMaterial ref={screenMat} map={screenTex} toneMapped={false} />
        </mesh>
        {/* mark on the back of the lid */}
        <mesh position={[0, LID_H / 2 + 0.001, D / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.16, 48]} />
          <meshPhysicalMaterial color="#eef0f6" metalness={1} roughness={0.12} />
        </mesh>
      </group>
      {/* soft contact shadow */}
      <mesh position={[0, -BASE_H / 2 - 0.02, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.4, 4.2]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

declare global {
  interface Window {
    /** Laptop scene: lid opening 0..1 and frames rendered so far. */
    __laptop?: { open: number; frames: number };
  }
}

export default function Laptop({
  progressRef,
  pointerRef,
  accent,
  active,
}: {
  progressRef: { current: number };
  pointerRef: { current: { x: number; y: number } };
  accent: string;
  /** Render only while the stage is on screen. */
  active: boolean;
}) {
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 1.15, 9.2], fov: 28 }}
      gl={{ alpha: true, antialias: true }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      onCreated={({ camera }) => camera.lookAt(0, 0.25, 0)}
      data-laptop-canvas
    >
      <Environment />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 5]} intensity={2.2} />
      <directionalLight position={[-5, 2, -3]} intensity={0.8} color={accent} />
      <Model progressRef={progressRef} pointerRef={pointerRef} accent={accent} />
    </Canvas>
  );
}
