import type { Project } from "../types";

/**
 * Every file in this folder (except this one and files starting with `_`) is a
 * project. Nothing else has to be registered anywhere: the overview, the home
 * page selection, the detail pages, the skill links, the next/previous
 * navigation and the sitemap are all derived from this list.
 */
const modules = import.meta.glob<{ default: Project }>(["./*.ts", "!./index.ts", "!./_*.ts"], { eager: true });

function order(a: Project, b: Project): number {
  // Featured first (by featuredOrder), then newest, then alphabetical.
  if (a.featured !== b.featured) return a.featured ? -1 : 1;
  if (a.featured && b.featured) return (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99);
  if ((a.year ?? 0) !== (b.year ?? 0)) return (b.year ?? 0) - (a.year ?? 0);
  return a.title.localeCompare(b.title);
}

export const PROJECTS: Project[] = Object.values(modules)
  .map((m) => m.default)
  .sort(order);

export const FEATURED: Project[] = PROJECTS.filter((p) => p.featured).slice(0, 4);

export function projectBySlug(slug: string | undefined): Project | undefined {
  return PROJECTS.find((p) => p.slug === slug);
}

/** Neighbours in overview order; wraps around so there is always a next project. */
export function neighbours(slug: string): { previous: Project; next: Project } | null {
  const i = PROJECTS.findIndex((p) => p.slug === slug);
  if (i < 0 || PROJECTS.length < 2) return null;
  const n = PROJECTS.length;
  return { previous: PROJECTS[(i - 1 + n) % n], next: PROJECTS[(i + 1) % n] };
}

/** Projects whose stack contains one of the given tags. */
export function projectsUsing(tags: string[]): Project[] {
  const wanted = new Set(tags.map((t) => t.toLowerCase()));
  return PROJECTS.filter((p) => p.stack.some((s) => wanted.has(s.toLowerCase())));
}

export function categoryLine(p: Project): string {
  return p.categories.join(" • ");
}

export const STATUS_LABEL: Record<Project["status"], string> = {
  shipped: "Shipped",
  "in-progress": "In progress",
  archived: "Archived",
};
