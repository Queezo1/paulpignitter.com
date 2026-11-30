import { useMemo, useRef, type ReactNode } from "react";
import type { PosterShape } from "./MotifSlot";
import { ParticleStage } from "./ParticleStage";
import { SplitText } from "./SplitText";
import { Crosses } from "./Cards";
import { Decode } from "./Premium";
import { usePublishMotifTarget, type MotifTarget } from "../motif/MotifTarget";
import type { SubpageMotifId } from "../motif/subpageMotif";
import { useRemeasureVersion } from "../lib/useRemeasureVersion";

/**
 * Head of a top-level page: huge title on the left, a text-free stage on the
 * right into which the ONE particle instance settles in this page's own shape.
 * The page does not render a motif — it only reports which shape it needs.
 */
export function PageHead({
  eyebrow,
  title,
  lead,
  motifId,
  shape,
  slotLabel,
  media,
  children,
}: {
  eyebrow: string;
  title: readonly string[];
  lead: string;
  /** Particle head: the motif of this page … */
  motifId?: SubpageMotifId;
  shape?: PosterShape;
  slotLabel?: string;
  /** … or a media head (e.g. the portrait) — then the page carries no particles. */
  media?: ReactNode;
  children?: ReactNode;
}) {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const version = useRemeasureVersion();
  const target = useMemo<MotifTarget | null>(() => (motifId ? { kind: "subpage", motifId, slotRef, version } : null), [motifId, version]);
  usePublishMotifTarget(target);
  return (
    <header className="container page-head">
      <div className="page-head__text">
        <span className="eyebrow" data-rv="up">
          <Decode text={eyebrow} />
        </span>
        <SplitText as="h1" className="h1">
          {title.map((line, i) => (
            <span key={line} className={i % 2 === 1 ? "line line--indent" : "line"}>
              {line}
            </span>
          ))}
        </SplitText>
        <p className="lead" data-rv="up">
          {lead}
        </p>
        {children}
      </div>
      <Crosses className="page-head__side">
        {motifId && shape ? (
          <ParticleStage ref={slotRef} id={motifId} shape={shape} label={slotLabel ?? ""} className="page-head__slot" />
        ) : (
          <div className="page-head__slot page-head__media">{media}</div>
        )}
      </Crosses>
    </header>
  );
}

/** Deep pages (project detail, legal, 404) carry no particle motif: content crossfade only. */
export function useNoMotif(): void {
  usePublishMotifTarget(null);
}
