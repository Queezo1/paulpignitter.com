import type { Project } from "../types";

// Facts from the CV only. Company name released by the owner (25.11.2026); spelling as on bau-stelzl.at.
const project: Project = {
  slug: "construction-company-website",
  title: "Website for Bauunternehmung Stelzl",
  status: "shipped",
  featured: false,
  categories: ["Web design", "AI images", "Client work"],
  summary:
    "A website for Bauunternehmung Stelzl, a construction company in southern Styria. A dark design with orange as the brand colour, and a hero image created with AI image generation.",
  description: {
    idea: "Bauunternehmung Stelzl, a construction company in southern Styria, needed a website. It is client work, so the result had to fit the company and not my own taste.",
    solution:
      "I designed the site around a dark background with orange as the brand colour. The hero image was created with AI image generation. The site is live.",
  },
  role: "Web design",
  stack: ["Web design", "AI image generation"],
  highlights: ["Dark design, orange as brand colour", "Hero image created with AI image generation", "Live at bau-stelzl.at"],
  links: { live: "https://www.bau-stelzl.at/" },
  // AI-generated illustration.
  cover: { src: "/projects/construction-company-website/cover.webp", alt: "A modern concrete house with large windows above a vineyard, in black and white", isPlaceholder: false, ratio: "16 / 10.4", aiGenerated: true },
  gallery: [],
  motifHint: "window",
  coverFx: "blueprint",
};

export default project;
