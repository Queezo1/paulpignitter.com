import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useScroll, useSpring } from "motion/react";
import { useReducedMotion } from "../lib/springGestures";
import { useRevealOnce } from "../lib/useRevealOnce";
import { Decode } from "./Premium";
import { SplitText } from "./SplitText";
import type { ProjectDecision, ProjectFact } from "../content/types";

/* ==========================================================================
   Casefile — how a project page is read:

     FactsStrip     the numbers of a project; they count up once
     Chapters       the text column with a rail beside it: the number and
                    name of the chapter being read, and the reading progress
     Decisions      numbered decisions, each with its reason

   The text itself never moves while it is being read: everything here
   happens beside it or once, when a block scrolls in.
   ========================================================================== */

// ------------------------------------------------------------------ FactsStrip

/** One number: counts up the first time it is seen. */
function Fact({ fact, index }: { fact: ProjectFact; index: number }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const outRef = useRef<HTMLSpanElement | null>(null);
  const shown = useRevealOnce(ref, 0.5);
  const match = /\d[\d,]*/.exec(fact.value);
  useEffect(() => {
    const out = outRef.current;
    if (!shown || reduced || !match || !out) return;
    const target = Number(match[0].replace(/,/g, ""));
    const before = fact.value.slice(0, match.index);
    const after = fact.value.slice(match.index + match[0].length);
    const grouped = match[0].includes(",");
    const controls = animate(0, target, {
      // A critically damped run to the exact value: no overshoot, no long tail of "almost there".
      duration: 1.3,
      ease: [0.16, 1, 0.3, 1],
      delay: index * 0.09,
      onComplete: () => {
        out.textContent = fact.value;
      },
      onUpdate: (v) => {
        const n = Math.min(target, Math.max(0, Math.round(v)));
        out.textContent = before + (grouped ? n.toLocaleString("en-US") : String(n)) + after;
      },
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when the number appears
  }, [shown, reduced]);
  return (
    <div ref={ref} className="figure" data-figure data-in={shown ? "true" : undefined} style={{ ["--i" as string]: index }}>
      <dd className="figure__value">
        <span className="visually-hidden">{fact.value}</span>
        <span ref={outRef} aria-hidden="true">
          {fact.value}
        </span>
      </dd>
      <dt className="meta figure__label">{fact.label}</dt>
    </div>
  );
}

export function FactsStrip({ facts, label }: { facts: ProjectFact[]; label: string }) {
  if (!facts.length) return null;
  return (
    <dl className="figures" aria-label={label} data-count={facts.length}>
      {facts.map((fact, i) => (
        <Fact key={fact.label} fact={fact} index={i} />
      ))}
    </dl>
  );
}

// ------------------------------------------------------------------ Chapters

export interface Chapter {
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * The reading column of a project. On wide screens a rail sticks beside the
 * text: the number of the chapter on the reading line, set large, its name, and
 * a line that fills with the reading progress. On narrow screens the rail is gone and every chapter
 * carries its own number.
 */
export function Chapters({ chapters }: { chapters: Chapter[] }) {
  const reduced = useReducedMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);

  // Which chapter sits on the reading line (45 % of the viewport height)?
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const line = window.innerHeight * 0.45;
      const parts = host.querySelectorAll<HTMLElement>("[data-chapter]");
      let current = 0;
      parts.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= line) current = i;
      });
      setActive(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [chapters.length]);

  const { scrollYProgress } = useScroll({ target: hostRef, offset: ["start 45%", "end 45%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 26 });
  const current = chapters[Math.min(active, chapters.length - 1)];

  return (
    <div ref={hostRef} className="case" data-case data-active-chapter={active}>
      <aside className="case__rail" aria-hidden="true">
        <div className="case__rail-inner">
          {/* An odometer: the digit rolls to the next chapter on a spring, in both directions. */}
          <span className="case__no" data-case-no={String(active + 1).padStart(2, "0")}>
            <span>0</span>
            <span className="case__roll">
              <motion.span
                className="case__digits"
                initial={false}
                animate={{ y: `${(-active * 100) / chapters.length}%` }}
                transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 22, mass: 0.9 }}
              >
                {chapters.map((c, i) => (
                  <span key={c.id}>{i + 1}</span>
                ))}
              </motion.span>
            </span>
          </span>
          <span className="meta case__count">
            {String(active + 1).padStart(2, "0")} / {String(chapters.length).padStart(2, "0")}
          </span>
          <span className="case__name" key={current?.id}>
            {current ? <Decode text={current.label} /> : null}
          </span>
          <span className="case__track">
            <motion.span className="case__fill" style={{ scaleY: reduced ? 1 : progress }} />
          </span>
        </div>
      </aside>
      <div className="case__flow">
        {chapters.map((chapter, i) => (
          <section key={chapter.id} className="chapter" data-chapter={chapter.id} data-current={i === active ? "true" : undefined}>
            <h2 className="chapter__head" data-rv="up">
              <span className="meta chapter__no">{String(i + 1).padStart(2, "0")}</span>
              <span className="meta">{chapter.label}</span>
            </h2>
            {chapter.content}
          </section>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Decisions

export function Decisions({ items }: { items: ProjectDecision[] }) {
  return (
    <ol className="decisions">
      {items.map((item, i) => (
        <li key={item.title} className="decision" data-rv="up" data-decision>
          <span className="meta decision__no">{String.fromCharCode(65 + i)}</span>
          <div className="decision__body">
            <SplitText as="h3" className="decision__title">
              {item.title}
            </SplitText>
            <p>{item.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
