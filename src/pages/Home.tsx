import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ParticleStage } from "../components/ParticleStage";
import { PathLine } from "../components/PathLine";
import { Reel } from "../components/Reel";
import { LaptopStage } from "../components/LaptopStage";
import { Marquee } from "../components/Effects";
import { SplitText } from "../components/SplitText";
import { SpringLink } from "../components/SpringLink";
import { Magnetic } from "../components/Interactions";
import { Crosses, EntryCard, ProjectCard, SkillCard } from "../components/Cards";
import { createHomeTimeline, type HomeTimeline } from "../lib/homeTimeline";
import { useRemeasureVersion } from "../lib/useRemeasureVersion";
import { measureHomeGeometry, measureHomeGeometrySliced } from "../motif/homeLayout";
import { usePublishMotifTarget, type MotifTarget } from "../motif/MotifTarget";
import { CV_PUBLISHED, FACTS, PROFILE, TIMELINE } from "../content/profile";
import { FEATURED } from "../content/projects";
import { SKILLS } from "../content/skills";
import { UI } from "../content/ui";
import { PORTRAIT } from "../content/media";
import { PlaceholderMedia } from "../components/PlaceholderMedia";
import { Curtain } from "../components/Details";
import { Decode, StatementLink } from "../components/Premium";

/** Headline lines as plain spans (SplitText splits their text into words). */
function lines(list: readonly string[]) {
  return list.map((line, i) => (
    <span key={line} className={i % 2 === 1 ? "line line--indent" : "line"}>
      {line}
    </span>
  ));
}

export function CvButton({ className = "btn btn--ghost" }: { className?: string }) {
  return CV_PUBLISHED ? (
    <Magnetic className={className} href={PROFILE.cvFile} download="Paul_Pignitter_CV.pdf">
      {UI.home.ctaCv}
    </Magnetic>
  ) : (
    <Magnetic className={className} href={`mailto:${PROFILE.email}?subject=${encodeURIComponent(UI.contact.cvSubject)}`}>
      {UI.home.ctaCvRequest}
    </Magnetic>
  );
}

/**
 * Home — choreography as in TRANSITIONS_STORYBOARD.md. The medium changes on
 * purpose from section to section:
 * particles (knight → search tree) → the path line with timeline cards →
 * project cards with a liquid lens → a velocity marquee → skill cards →
 * a looping ribbon that ends in a growing reel block → particles again.
 */
export function Home() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<(HTMLElement | null)[]>([]);
  const [timeline, setTimeline] = useState<HomeTimeline | null>(null);
  const version = useRemeasureVersion();
  const [layoutVersion, setLayoutVersion] = useState(0);

  // THE one scroll driver. Destroyed explicitly when the page is left.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const tl = createHomeTimeline(root);
    setTimeline(tl);
    return () => {
      tl.destroy();
      setTimeline(null);
    };
  }, []);

  // Height changes (fonts, reveals) → refresh ScrollTrigger and re-measure the motif.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let last = root.offsetHeight;
    let frame: number | null = null;
    const ro = new ResizeObserver(() => {
      if (root.offsetHeight === last) return;
      last = root.offsetHeight;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        ScrollTrigger.refresh();
        setLayoutVersion((v) => v + 1);
      });
    });
    ro.observe(root);
    return () => {
      ro.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);

  const target = useMemo<MotifTarget | null>(() => {
    if (!timeline) return null;
    return {
      kind: "home",
      measure: (count: number) => measureHomeGeometry(count),
      measureSliced: (count: number) => measureHomeGeometrySliced(count),
      version: version + layoutVersion,
      progressRef: timeline.progressRef,
      velocityRef: timeline.velocityRef,
      subscribeProgress: timeline.subscribe,
    };
  }, [timeline, version, layoutVersion]);
  usePublishMotifTarget(target);

  return (
    <div ref={rootRef} data-home>
      {/* ── 1 · Hero: particles ───────────────────────────────────── */}
      <section className="container hero" aria-labelledby="hero-title">
        <div className="hero__text">
          <span className="eyebrow" data-rv="up">
            <Decode text={UI.home.eyebrow} />
          </span>
          <SplitText as="h1" id="hero-title" className="display">
            {lines(UI.home.title)}
          </SplitText>
          <p className="lead" data-rv="up" style={{ maxWidth: "40ch" }}>
            {UI.home.intro}
          </p>
          <div className="row" data-rv="up">
            <Magnetic className="btn btn--primary" to="/work" dot>
              {UI.home.ctaWork}
            </Magnetic>
            <CvButton />
          </div>
        </div>
        <div className="hero__side">
          <Crosses mid>
            <ParticleStage id="hero" shape="knight" label={UI.home.knightLabel} className="hero__stage" />
          </Crosses>
          <div className="hero__foot meta" aria-hidden="true">
            <span>{UI.home.scroll}</span>
            <span>{UI.home.contactHint}</span>
          </div>
        </div>
      </section>

      {/* ── 2 · Statement + facts: particles ──────────────────────── */}
      <section className="container section" aria-labelledby="statement-title">
        <div className="statement">
          {/* Real 3D: the laptop takes the particles in and opens while this section scrolls by. */}
          <LaptopStage timeline={timeline} className="statement__slot" />
          <div className="statement__text">
            <span className="eyebrow" data-rv="up">
              <Decode text={UI.home.statementEyebrow} />
            </span>
            {/* Photo: one file, shared with /about (src/content/media.ts). */}
            <div className="who">
              <Curtain className="who__photo">
                <PlaceholderMedia media={PORTRAIT} seed="portrait" hint="knight" className="media--portrait" sizes="(min-width: 900px) 120px, 96px" />
              </Curtain>
              <p className="who__name" data-rv="up">
                <b>{PROFILE.name}</b>
                <span className="meta">{PROFILE.location}</span>
              </p>
            </div>
            <SplitText as="h2" id="statement-title" className="h2">
              {lines(UI.home.statementTitle)}
            </SplitText>
            <p className="lead" data-rv="up" style={{ maxWidth: "38ch" }}>
              {UI.home.statement}
            </p>
            <div data-rv="up">
              <SpringLink to="/about" className="link-arrow">
                {UI.about.eyebrow} →
              </SpringLink>
            </div>
          </div>
        </div>
        <dl className="facts" data-count={FACTS.length}>
          {FACTS.map((fact) => (
            <div key={fact.value} className="fact" data-rv="up">
              <dt className="fact__value">
                <SplitText by="char">{fact.value}</SplitText>
              </dt>
              <dd className="fact__label">{fact.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ── 3–5 · The path line: timeline, work, skills (particles at 0) ── */}
      <div className="container pen-track" data-pen-track ref={trackRef}>
        <div className="pen-track__gutter" aria-hidden="true">
          <div className="pen-track__rail" data-pen-rail />
          <PathLine timeline={timeline} trackRef={trackRef} nodeRefs={nodeRefs} />
        </div>
        <div className="pen-track__content">
          <section aria-labelledby="path-title">
            <div className="section-head">
              <span className="eyebrow" data-rv="up">
                <Decode text={UI.home.pathEyebrow} />
              </span>
              <SplitText as="h2" id="path-title" className="h2">
                {lines(UI.home.pathTitle)}
              </SplitText>
            </div>
            <ol className="path__steps">
              {TIMELINE.map((step, i) => (
                <li key={step.title}>
                  <EntryCard
                    index={i}
                    kind="step"
                    columns={2}
                    when={step.when}
                    title={step.title}
                    text={step.text}
                    whenRef={(el) => {
                      nodeRefs.current[i] = el;
                    }}
                  />
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="work-title" id="work">
            <div className="section-head section-head--work">
              <SplitText as="h2" id="work-title" className="h1">
                {UI.home.workTitle}
              </SplitText>
              <p className="prose" data-rv="up">
                {UI.home.workIntro}
              </p>
            </div>
            <div className="work-grid">
              {FEATURED.map((project, i) => (
                <ProjectCard key={project.slug} project={project} index={i} number={String(i + 1).padStart(2, "0")} />
              ))}
            </div>
            <div style={{ marginTop: "var(--s-8)" }} data-rv="up">
              <StatementLink to="/work">{UI.home.workAll}</StatementLink>
            </div>
          </section>

          <section aria-labelledby="skills-title">
            <div className="section-head">
              <span className="eyebrow" data-rv="up">
                <Decode text={UI.home.skillsEyebrow} />
              </span>
              <SplitText as="h2" id="skills-title" className="h2">
                {lines(UI.home.skillsTitle)}
              </SplitText>
              <p className="prose" data-rv="up">
                {UI.home.skillsIntro}
              </p>
            </div>
            <div className="skill-grid">
              {SKILLS.map((group, i) => (
                <SkillCard key={group.id} group={group} index={i} />
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* ── Velocity marquee: its own medium between the line and the reel ── */}
      <Marquee items={UI.home.marquee} />

      {/* ── 6 · Beyond code: ribbon → growing reel block ──────────── */}
      <div className="container">
        <Reel timeline={timeline} />
      </div>

      {/* ── 7 · Contact: the particles return ─────────────────────── */}
      <section className="container contact" aria-labelledby="contact-title">
        <div className="contact__text">
          <span className="eyebrow" data-rv="up">
            <Decode text={UI.home.contactEyebrow} />
          </span>
          <SplitText as="h2" id="contact-title" className="h2">
            {lines(UI.home.contactTitle)}
          </SplitText>
          <p className="lead" data-rv="up" style={{ maxWidth: "36ch" }}>
            {UI.home.contactText}
          </p>
          <div className="row" data-rv="up">
            <Magnetic className="btn btn--primary" href={`mailto:${PROFILE.email}`} dot>
              {UI.nav.talk}
            </Magnetic>
            <Magnetic className="btn btn--ghost" href={PROFILE.links.linkedin} external>
              {UI.contact.linkedin}
            </Magnetic>
          </div>
        </div>
        <div className="contact__side">
          <Crosses mid>
            <ParticleStage id="contact" shape="constellation" label={UI.home.constellationLabel} className="contact__stage" />
          </Crosses>
          <div className="hero__foot meta" aria-hidden="true">
            <span>{UI.home.contactHint}</span>
            <span>●</span>
          </div>
        </div>
      </section>
    </div>
  );
}
