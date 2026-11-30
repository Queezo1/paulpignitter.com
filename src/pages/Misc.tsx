import { useEffect } from "react";
import { PageHead, useNoMotif } from "../components/PageHead";
import { EntryCard, SkillCard } from "../components/Cards";
import { PlaceholderMedia } from "../components/PlaceholderMedia";
import { ExternalLink, Magnetic, copyEmail } from "../components/Interactions";
import { SplitText } from "../components/SplitText";
import { ScrollWords } from "../components/Effects";
import { Curtain } from "../components/Details";
import { HoldButton, InvertPanel, SpotText, StackCards } from "../components/Premium";
import { PORTRAIT } from "../content/media";
import { CvButton } from "./Home";
import { CV_PUBLISHED, EDUCATION, EXPERIENCE, LANGUAGES, OTHER, PROFILE } from "../content/profile";
import { SKILLS } from "../content/skills";
import { UI } from "../content/ui";

/** /about — story, education, experience, skills, languages, CV. */
export function About() {
  return (
    <>
      <PageHead
        eyebrow={UI.about.eyebrow}
        title={UI.about.title}
        lead={UI.about.lead}
        media={
          <Curtain>
            <PlaceholderMedia media={PORTRAIT} seed="portrait" hint="knight" eager className="media--portrait" fx="develop" sizes="(min-width: 900px) 34vw, 92vw" />
          </Curtain>
        }
      />
      <div className="container">
        <section className="about-intro about-intro--text">
          <div className="stack">
            {/* Own effect of this page: the story is "read" by the scroll, word by word. */}
            <ScrollWords text={UI.about.story} className="about__story" />
            <div className="row" data-rv="up">
              <CvButton className="btn btn--primary" />
              <Magnetic className="btn btn--ghost" to="/work">
                {UI.home.ctaWork}
              </Magnetic>
            </div>
            <p className="meta" data-rv="up">
              {UI.about.cvTitle} · {CV_PUBLISHED ? UI.about.cvText : UI.about.cvRequestText}
            </p>
          </div>
        </section>

        <section className="block" aria-labelledby="edu-title">
          <h2 id="edu-title" className="h3">
            {UI.about.education}
          </h2>
          <div className="entries">
            {EDUCATION.map((e, i) => (
              <EntryCard key={e.title} index={i} when={e.when} title={e.title} place={e.place} text={e.text} />
            ))}
          </div>
        </section>

        {/* Own effect of this page: a dark panel opens, the stations pin and stack. */}
        <InvertPanel className="block" labelledBy="exp-title">
          <h2 id="exp-title" className="h3">
            {UI.about.experience}
          </h2>
          <StackCards>
            {EXPERIENCE.map((e, i) => (
              <EntryCard key={e.title} index={i} when={e.when} title={e.title} place={e.place} text={e.text} />
            ))}
          </StackCards>
        </InvertPanel>

        <section className="block" aria-labelledby="skills-title" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
          <h2 id="skills-title" className="h3">
            {UI.about.skills}
          </h2>
          <div className="skill-grid" style={{ marginTop: 0 }}>
            {SKILLS.map((group, i) => (
              <SkillCard key={group.id} group={group} index={i} />
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="lang-title">
          <h2 id="lang-title" className="h3">
            {UI.about.languages}
          </h2>
          <dl className="pairs">
            {LANGUAGES.map((l) => (
              <div key={l.name} className="pair" data-rv="up">
                <dt className="meta">{l.level}</dt>
                <dd>
                  <b>{l.name}</b>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="block" aria-labelledby="other-title" style={{ marginBottom: "var(--s-9)" }}>
          <h2 id="other-title" className="h3">
            {UI.about.other}
          </h2>
          <ul className="stack stack--s">
            {OTHER.map((item) => (
              <li key={item} className="prose" data-rv="up">
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

/** /contact — email first, then the profiles. No form, so nothing is collected. */
export function Contact() {
  return (
    <>
      <PageHead eyebrow={UI.contact.eyebrow} title={UI.contact.title} lead={UI.contact.lead} motifId="plane" shape="plane" slotLabel={UI.contact.planeLabel} />
      <div className="container" style={{ paddingBottom: "var(--s-10)" }}>
        <section className="stack" aria-label={UI.contact.email} style={{ paddingBottom: "var(--s-8)", alignItems: "flex-start" }}>
          <span className="meta" data-rv="up">
            {UI.contact.email}
          </span>
          {/* Own effects of this page: a lens of accent colour inside the address, and a press-and-hold disc. */}
          <div className="mail-row">
            <a className="mail" href={`mailto:${PROFILE.email}`} data-rv="up">
              <SpotText text={PROFILE.email} />
            </a>
            <HoldButton label={UI.contact.hold} doneLabel={UI.contact.holdDone} hint={UI.contact.holdHint} onDone={copyEmail} />
          </div>
          <div className="row" data-rv="up">
            <Magnetic className="btn btn--primary" href={`mailto:${PROFILE.email}`} dot>
              {UI.contact.write}
            </Magnetic>
            <CvButton />
          </div>
        </section>
        <dl className="contact-grid">
          <div className="stack stack--s" data-rv="up">
            <dt className="meta">{UI.contact.elsewhere}</dt>
            <dd className="stack stack--s" style={{ alignItems: "flex-start" }}>
              <ExternalLink href={PROFILE.links.github}>{UI.contact.github}</ExternalLink>
              <ExternalLink href={PROFILE.links.linkedin}>{UI.contact.linkedin}</ExternalLink>
              <ExternalLink href={PROFILE.links.tiktok}>{UI.contact.tiktok}</ExternalLink>
            </dd>
          </div>
          <div className="stack stack--s" data-rv="up">
            <dt className="meta">{UI.contact.location}</dt>
            <dd className="h3">{PROFILE.location}</dd>
          </div>
          <div className="stack stack--s" data-rv="up">
            <dt className="meta">{UI.contact.availability}</dt>
            <dd className="h3">{UI.contact.availabilityText}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}

interface LegalSection {
  readonly h: string;
  readonly p: readonly string[];
}

function Legal({ title, sections }: { title: string; sections: readonly LegalSection[] }) {
  useNoMotif();
  return (
    <div className="container legal">
      <SplitText as="h1" className="h2">
        {title}
      </SplitText>
      {sections.map((s) => (
        <section key={s.h}>
          <h2 className="h3">{s.h}</h2>
          {s.p.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      ))}
    </div>
  );
}

export function Imprint() {
  return <Legal title={UI.legal.imprintTitle} sections={UI.legal.imprint} />;
}

export function Privacy() {
  return <Legal title={UI.legal.privacyTitle} sections={UI.legal.privacy} />;
}

export function NotFound({ message }: { message?: string }) {
  useNoMotif();
  useEffect(() => {
    document.title = UI.site.notFoundTitle;
  }, []);
  return (
    <div className="container nf">
      <p className="nf__code" aria-hidden="true">
        <SpotText text={UI.notFound.code} />
      </p>
      <SplitText as="h1" className="h2">
        {UI.notFound.title}
      </SplitText>
      <p className="lead">{message ?? UI.notFound.text}</p>
      <div className="row">
        <Magnetic className="btn btn--primary" to="/" dot>
          {UI.notFound.home}
        </Magnetic>
        <Magnetic className="btn btn--ghost" to="/work">
          {UI.notFound.work}
        </Magnetic>
      </div>
    </div>
  );
}
