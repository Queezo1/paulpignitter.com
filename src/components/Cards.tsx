import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Drawer } from "vaul";
import { SwapText, TiltCard } from "./TiltCard";
import { AiLabel, PlaceholderMedia, needsAiLabel } from "./PlaceholderMedia";
import { LensMedia } from "./Effects";
import { ScrollDrift } from "./ScrollDrift";
import { Magnetic } from "./Interactions";
import { SplitText } from "./SplitText";
import { useReducedMotion } from "../lib/springGestures";
import type { Project, SkillGroup, Video } from "../content/types";
import { categoryLine, projectsUsing } from "../content/projects";
import { UI } from "../content/ui";

const SNAP = { type: "spring" as const, stiffness: 500, damping: 30 };

/**
 * Project card: a large rounded media block, the category line in capitals
 * with bullets, the title below. On hover the media wobbles and snaps into
 * focus (LensMedia), an arrow pushes the title aside, and the category line
 * gives way to the project's first highlight.
 */
export function ProjectCard({ project, index, number }: { project: Project; index: number; number: string }) {
  const reduced = useReducedMotion();
  return (
    <ScrollDrift index={index}>
    <TiltCard index={index} kind="project" className="card project-card" to={`/work/${project.slug}`} maxTilt={3.5}>
      {({ hover }) => (
        <>
          <span className="card__media">
            <LensMedia active={hover}>
              <PlaceholderMedia media={project.cover} seed={project.slug} hint={project.motifHint} caption={number} accent={project.accent} decorative label={false} />
            </LensMedia>
            {needsAiLabel(project.cover) ? <AiLabel /> : null}
          </span>
          <SwapText hot={hover} className="meta" idle={categoryLine(project)} active={<span className="accent">{project.highlights[0] ?? UI.work.open}</span>} />
          <span className="card__title">
            <motion.span
              className="card__title-arrow"
              aria-hidden="true"
              initial={false}
              animate={hover && !reduced ? { width: "1.25em", opacity: 1, x: 0 } : { width: 0, opacity: 0, x: -14 }}
              transition={SNAP}
            >
              →
            </motion.span>
            <span>{project.title}</span>
          </span>
        </>
      )}
    </TiltCard>
    </ScrollDrift>
  );
}

/** Skill card: honest level, items as chips; on hover the note gives way to the projects that used it. */
export function SkillCard({ group, index }: { group: SkillGroup; index: number }) {
  const used = projectsUsing(group.matches).slice(0, 3);
  const [focusWithin, setFocusWithin] = useState(false);
  // Touch devices have no hover: show both lines, stacked (see `.skill__foot` under `hover: none`).
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches);
  return (
    <TiltCard index={index} kind="skill" className="card card--box skill" columns={3} maxTilt={4}>
      {({ hover }) => {
        const hot = hover || focusWithin || touch;
        const hideNote = hot && used.length > 0 && !touch;
        return (
          <>
            <span className="meta skill__level" data-level={group.level ?? "none"}>
              <i aria-hidden="true" />
              {group.level ?? String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="skill__title">{group.title}</h3>
            <ul className="chips">
              {group.items.map((item) => (
                <li key={item} className="chip">
                  {item}
                </li>
              ))}
            </ul>
            <div className="skill__foot" onFocus={() => setFocusWithin(true)} onBlur={() => setFocusWithin(false)}>
              <motion.p
                className="muted small"
                animate={{ opacity: hideNote ? 0 : 1, filter: hideNote ? "blur(6px)" : "blur(0px)" }}
                transition={{ type: "spring", stiffness: 500, damping: 34 }}
                data-skill-note
              >
                {group.note}
              </motion.p>
              {used.length ? (
                <motion.p
                  className="skill__used small"
                  initial={false}
                  animate={{ opacity: hot ? 1 : 0, y: hot ? 0 : 8, filter: hot ? "blur(0px)" : "blur(6px)" }}
                  transition={{ type: "spring", stiffness: 500, damping: 34 }}
                  data-skill-used={hot ? "true" : "false"}
                >
                  <span className="meta">{UI.home.skillsUsedIn}</span>
                  {used.map((p) => (
                    <Link key={p.slug} to={`/work/${p.slug}`} className="ulink">
                      {p.title}
                    </Link>
                  ))}
                </motion.p>
              ) : null}
            </div>
          </>
        );
      }}
    </TiltCard>
  );
}

const CONSENT_KEY = "pp-tiktok-consent";

function hasConsent(): boolean {
  try {
    return window.sessionStorage.getItem(CONSENT_KEY) === "yes";
  } catch {
    return false;
  }
}

/** TikTok's own embed player; only ever requested after the visitor agreed. */
function playerUrl(url: string): string | null {
  const id = /\/video\/(\d+)/.exec(url)?.[1];
  return id ? `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0&description=0&music_info=0` : null;
}

/**
 * Video tile with the two-click pattern. The poster is self-hosted; the first
 * click opens a notice. Only after "Play here" is TikTok's player loaded into
 * the tile (consent is remembered for this browser session); "Open on TikTok"
 * leaves for TikTok in a new tab instead. Nothing is requested from TikTok
 * before that — no embed, no script, no thumbnail.
 */
export function VideoCard({ video, index }: { video: Video; index: number }) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const src = playerUrl(video.url);
  const start = () => {
    try {
      window.sessionStorage.setItem(CONSENT_KEY, "yes");
    } catch {
      /* not remembered */
    }
    setOpen(false);
    setPlaying(true);
  };
  if (playing && src) {
    return (
      <div className="card video-card" data-video-playing={video.id}>
        <span className="card__media" style={{ aspectRatio: video.poster.ratio ?? "9 / 16" }}>
          <iframe
            className="video-frame"
            src={src}
            title={video.label}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
          />
        </span>
        <span className="video-card__label">{video.label}</span>
        <button type="button" className="meta video-card__stop" onClick={() => setPlaying(false)}>
          {UI.video.stop}
        </button>
      </div>
    );
  }
  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <TiltCard
        index={index}
        kind="video"
        className="card video-card"
        columns={3}
        maxTilt={7}
        onClick={() => (hasConsent() && src ? setPlaying(true) : setOpen(true))}
      >
        {({ hover }) => (
          <>
            <span className="card__media">
              <LensMedia active={hover}>
                <PlaceholderMedia media={video.poster} seed={video.id} glyph={false} decorative />
              </LensMedia>
              <motion.span className="play" aria-hidden="true" animate={{ scale: hover ? 1.14 : 1 }} transition={SNAP} />
            </span>
            <span className="video-card__label">
              {video.label}
              <span className="visually-hidden">. {UI.video.play}.</span>
            </span>
            <SwapText hot={hover} className="meta" idle={video.note} active={UI.video.play} />
          </>
        )}
      </TiltCard>
      <Drawer.Portal>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer drawer--narrow" aria-describedby={`consent-${video.id}`}>
          <div className="drawer__handle" aria-hidden="true" />
          <div className="drawer__body">
            <Drawer.Title className="drawer__title">{UI.video.consentTitle}</Drawer.Title>
            <p id={`consent-${video.id}`} className="prose">
              {UI.video.consentText}
            </p>
            <div className="drawer__foot">
              {src ? (
                <Magnetic className="btn btn--primary" dot onClick={start}>
                  {UI.video.consentPlay}
                </Magnetic>
              ) : null}
              <Magnetic className="btn btn--ghost" href={video.url} external onClick={() => setOpen(false)}>
                {UI.video.consentGo}
              </Magnetic>
              <Magnetic className="btn btn--ghost" onClick={() => setOpen(false)}>
                {UI.video.consentCancel}
              </Magnetic>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Timeline / list card: a date, a title, a sentence. Same shell as every other card. */
export function EntryCard({
  index,
  when,
  title,
  place,
  text,
  kind = "entry",
  whenRef,
  columns = 1,
}: {
  index: number;
  when: string;
  title: string;
  place?: string;
  text: string;
  kind?: "step" | "entry";
  /** The line on the home page aims at this element. */
  whenRef?: (el: HTMLElement | null) => void;
  columns?: number;
}) {
  return (
    <TiltCard index={index} kind={kind} className="card card--box entry" columns={columns} maxTilt={3}>
      {({ hover }) => (
        <>
          <span className="entry__head">
            <span className="meta step__when" ref={whenRef}>
              <SplitText by="char">{when}</SplitText>
            </span>
            {place ? <SwapText hot={hover} className="meta" idle={place} active={<span className="accent">{place}</span>} /> : null}
          </span>
          <h3 className="h3">{title}</h3>
          <p className="prose">{text}</p>
          <AnimatePresence>
            {hover ? (
              <motion.span
                className="entry__rule"
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                exit={{ scaleX: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 25 }}
              />
            ) : null}
          </AnimatePresence>
        </>
      )}
    </TiltCard>
  );
}

/** Registration crosses around a block — the frame device borrowed from print. */
export function Crosses({ children, className, mid = false }: { children: ReactNode; className?: string; mid?: boolean }) {
  return (
    <div className={className ? `crosses ${className}` : "crosses"}>
      {children}
      <span className="cross cross--tl" aria-hidden="true" />
      <span className="cross cross--tr" aria-hidden="true" />
      <span className="cross cross--bl" aria-hidden="true" />
      <span className="cross cross--br" aria-hidden="true" />
      {mid ? (
        <>
          <span className="cross cross--tm" aria-hidden="true" />
          <span className="cross cross--bm" aria-hidden="true" />
        </>
      ) : null}
    </div>
  );
}
