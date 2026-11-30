import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/environment";
import type { CoverFx } from "../content/types";
import { imageVariants } from "./PlaceholderMedia";

/* ==========================================================================
   ShaderCover — the cover of a project page as a WebGL surface.

   The image is drawn by a fragment shader. When the cover first comes into
   view it is revealed in the manner of its project:

     tiles      chess          the image turns up square by square
     facets     multi-agent    crystal facets slide into place
     radar      Vinted bot     a ring sweeps outwards and uncovers it
     halftone   notebooks API  a dot matrix sharpens into the image
     develop    memory album   it develops like a photograph
     blueprint  construction   a line drawing is built up into the image

   Afterwards the surface answers the pointer: a ripple runs through the
   image where the pointer moves, with a slight colour split.

   One small WebGL2 context, raw (no three.js on these pages). It renders only
   while something moves and releases the context on unmount. Without WebGL2,
   under reduced motion or on a measured slow device the plain <img> stays.
   ========================================================================== */

const MODES: Record<CoverFx, number> = { tiles: 0, facets: 1, radar: 2, halftone: 3, develop: 4, blueprint: 5 };

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uImg;
uniform float uTime;
uniform float uReveal;
uniform vec2 uMouse;
uniform float uHover;
uniform float uSpeed;
uniform int uMode;
uniform vec3 uAccent;

const vec3 DARK = vec3(0.055, 0.063, 0.086);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.3)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// object-fit: cover
vec2 cover(vec2 uv) {
  float ra = uRes.x / uRes.y, ia = uImg.x / uImg.y;
  vec2 s = ra > ia ? vec2(1.0, ia / ra) : vec2(ra / ia, 1.0);
  return (uv - 0.5) * s + 0.5;
}
vec3 img(vec2 uv) { return texture(uTex, cover(vec2(uv.x, 1.0 - uv.y))).rgb; }
// image with a colour split of the given offset
vec3 imgSplit(vec2 uv, vec2 off) {
  return vec3(img(uv + off).r, img(uv).g, img(uv - off).b);
}
float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / uRes.y;
  float r = uReveal;

  // ---- pointer ripple (all modes, once the image is there) ----
  vec2 toMouse = (uv - uMouse) * vec2(aspect, 1.0);
  float d = length(toMouse);
  float wave = sin(d * 34.0 - uTime * 5.0) * exp(-d * 5.5);
  float push = (wave * 0.010 + exp(-d * 9.0) * 0.012) * uHover * ease(r);
  vec2 dir = d > 0.0001 ? toMouse / d : vec2(0.0);
  vec2 ruv = uv + dir * push / vec2(aspect, 1.0);
  vec2 split = dir * (abs(push) * 0.9 + uSpeed * 0.006 * exp(-d * 4.0) * uHover);

  vec3 col;

  if (uMode == 0) {
    // tiles: a chessboard turns up square by square, from the lower left
    vec2 grid = vec2(16.0, 16.0 / aspect);
    grid.y = max(1.0, floor(grid.y + 0.5));
    vec2 cell = floor(uv * grid);
    vec2 local = fract(uv * grid);
    float parity = mod(cell.x + cell.y, 2.0);
    float order = (cell.x / grid.x) * 0.55 + (cell.y / grid.y) * 0.25 + hash(cell) * 0.2;
    float p = clamp((r * 1.9 - order) * 2.4, 0.0, 1.0);
    float w = abs(cos(p * 3.14159265));
    float lx = (local.x - 0.5) / max(w, 0.001) + 0.5;
    vec3 back = mix(DARK, mix(DARK, uAccent, 0.5), parity);
    vec3 face = p < 0.5 ? back : imgSplit(ruv, split);
    // shade the turning tile
    face *= mix(0.55, 1.0, w);
    col = (lx < 0.0 || lx > 1.0) ? DARK : face;
  } else if (uMode == 1) {
    // facets: crystal cells, each showing a shifted piece of the image, slide into place
    vec2 g = uv * vec2(7.0 * aspect / 1.9, 7.0);
    vec2 gi = floor(g), gf = fract(g);
    float best = 8.0, second = 8.0; vec2 id = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 pt = o + hash2(gi + o) - gf;
      float dd = dot(pt, pt);
      if (dd < best) { second = best; best = dd; id = gi + o; } else if (dd < second) { second = dd; }
    }
    float edge = sqrt(second) - sqrt(best);
    float delay = hash(id) * 0.55;
    float p = ease((r * 1.55 - delay) / 0.9);
    vec2 shift = (hash2(id + 3.1) - 0.5) * 0.34 * (1.0 - p);
    vec3 c = imgSplit(ruv + shift, split + shift * 0.08);
    float glint = (1.0 - smoothstep(0.0, 0.05, edge)) * (1.0 - p);
    c = mix(DARK, c, smoothstep(0.0, 0.25, p));
    c += uAccent * glint * 0.9;
    c += uAccent * (hash(id + 9.0) - 0.5) * 0.25 * (1.0 - p) * smoothstep(0.0, 0.25, p);
    col = c;
  } else if (uMode == 2) {
    // radar: a ring sweeps outwards from the centre and uncovers the image
    vec2 c0 = (uv - vec2(0.5, 0.52)) * vec2(aspect, 1.0);
    float dist = length(c0);
    float radius = r * (0.5 * aspect + 0.75) ;
    float inside = smoothstep(radius, radius - 0.06, dist);
    float ring = exp(-pow((dist - radius) * 26.0, 2.0)) * (1.0 - smoothstep(0.92, 1.0, r));
    float ang = atan(c0.y, c0.x);
    vec2 warp = normalize(c0 + 0.0001) * ring * 0.03 / vec2(aspect, 1.0);
    vec3 lit = imgSplit(ruv - warp, split + warp * 0.5);
    float lines = step(0.5, fract(uv.y * uRes.y / 5.0));
    float rings = smoothstep(0.02, 0.0, abs(fract(dist * 5.0) - 0.5) - 0.48);
    float spoke = smoothstep(0.012, 0.0, abs(fract(ang / 6.2831853 * 12.0) - 0.5) - 0.49);
    vec3 dim = DARK + uAccent * (luma(img(uv)) * 0.16 * lines + (rings + spoke) * 0.10);
    col = mix(dim, lit, inside) + uAccent * ring * 1.1;
  } else if (uMode == 3) {
    // halftone: a dot matrix sharpens into the image, column by column
    float cells = 96.0;
    vec2 g = vec2(cells, cells / aspect);
    vec2 cell = (floor(uv * g) + 0.5) / g;
    vec2 local = fract(uv * g) - 0.5;
    float l = luma(img(cell));
    float edge = uv.x + (noise(uv * vec2(3.0, 9.0)) - 0.5) * 0.22;
    float p = ease((r * 1.5 - edge) / 0.42);
    float radius = mix(0.08, 0.5, l) * mix(1.0, 1.6, p);
    float dot_ = smoothstep(radius, radius - 0.12, length(local));
    vec3 dots = mix(DARK, mix(uAccent, vec3(1.0), l * 0.5), dot_);
    col = mix(dots, imgSplit(ruv, split), p);
    col += uAccent * smoothstep(0.08, 0.0, abs(p - 0.5) - 0.3) * 0.0;
  } else if (uMode == 4) {
    // develop: the photograph appears out of warm white, soft first, then sharp
    float p = ease(r * 1.15 - (1.0 - uv.y) * 0.15);
    float blur = (1.0 - p) * 0.02;
    vec3 c = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      c += img(ruv + vec2(cos(a), sin(a)) * blur / vec2(aspect, 1.0));
    }
    c = mix(c / 8.0, imgSplit(ruv, split), p * p);
    vec3 paper = vec3(0.96, 0.93, 0.87);
    float leak = exp(-pow((uv.x + uv.y * 0.35 - (r * 1.9 - 0.3)) * 3.2, 2.0)) * (1.0 - p * p);
    float grey = luma(c);
    c = mix(vec3(grey) * vec3(1.06, 0.98, 0.86), c, smoothstep(0.35, 1.0, p));
    col = mix(paper, c, smoothstep(0.0, 0.75, p)) + vec3(1.0, 0.55, 0.22) * leak * 0.55;
  } else {
    // blueprint: a line drawing on a grid is built up into the image, from the ground
    vec2 px = 1.6 / uRes;
    float tl = luma(img(uv + px * vec2(-1, 1))), tc = luma(img(uv + px * vec2(0, 1))), tr = luma(img(uv + px * vec2(1, 1)));
    float ml = luma(img(uv + px * vec2(-1, 0))), mr = luma(img(uv + px * vec2(1, 0)));
    float bl = luma(img(uv + px * vec2(-1, -1))), bc = luma(img(uv + px * vec2(0, -1))), br = luma(img(uv + px * vec2(1, -1)));
    float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
    float edges = smoothstep(0.12, 0.6, length(vec2(gx, gy)));
    vec2 gridUv = uv * vec2(aspect, 1.0) * 18.0;
    float grid = max(smoothstep(0.04, 0.0, abs(fract(gridUv.x) - 0.5) - 0.47), smoothstep(0.04, 0.0, abs(fract(gridUv.y) - 0.5) - 0.47));
    vec3 paper = mix(DARK, uAccent, 0.16);
    vec3 plan = paper + uAccent * grid * 0.16 + vec3(1.0) * edges * 0.9;
    // the drawing itself is drawn first (left to right), then the image rises from the ground
    float drawn = smoothstep(0.0, 0.08, r * 2.4 - uv.x);
    plan = mix(paper + uAccent * grid * 0.16, plan, drawn);
    float level = r * 1.5 - 0.42;
    float p = smoothstep(level, level - 0.05, uv.y + (noise(vec2(uv.x * 30.0, 2.0)) - 0.5) * 0.012);
    float line = exp(-pow((uv.y - level) * 90.0, 2.0)) * step(0.0, level) * (1.0 - smoothstep(0.95, 1.0, r));
    col = mix(plan, imgSplit(ruv, split), p) + uAccent * line * 1.4;
  }

  outColor = vec4(col, 1.0);
}`;

function hexToRgb(value: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return [0.66, 0.58, 1];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("ShaderCover:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

declare global {
  interface Window {
    /** Test bridge: state of the cover shader on a project page. */
    __cover?: { mode: CoverFx; reveal: number; frames: number; running: boolean };
  }
}

export function ShaderCover({ src, fx }: { src: string; fx: CoverFx }) {
  const slotRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    const host = slot?.parentElement;
    if (!slot || !host) return;
    const root = document.documentElement;
    if (prefersReducedMotion() || root.dataset.motifFallback === "slow-device" || root.dataset.motifFailed === "true") return;
    // A canvas of its own per mount: a released context cannot be revived on the same element.
    const canvas = document.createElement("canvas");
    canvas.className = "media__fx";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) return;
    slot.appendChild(canvas);

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("ShaderCover:", gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const uni = {
      res: u("uRes"),
      img: u("uImg"),
      time: u("uTime"),
      reveal: u("uReveal"),
      mouse: u("uMouse"),
      hover: u("uHover"),
      speed: u("uSpeed"),
      mode: u("uMode"),
      accent: u("uAccent"),
    };
    gl.uniform1i(uni.mode, MODES[fx]);
    // From here on the shader owns the picture: the plain image waits underneath, unseen.
    host.dataset.coverFx = "pending";
    const texture = gl.createTexture();

    const state = {
      ready: false,
      visible: false,
      seen: false,
      reveal: 0,
      hover: 0,
      hoverTarget: 0,
      speed: 0,
      mouse: [0.5, 0.5] as [number, number],
      mouseTarget: [0.5, 0.5] as [number, number],
      last: 0,
      start: performance.now(),
      frames: 0,
      slow: 0,
      raf: 0,
      disposed: false,
    };
    const bridge = { mode: fx, reveal: 0, frames: 0, running: false };
    // Two covers can share a page (the project's own and the next project's): the first one reports.
    if (!window.__cover) window.__cover = bridge;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(2, Math.round(host.clientWidth * dpr));
      const h = Math.max(2, Math.round(host.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uni.res, w, h);
    };

    const frame = (now: number) => {
      state.raf = 0;
      if (state.disposed || !state.ready) return;
      const raw = state.last ? (now - state.last) / 1000 : 0.016;
      const dt = Math.min(0.05, raw);
      state.last = now;
      // A device that cannot draw this at a usable rate gets the plain image instead of a slideshow.
      if (state.frames > 0 && state.frames <= 14) state.slow += raw;
      if (state.frames === 14 && state.slow / 14 > 0.085) {
        state.disposed = true;
        delete host.dataset.coverFx;
        bridge.running = false;
        bridge.reveal = 1;
        return;
      }
      // Reveal: once, as soon as the cover has been seen; about two seconds of wall-clock time.
      if (state.seen && state.reveal < 1) state.reveal = Math.min(1, state.reveal + Math.min(0.2, raw) / 2.1);
      state.hover += (state.hoverTarget - state.hover) * Math.min(1, dt * 5);
      const mx = state.mouseTarget[0] - state.mouse[0];
      const my = state.mouseTarget[1] - state.mouse[1];
      state.mouse[0] += mx * Math.min(1, dt * 7);
      state.mouse[1] += my * Math.min(1, dt * 7);
      state.speed += (Math.min(1, Math.hypot(mx, my) * 14) - state.speed) * Math.min(1, dt * 6);
      resize();
      const accent = hexToRgb(getComputedStyle(root).getPropertyValue("--accent-on-dark"));
      gl.uniform3f(uni.accent, accent[0], accent[1], accent[2]);
      gl.uniform1f(uni.time, (now - state.start) / 1000);
      gl.uniform1f(uni.reveal, state.reveal);
      gl.uniform2f(uni.mouse, state.mouse[0], state.mouse[1]);
      gl.uniform1f(uni.hover, state.hover);
      gl.uniform1f(uni.speed, state.speed);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      state.frames++;
      bridge.reveal = state.reveal;
      bridge.frames = state.frames;
      if (state.frames === 1) host.dataset.coverFx = "live";
      // Keep going only while something is still moving.
      const moving = (state.seen && state.reveal < 1) || state.hover > 0.004 || state.hoverTarget > 0;
      bridge.running = moving && state.visible;
      if (bridge.running) state.raf = requestAnimationFrame(frame);
      else state.last = 0;
    };
    const kick = () => {
      if (!state.raf && !state.disposed && state.ready) state.raf = requestAnimationFrame(frame);
    };

    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (state.disposed) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform2f(uni.img, image.naturalWidth, image.naturalHeight);
      state.ready = true;
      kick();
    };
    image.onerror = () => {
      delete host.dataset.coverFx;
    };
    // The smallest file that still fills the canvas (a phone does not need the 2000 px texture).
    const need = host.clientWidth * Math.min(window.devicePixelRatio || 1, 1.5);
    const variants = imageVariants(src);
    image.src = variants?.find((v) => v.width >= need)?.src ?? src;

    const io = new IntersectionObserver(
      (entries) => {
        state.visible = entries.some((e) => e.isIntersecting);
        if (state.visible) {
          state.seen = true;
          kick();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(host);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = host.getBoundingClientRect();
      state.mouseTarget = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
      state.hoverTarget = 1;
      kick();
    };
    const onLeave = () => {
      state.hoverTarget = 0;
      kick();
    };
    const onResize = () => kick();
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    // The box can change size after the last frame (late layout): redraw at the new size.
    const ro = new ResizeObserver(onResize);
    ro.observe(host);
    window.addEventListener("pp:wave", onResize);

    return () => {
      state.disposed = true;
      if (state.raf) cancelAnimationFrame(state.raf);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pp:wave", onResize);
      image.onload = null;
      image.onerror = null;
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
      delete host.dataset.coverFx;
      if (window.__cover === bridge) delete window.__cover;
    };
  }, [src, fx]);

  return <span ref={slotRef} className="media__fx-slot" aria-hidden="true" data-cover-fx={fx} />;
}
