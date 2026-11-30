import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { PageHead, useNoMotif } from "../components/PageHead";
import { ProjectCard } from "../components/Cards";
import { Curtain, ExpandCover, IndexList } from "../components/Details";
import { Decode, InvertPanel, useSpot } from "../components/Premium";
import { Chapters, Decisions, FactsStrip, type Chapter } from "../components/Casefile";
import { AiLabel, PlaceholderMedia, needsAiLabel } from "../components/PlaceholderMedia";
import { SplitText } from "../components/SplitText";
import { SpringLink } from "../components/SpringLink";
import { Magnetic, useMouseHot } from "../components/Interactions";
import { SPRING, useReducedMotion } from "../lib/springGestures";
import { PROJECTS, STATUS_LABEL, categoryLine, neighbours, projectBySlug } from "../content/projects";
import { UI } from "../content/ui";
import { NotFound } from "./Misc";

const LAYOUT_SPRING = { type: "spring" as const, stiffness: 200, damping: 25 };

/**
 * /work — every project, generated from `src/content/projects`.
 * Own effect of this page: the filter. Cards do not pop in and out, they
 * travel to their new place on a spring (Motion layout animation) while the
 * active pill slides between the filters.
 */
export function Work() {
  // Filters are derived from the data: the first category of every project.
  const filters = useMemo(() => Array.from(new Set(PROJECTS.map((p) => p.categories[0]))), []);
  const [filter, setFilter] = useState<string | null>(null);
  const shown = filter ? PROJECTS.filter((p) => p.categories[0] === filter) : PROJECTS;
  return (
    <>
      <PageHead eyebrow={UI.work.eyebrow} title={[UI.work.title]} lead={UI.work.intro} motifId="board" shape="board" slotLabel={UI.work.gridLabel}>
        <span className="meta" data-rv="up">
          <Decode text={UI.work.count(PROJECTS.length)} />
        </span>
      </PageHead>
      <section className="container" aria-label={UI.work.title} style={{ paddingBottom: "var(--s-9)" }}>
        <LayoutGroup>
          <div className="filters" role="group" aria-label={UI.work.filterLabel} data-rv="up">
            {[null, ...filters].map((f) => {
              const active = f === filter;
              return (
                <button key={f ?? "all"} type="button" className="filter" aria-pressed={active} onClick={() => setFilter(f)}>
                  {active ? <motion.span layoutId="filter-pill" className="filter__pill" transition={SPRING} /> : null}
                  <span>{f ?? UI.work.filterAll}</span>
                </button>
              );
            })}
          </div>
          <div className="work-grid" data-work-grid>
            <AnimatePresence mode="popLayout" initial={false}>
              {shown.map((project, i) => (
                <motion.div
                  key={project.slug}
                  layout
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={LAYOUT_SPRING}
                >
                  <ProjectCard project={project} index={i} number={String(PROJECTS.indexOf(project) + 1).padStart(2, "0")} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </LayoutGroup>
      </section>
      {/* Second effect of this page: the index with a preview that leans in on hover. */}
      <div className="container" style={{ paddingBottom: "var(--s-10)" }}>
      <InvertPanel labelledBy="index-title" className="invert--pad">
        <div className="section-head">
          <span className="eyebrow" data-rv="up">
            <Decode text={UI.work.indexEyebrow} />
          </span>
          <SplitText as="h2" id="index-title" className="h2">
            {UI.work.indexTitle}
          </SplitText>
        </div>
        <IndexList projects={PROJECTS} label={UI.work.indexLabel} />
      </InvertPanel>
      </div>
    </>
  );
}

function NextProject({ slug }: { slug: string }) {
  const pair = neighbours(slug);
  const { hot, handlers } = useMouseHot();
  const reduced = useReducedMotion();
  const spot = useSpot();
  // The shader (its own WebGL context) starts only when the block comes near the window.
  const blockRef = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = blockRef.current;
    if (!el) return;
    setNear(false);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "40% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [slug]);
  if (!pair) return null;
  const { next, previous } = pair;
  // The whole cover of the next project fills the block, drawn by the cover shader in that project's own manner.
  const cover = next.cover.isPlaceholder ? null : next.cover;
  return (
    <section ref={blockRef} className="container" aria-label={UI.project.next} style={{ paddingBottom: "var(--s-9)" }}>
      <motion.div animate={{ scale: hot && !reduced ? 0.985 : 1 }} transition={LAYOUT_SPRING}>
        <Link to={`/work/${next.slug}`} className="next spot" data-next-project={next.slug} data-next-cover={cover ? "true" : "false"} {...handlers} {...spot}>
          {cover ? (
            <span className="next__cover" aria-hidden="true">
              <PlaceholderMedia media={cover} seed={next.slug} hint={next.motifHint} accent={next.accent} decorative label={false} fx={near ? next.coverFx : undefined} sizes="(min-width: 1400px) 1320px, 94vw" />
              <span className="next__shade" />
            </span>
          ) : (
            <motion.span
              className="next__glow"
              aria-hidden="true"
              animate={{ opacity: hot ? 1 : 0.55, x: hot && !reduced ? -60 : 0, scale: hot && !reduced ? 1.15 : 1 }}
              transition={{ type: "spring", stiffness: 100, damping: 20 }}
            />
          )}
          {cover && needsAiLabel(cover) ? <AiLabel /> : null}
          <span className="row" style={{ justifyContent: "space-between" }}>
            <span className="meta">{UI.project.next}</span>
            <span className="meta">{categoryLine(next)}</span>
          </span>
          <span className="next__title">
            {next.title}{" "}
            <motion.span aria-hidden="true" style={{ display: "inline-block" }} animate={{ x: hot && !reduced ? 14 : 0 }} transition={SPRING}>
              →
            </motion.span>
          </span>
        </Link>
      </motion.div>
      <div className="row" style={{ justifyContent: "space-between", marginTop: "var(--s-5)" }}>
        <SpringLink to={`/work/${previous.slug}`} className="link-arrow" data-previous-project={previous.slug}>
          ← {UI.project.previous}: {previous.title}
        </SpringLink>
        <SpringLink to="/work" className="link-arrow">
          {UI.project.back}
        </SpringLink>
      </div>
    </section>
  );
}

/**
 * /work/:slug — one project. Deep page: no particle motif, CSS crossfade only.
 * Own effect: the cover moves slower than the page and eases out of a zoom.
 */
export function ProjectDetail() {
  useNoMotif();
  const { slug } = useParams();
  const project = projectBySlug(slug);
  useEffect(() => {
    if (project) document.title = UI.site.projectTitle(project.title);
  }, [project]);
  if (slug && slug !== slug.toLowerCase()) return <Navigate to={`/work/${slug.toLowerCase()}`} replace />;
  if (!project) return <NotFound message={UI.project.notFound} />;

  const text = (p: string) => (
    <p className="chapter__text" data-rv="up">
      {p}
    </p>
  );
  const chapters: Chapter[] = [
    { id: "idea", label: UI.project.idea, content: text(project.description.idea) },
    { id: "solution", label: UI.project.solution, content: text(project.description.solution) },
  ];
  if (project.decisions?.length) chapters.push({ id: "decisions", label: UI.project.decisions, content: <Decisions items={project.decisions} /> });
  if (project.description.learnings) chapters.push({ id: "learnings", label: UI.project.learnings, content: text(project.description.learnings) });
  chapters.push({
    id: "highlights",
    label: UI.project.highlights,
    content: (
      <ul className="highlights">
        {project.highlights.map((item, i) => (
          <li key={item} data-rv="up">
            <span className="meta">{String(i + 1).padStart(2, "0")}</span>
            {item}
          </li>
        ))}
      </ul>
    ),
  });
  const links = project.links;
  const hasLinks = Boolean(links.github || links.live || links.demo || links.writeup);

  return (
    <article>
      <header className="container project-head">
        <SpringLink to="/work" className="link-arrow" data-rv="up">
          ← {UI.project.back}
        </SpringLink>
        <span className="meta" data-rv="up">
          {categoryLine(project)}
        </span>
        <SplitText as="h1" className="h1">
          {project.title}
        </SplitText>
        <p className="lead" data-rv="up" style={{ maxWidth: "46ch" }}>
          {project.summary}
        </p>
        <div className="row" data-rv="up">
          {links.github ? (
            <Magnetic className="btn btn--primary" href={links.github} external dot>
              {UI.project.github}
            </Magnetic>
          ) : null}
          {links.live ? (
            <Magnetic className={links.github ? "btn btn--ghost" : "btn btn--primary"} href={links.live} external dot={!links.github}>
              {UI.project.live}
            </Magnetic>
          ) : null}
          {links.demo ? (
            <Magnetic className="btn btn--ghost" href={links.demo} external>
              {UI.project.demo}
            </Magnetic>
          ) : null}
          {links.writeup ? (
            <Magnetic className="btn btn--ghost" href={links.writeup} external>
              {UI.project.writeup}
            </Magnetic>
          ) : null}
          {!hasLinks ? <span className="meta">{UI.project.noLinks}</span> : null}
        </div>
      </header>

      <div className="container">
        <div className="project-cover">
          <ExpandCover>
            <PlaceholderMedia media={{ ...project.cover, ratio: "16 / 8" }} seed={project.slug} hint={project.motifHint} accent={project.accent} eager label={false} fx={project.coverFx} sizes="(min-width: 1400px) 1320px, 94vw" />
          </ExpandCover>
          {needsAiLabel(project.cover) ? <AiLabel /> : null}
        </div>
        <dl className="meta-bar">
          <div data-rv="up">
            <dt className="meta">{UI.project.year}</dt>
            <dd>{project.year ?? UI.project.yearUnknown}</dd>
          </div>
          <div data-rv="up">
            <dt className="meta">{UI.project.role}</dt>
            <dd>{project.role}</dd>
          </div>
          <div data-rv="up">
            <dt className="meta">{UI.project.stack}</dt>
            <dd>{project.stack.join(" · ")}</dd>
          </div>
          <div data-rv="up">
            <dt className="meta">{UI.project.status}</dt>
            <dd>{STATUS_LABEL[project.status]}</dd>
          </div>
        </dl>

        {project.facts?.length ? <FactsStrip facts={project.facts} label={UI.project.facts} /> : null}

        <div className="project-body">
          <Chapters chapters={chapters} />
          {project.gallery.length ? (
            <section aria-label={UI.project.gallery} className="gallery">
              {project.gallery.map((image, i) => (
                <Curtain key={image.src} delay={i * 120}>
                  <PlaceholderMedia media={image} seed={`${project.slug}-${i}`} hint={project.motifHint} accent={project.accent} caption={String(i + 1).padStart(2, "0")} />
                </Curtain>
              ))}
            </section>
          ) : null}
        </div>
      </div>

      <NextProject slug={project.slug} />
    </article>
  );
}
