/** Shared content types. Every page is generated from data shaped like this. */

export type ProjectStatus = "shipped" | "in-progress" | "archived";

export interface MediaItem {
  /** Path below `public/`, e.g. `/projects/chess-engine/cover.jpg`. */
  src: string;
  alt: string;
  /** `true` until a real image exists at `src` — the page then draws a styled placeholder. */
  isPlaceholder: boolean;
  /** CSS aspect ratio, e.g. `16 / 10`. Reserved up front so nothing shifts later. */
  ratio?: string;
  /** `true` for images made with an AI image generator — the site then labels them visibly. */
  aiGenerated?: boolean;
}

export interface ProjectLinks {
  github?: string;
  live?: string;
  demo?: string;
  writeup?: string;
}

export interface ProjectDescription {
  /** The problem or the idea. */
  idea: string;
  /** What was built and how. */
  solution: string;
  /** What it taught me. Leave out rather than invent. */
  learnings?: string;
}

/** A number worth remembering, e.g. `{ value: "154", label: "automated tests" }`. */
export interface ProjectFact {
  /** Starts with or contains the number; it counts up when it scrolls in. */
  value: string;
  label: string;
}

/** One engineering decision: what was decided and why. */
export interface ProjectDecision {
  title: string;
  text: string;
}

/** How the cover of a project page is revealed by its shader (see ShaderCover). */
export type CoverFx = "tiles" | "facets" | "radar" | "halftone" | "develop" | "blueprint";

/** Glyph drawn into the placeholder artwork of a project. */
export type MotifHint = "knight" | "tree" | "constellation" | "grid" | "signal" | "window";

export interface Project {
  slug: string;
  title: string;
  /** Leave out when the year is not confirmed. */
  year?: number;
  status: ProjectStatus;
  featured: boolean;
  /** Lower comes first on the home page. Only read when `featured` is true. */
  featuredOrder?: number;
  /** Shown as the uppercase category line, joined with bullets. */
  categories: string[];
  /** One or two sentences. */
  summary: string;
  description: ProjectDescription;
  /** Optional: up to four numbers shown as a strip below the cover. Only verified numbers. */
  facts?: ProjectFact[];
  /** Optional: the decisions behind the build, each with its reason. */
  decisions?: ProjectDecision[];
  role: string;
  stack: string[];
  highlights: string[];
  links: ProjectLinks;
  cover: MediaItem;
  gallery: MediaItem[];
  /** Optional per-project accent for the placeholder artwork. */
  accent?: string;
  motifHint?: MotifHint;
  /** Optional: the shader reveal of the cover on the detail page. Needs a real cover image. */
  coverFx?: CoverFx;
}

export interface Video {
  id: string;
  label: string;
  /** Short line under the label. */
  note: string;
  url: string;
  poster: MediaItem;
}

export type SkillLevel = "Advanced" | "Basic";

export interface SkillGroup {
  id: string;
  title: string;
  level?: SkillLevel;
  /** One honest sentence about the level or scope. */
  note: string;
  items: string[];
  /** Stack tags (as written in project files) that link this group to projects. */
  matches: string[];
}
