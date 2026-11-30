import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValueEvent, useSpring, useTransform, type MotionValue } from "motion/react";
import { Crosses, VideoCard } from "./Cards";
import { useSectionProgress } from "./Effects";
import { useSpot } from "./Premium";
import { ExternalLink } from "./Interactions";
import { SplitText } from "./SplitText";
import type { HomeTimeline } from "../lib/homeTimeline";
import { useReducedMotion } from "../lib/springGestures";
import { PROFILE } from "../content/profile";
import { VIDEOS } from "../content/videos";
import { UI } from "../content/ui";
import { Decode } from "./Premium";

/**
 * Reel — "Beyond code" as its own medium, neither particles nor the path line.
 *
 * ONE movement, driven by one progress value of the whole band:
 *
 *   1. a thick ribbon draws itself in loops through a text-free band;
 *   2. its end lies ON the reel block. The moment the ribbon arrives, its
 *      round end starts to grow: the end of the ribbon IS the circle that
 *      uncovers the block (same centre, same radius, same colour), so there
 *      is no point at which one thing stops and another begins;
 *   3. inside the circle a cut of Paul's own colour-grading footage plays,
 *      pushed in at first and settling back while the circle opens;
 *   4. the two words rise letter by letter out of their baseline, the three
 *      edits come up from below; they can be played after consent.
 *
 * The end point of the ribbon is measured from the drawn path (it depends on
 * the width of the window), never assumed. Nothing fades. The footage is
 * self-hosted, muted, loads only when the block comes near the window, plays
 * only while it is visible and can be paused.
 */
const RIBBON =
  "M 1060 30 C 860 -10 650 90 610 250 C 568 420 770 480 806 340 C 842 205 640 140 470 226 C 296 314 300 526 432 500 C 544 478 482 338 340 362 C 196 386 104 470 96 640";

/** Share of the band's progress spent on drawing the ribbon; the rest opens the block. */
const DRAWN = 0.56;

function Letter({ char, grow, from, to }: { char: string; grow: MotionValue<number>; from: number; to: number }) {
  const y = useTransform(grow, [from, to], ["112%", "0%"], { clamp: true });
  return (
    <span className="reel__letter">
      <motion.span style={{ y }}>{char}</motion.span>
    </span>
  );
}

function Word({ text, grow, side }: { text: string; grow: MotionValue<number>; side: "l" | "r" }) {
  const chars = [...text];
  // The left word is uncovered first (the circle opens from the left), the right one follows.
  const base = side === "l" ? 0.34 : 0.56;
  return (
    <p className={`reel__word reel__word--${side}`} aria-hidden="true">
      {chars.map((c, i) => (
        <Letter key={i} char={c} grow={grow} from={base + i * 0.045} to={base + 0.26 + i * 0.045} />
      ))}
    </p>
  );
}

function Tile({ grow, index, children }: { grow: MotionValue<number>; index: number; children: ReactNode }) {
  const y = useTransform(grow, [0.4 + index * 0.07, 0.86 + index * 0.045], [120, 0], { clamp: true });
  return <motion.div style={{ y }}>{children}</motion.div>;
}

export function Reel({ timeline }: { timeline: HomeTimeline | null }) {
  const reduced = useReducedMotion();
  const bandRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const openRef = useRef<HTMLDivElement | null>(null);

  // One progress for ribbon and block together.
  const progress = useSpring(reduced ? 1 : 0, { stiffness: 110, damping: 24 });
  useSectionProgress(timeline, bandRef, (t) => progress.set(reduced ? 1 : t), 0.92, 0.96);
  const dash = useTransform(progress, [0, DRAWN], [1, 0], { clamp: true });
  const grow = useTransform(progress, [DRAWN, 1], [0, 1], { clamp: true });

  // Where the ribbon ends on the block, how thick it is there, how far the far corner is.
  const geo = useRef({ x: 0, y: 0, r0: 23, far: 2000, margin: 300 });
  const [measured, setMeasured] = useState(0);
  useEffect(() => {
    const path = pathRef.current;
    const slot = slotRef.current;
    if (!path || !slot) return;
    const measure = () => {
      const ctm = path.getScreenCTM();
      if (!ctm) return;
      const end = path.getPointAtLength(path.getTotalLength());
      const box = slot.getBoundingClientRect();
      const x = ctm.a * end.x + ctm.c * end.y + ctm.e - box.left;
      const y = ctm.b * end.x + ctm.d * end.y + ctm.f - box.top;
      const r0 = (parseFloat(getComputedStyle(path).strokeWidth) || 46) * ctm.a * 0.5;
      const far = Math.max(Math.hypot(x, y), Math.hypot(box.width - x, y), Math.hypot(x, box.height - y), Math.hypot(box.width - x, box.height - y));
      const next = { x, y, r0, far: far + 4, margin: Math.min(340, box.width * 0.24) };
      const prev = geo.current;
      if (Math.abs(prev.x - next.x) + Math.abs(prev.y - next.y) + Math.abs(prev.r0 - next.r0) + Math.abs(prev.far - next.far) < 0.5) return;
      geo.current = next;
      setMeasured((n) => n + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(slot);
    ro.observe(document.documentElement);
    return () => ro.disconnect();
  }, []);

  /*
   * The opening. `t` runs 0..1 once the ribbon has arrived.
   *  - rim: starts as the ribbon's own round end and grows;
   *  - picture: opens inside the rim; the ring is as wide as the ribbon at
   *    first and thins out as it travels;
   *  - stage: the area the circle may use. At first it reaches well beyond
   *    the block, so the young circle is a whole circle and is not cut off
   *    by the block's edges; it then draws in to exactly the block.
   */
  const shape = (p: number) => {
    const g = geo.current;
    const t = Math.min(1, Math.max(0, (p - DRAWN) / (1 - DRAWN)));
    const outer = g.r0 + t * (g.far + g.r0);
    const inner = Math.max(0, outer - g.r0 * 2 * (1 - t) * (1 - t));
    const margin = g.margin * (1 - t) * (1 - t);
    return { g, outer, inner, margin };
  };
  const circle = (r: number, x: number, y: number) => `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
  const stageInset = useTransform(progress, (p) => `${(-shape(p).margin).toFixed(1)}px`);
  const rimClip = useTransform(progress, (p) => {
    const { g, outer, margin } = shape(p);
    return circle(outer, g.x + margin, g.y + margin);
  });
  const sheetClip = useTransform(progress, (p) => {
    const { g, inner, margin } = shape(p);
    return circle(inner, g.x + margin, g.y + margin);
  });
  const clip = useTransform(progress, (p) => {
    const { g, inner } = shape(p);
    return circle(inner, g.x, g.y);
  });
  useEffect(() => {
    // A new measurement: re-emit the current value so both clip paths use it.
    if (measured === 0) return;
    const v = progress.get();
    progress.jump(v > 0.5 ? v - 1e-5 : v + 1e-5);
  }, [measured, progress]);
  const push = useTransform(grow, [0, 1], [1.14, 1.04]);
  const spot = useSpot();

  // Footage: requested when the block comes near, playing only while visible.
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const el = slotRef.current;
    if (!el || reduced) return;
    const a = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "120% 0px" });
    const b = new IntersectionObserver((e) => setVisible(e.some((x) => x.isIntersecting)));
    a.observe(el);
    b.observe(el);
    return () => {
      a.disconnect();
      b.disconnect();
    };
  }, [reduced]);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (near && visible && !paused) void video.play().catch(() => undefined);
    else video.pause();
  }, [near, visible, paused]);

  // For tests and tooling: how far the block is open (0..1), written straight to the element.
  useMotionValueEvent(grow, "change", (v) => openRef.current?.setAttribute("data-reel-open", v.toFixed(2)));

  return (
    <section aria-labelledby="beyond-title" className="reel" data-reel data-motif-return>
      <div className="reel__head">
        <span className="eyebrow" data-rv="up">
          <Decode text={UI.home.beyondEyebrow} />
        </span>
        <SplitText as="h2" id="beyond-title" className="h2">
          {UI.home.beyondTitle}
        </SplitText>
        <p className="prose" data-rv="up">
          {UI.home.beyondIntro}
        </p>
        <div data-rv="up">
          <ExternalLink href={PROFILE.links.tiktok} className="link-arrow">
            {UI.video.profile} →
          </ExternalLink>
        </div>
      </div>

      <div className="reel__band" ref={bandRef}>
        {/* Text-free band: only the ribbon lives here. Its last stretch lies on the block. */}
        <div className="ribbon reel__ribbon" aria-hidden="true" data-motif-layer="ribbon">
          <svg viewBox="0 0 1100 640" preserveAspectRatio="xMidYMid meet">
            <motion.path ref={pathRef} d={RIBBON} pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: reduced ? 0 : dash }} />
          </svg>
        </div>

        <Crosses mid className="reel__crosses">
          <div className="reel__slot" ref={slotRef}>
            <motion.div className="reel__stage" aria-hidden="true" style={{ inset: stageInset }}>
              <motion.span className="reel__rim" style={{ clipPath: rimClip }} />
              <motion.div className="reel__sheet" style={{ clipPath: sheetClip }}>
                <motion.div className="reel__bg" style={{ scale: push }}>
                  {near ? (
                    <video ref={videoRef} className="reel__video" muted loop playsInline preload="metadata" poster="/videos/reel-bg-poster.jpg" tabIndex={-1} data-reel-video>
                      <source src="/videos/reel-bg.webm" type="video/webm" />
                      <source src="/videos/reel-bg.mp4" type="video/mp4" />
                    </video>
                  ) : (
                    <img className="reel__video" src="/videos/reel-bg-poster.jpg" alt="" loading="lazy" decoding="async" />
                  )}
                </motion.div>
                <span className="reel__shade" />
              </motion.div>
            </motion.div>
            <motion.div className="reel__frame spot" style={{ clipPath: clip }} ref={openRef} data-reel-frame data-reel-open={reduced ? "1.00" : "0.00"} {...spot}>
              <Word text={UI.home.reelPlay} grow={grow} side="l" />
              <div className="reel__tiles">
                {VIDEOS.map((video, i) => (
                  <Tile key={video.id} grow={grow} index={i}>
                    <VideoCard video={video} index={i} />
                  </Tile>
                ))}
              </div>
              <Word text={UI.home.reelReel} grow={grow} side="r" />
              {reduced ? null : (
                <button type="button" className="reel__toggle meta" onClick={() => setPaused((p) => !p)} aria-pressed={paused} data-reel-toggle>
                  <i aria-hidden="true" data-paused={paused ? "true" : "false"} />
                  {paused ? UI.home.reelResume : UI.home.reelPause}
                </button>
              )}
            </motion.div>
          </div>
        </Crosses>
      </div>
    </section>
  );
}
