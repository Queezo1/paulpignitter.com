#!/usr/bin/env node
/**
 * npm run new:project -- <slug>
 *
 * Creates src/content/projects/<slug>.ts from a template and the image folder
 * public/projects/<slug>/. That one file is all a project needs: the overview,
 * the detail page, the skill links, next/previous and the sitemap pick it up.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const slug = process.argv[2];

if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  console.error("Usage: npm run new:project -- <slug>\nThe slug is lowercase letters, digits and single hyphens, e.g. ray-tracer.");
  process.exit(1);
}
if (slug === "index") {
  console.error('"index" is reserved.');
  process.exit(1);
}

const file = join(root, "src", "content", "projects", `${slug}.ts`);
const folder = join(root, "public", "projects", slug);
if (existsSync(file)) {
  console.error(`A project with the slug "${slug}" already exists: ${file}`);
  process.exit(1);
}

const title = slug
  .split("-")
  .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
  .join(" ");

const template = `import type { Project } from "../types";

const project: Project = {
  slug: "${slug}",
  title: "${title}",
  year: ${new Date().getFullYear()},
  status: "in-progress", // "shipped" | "in-progress" | "archived"
  featured: false, // true puts it on the home page (max. 4, ordered by featuredOrder)
  // featuredOrder: 1,
  categories: ["Category", "Another"],
  summary: "One or two sentences that say what this is.",
  description: {
    idea: "The problem or the idea.",
    solution: "What you built and how.",
    // learnings: "What it taught you.",
  },
  // Optional. Up to four verified numbers; they count up below the cover.
  // facts: [{ value: "154", label: "automated tests" }],
  // Optional. The decisions behind the build, each with its reason.
  // decisions: [{ title: "What you decided", text: "Why, in two or three sentences." }],
  role: "Your role",
  stack: ["Technology"],
  highlights: ["One concrete highlight"],
  links: {
    // github: "https://github.com/…",
    // live: "https://…",
  },
  // Put real images into public/projects/${slug}/ and set isPlaceholder to false.
  cover: { src: "/projects/${slug}/cover.jpg", alt: "${title}, cover image", isPlaceholder: true, ratio: "16 / 10.4" },
  gallery: [],
  motifHint: "window", // "knight" | "tree" | "constellation" | "grid" | "signal" | "window"
};

export default project;
`;

mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, ".gitkeep"), "");
writeFileSync(file, template);

console.log(`Created  src/content/projects/${slug}.ts`);
console.log(`Created  public/projects/${slug}/`);
console.log(`Open     /work/${slug} after "npm run dev" — fill in the file, nothing else to register.`);
