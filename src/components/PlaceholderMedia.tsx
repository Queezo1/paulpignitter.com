import type { CSSProperties } from "react";
import type { CoverFx, MediaItem, MotifHint } from "../content/types";
import { ShaderCover } from "./ShaderCover";
import { hash01 } from "../motif/projection";
import { UI } from "../content/ui";
import { knightOutlinePath } from "../motif/shapes";

const KNIGHT_PATH = knightOutlinePath();

/**
 * PlaceholderMedia — the ONE place where images enter the site.
 *
 * `isPlaceholder: false` → the real image, with its aspect ratio reserved.
 * `isPlaceholder: true`  → generated artwork in the site's own language (dark
 * field, accent glow, grid, grain and a glyph), in exactly the same box, so
 * nothing moves when the real image arrives. Nothing is requested from `src`.
 *
 * The "PLACEHOLDER" tag is visible in development only; every placeholder
 * carries `data-placeholder="true"` so tooling can list what is still missing
 * (see PLACEHOLDERS.md).
 */
function seedOf(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 100000;
  return h;
}

function Glyph({ hint }: { hint: MotifHint }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, vectorEffect: "non-scaling-stroke" as const };
  switch (hint) {
    case "knight":
      return (
        <svg className="ph__glyph" viewBox="0 0 100 100" aria-hidden="true">
          <path {...common} strokeLinejoin="round" d={KNIGHT_PATH} />
          <circle {...common} cx="31" cy="30" r="2.6" />
        </svg>
      );
    case "tree":
      return (
        <svg className="ph__glyph" viewBox="0 0 100 100" aria-hidden="true">
          <path {...common} d="M50 10 18 50M50 10v40M50 10l32 40M18 50 8 90M18 50v40M18 50l10 40M50 50 40 90M50 50v40M50 50l10 40M82 50 72 90" />
          <path {...common} strokeDasharray="2 3" d="M82 50v40M82 50l10 40" />
          {[
            [50, 10, 5],
            [18, 50, 4],
            [50, 50, 4],
            [82, 50, 4],
            [8, 90, 2.6],
            [18, 90, 2.6],
            [28, 90, 2.6],
            [40, 90, 2.6],
            [50, 90, 2.6],
            [60, 90, 2.6],
            [72, 90, 2.6],
          ].map(([cx, cy, r]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="currentColor" />
          ))}
        </svg>
      );
    case "constellation":
      return (
        <svg className="ph__glyph" viewBox="0 0 100 100" aria-hidden="true">
          <ellipse {...common} cx="50" cy="50" rx="44" ry="17" transform="rotate(-18 50 50)" />
          <ellipse {...common} cx="50" cy="50" rx="33" ry="14" transform="rotate(28 50 50)" />
          <ellipse {...common} cx="50" cy="50" rx="20" ry="9" transform="rotate(-8 50 50)" />
          <path {...common} d="M50 50 12 62M50 50l30-24M50 50l20 26M50 50 30 38" />
          <circle cx="50" cy="50" r="6" fill="currentColor" />
          {[
            [12, 62],
            [80, 26],
            [70, 76],
            [30, 38],
            [88, 44],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3" fill="currentColor" />
          ))}
        </svg>
      );
    case "grid":
      return (
        <svg className="ph__glyph" viewBox="0 0 100 100" aria-hidden="true">
          {[20, 40, 60, 80].map((v) => (
            <path key={v} {...common} d={`M${v} 8v84M8 ${v}h84`} />
          ))}
          <rect {...common} x="8" y="8" width="84" height="84" rx="4" />
          <rect x="20" y="20" width="20" height="20" fill="currentColor" opacity="0.85" />
          <rect x="60" y="40" width="20" height="20" fill="currentColor" opacity="0.55" />
          <rect x="40" y="60" width="20" height="20" fill="currentColor" opacity="0.3" />
        </svg>
      );
    case "signal":
      return (
        <svg className="ph__glyph" viewBox="0 0 100 100" aria-hidden="true">
          {[14, 26, 38, 50].map((r) => (
            <path key={r} {...common} d={`M${50 - r} 62a${r} ${r} 0 0 1 ${2 * r} 0`} />
          ))}
          <circle cx="50" cy="62" r="5" fill="currentColor" />
          <path {...common} d="M20 80h60M30 88h40" />
        </svg>
      );
    case "window":
      return (
        <svg className="ph__glyph" viewBox="0 0 100 100" aria-hidden="true">
          <rect {...common} x="8" y="16" width="84" height="68" rx="6" />
          <path {...common} d="M8 30h84M20 44h36M20 54h52M20 64h24" />
          <circle cx="16" cy="23" r="1.8" fill="currentColor" />
          <circle cx="23" cy="23" r="1.8" fill="currentColor" />
        </svg>
      );
  }
}

/**
 * Smaller versions of an image, by file-name convention (written by
 * the image preparation scripts).
 */
export function imageVariants(src: string): { src: string; width: number }[] | null {
  if (src.endsWith("/cover.webp")) {
    return [640, 960, 1280].map((w) => ({ src: src.replace("/cover.webp", `/cover-${w}.webp`), width: w })).concat({ src, width: 2000 });
  }
  if (src.endsWith("/portrait.jpg")) {
    return [
      { src: src.replace("/portrait.jpg", "/portrait-480.jpg"), width: 480 },
      { src, width: 768 },
    ];
  }
  return null;
}

/** Visible notice on every image made with an AI image generator. */
export function AiLabel() {
  return (
    <span className="media__ai" data-ai-label>
      {UI.media.aiLabel}
    </span>
  );
}

/** Does this media item need the notice? */
export function needsAiLabel(media: MediaItem): boolean {
  return Boolean(media.aiGenerated) && !media.isPlaceholder;
}

interface Props {
  media: MediaItem;
  /** Stable text (slug, id) the artwork is derived from. */
  seed: string;
  hint?: MotifHint;
  /** Small mono caption in the corner of the artwork. */
  caption?: string;
  accent?: string;
  className?: string;
  /** Decorative use next to a text alternative: hide from assistive tech. */
  decorative?: boolean;
  eager?: boolean;
  /**
   * `false` when the caller draws the AI label itself — needed wherever the image sits
   * inside a zoomed or moving layer, so the label stays fully readable in the fixed frame.
   */
  label?: boolean;
  /** `false` leaves the artwork without a glyph (video posters carry a play button instead). */
  glyph?: boolean;
  /** Draws the real image through the cover shader with this reveal (project detail page). */
  fx?: CoverFx;
  /** How wide the image is shown (the `sizes` attribute). Default: a card in the two-column grid. */
  sizes?: string;
}

export function PlaceholderMedia({ media, seed, hint = "window", caption, accent, className, decorative = false, eager = false, glyph = true, label = true, fx, sizes = "(min-width: 900px) 46vw, 92vw" }: Props) {
  const ratio = media.ratio ?? "16 / 10";
  if (!media.isPlaceholder) {
    // Several widths per image, so a phone does not download the desktop file.
    const variants = imageVariants(media.src);
    return (
      <div
        className={className ? `media media--tinted ${className}` : "media media--tinted"}
        style={{ aspectRatio: ratio }}
        data-ai-generated={media.aiGenerated ? "true" : undefined}
      >
        <img
          src={media.src}
          srcSet={variants ? variants.map((v) => `${v.src} ${v.width}w`).join(", ") : undefined}
          sizes={variants ? sizes : undefined}
          alt={decorative ? "" : media.alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
        />
        {fx ? <ShaderCover src={media.src} fx={fx} /> : null}
        {/* The image takes on the hue of the current colour scheme; hovering lets its own colours through. */}
        <span className="media__tint" aria-hidden="true" />
        {media.aiGenerated && label ? <AiLabel /> : null}
        {caption ? (
          <span className="ph__index" aria-hidden="true">
            {caption}
          </span>
        ) : null}
      </div>
    );
  }
  const s = seedOf(seed);
  const style: CSSProperties = {
    aspectRatio: ratio,
    ["--ph-x" as string]: `${18 + hash01(s) * 56}%`,
    ["--ph-y" as string]: `${14 + hash01(s + 1) * 60}%`,
    ["--ph-angle" as string]: `${110 + hash01(s + 2) * 90}deg`,
    ...(accent ? { ["--ph-accent" as string]: accent } : {}),
  };
  return (
    <div
      className={className ? `ph ${className}` : "ph"}
      style={style}
      data-placeholder="true"
      data-placeholder-for={media.src}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : media.alt}
      aria-hidden={decorative ? "true" : undefined}
    >
      {glyph ? <Glyph hint={hint} /> : null}
      {caption ? (
        <span className="ph__index" aria-hidden="true">
          {caption}
        </span>
      ) : null}
      {import.meta.env.DEV ? (
        <span className="ph__dev" aria-hidden="true">
          PLACEHOLDER
        </span>
      ) : null}
    </div>
  );
}
