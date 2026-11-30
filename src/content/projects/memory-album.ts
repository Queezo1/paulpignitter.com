import type { Project } from "../types";

// Facts taken from the project folder and the CV. The app holds private photos, so there is no public link.
const project: Project = {
  slug: "memory-album",
  title: "Digital Memory Album",
  year: 2026,
  status: "shipped",
  featured: false,
  categories: ["TypeScript", "React", "Vercel", "Web app"],
  summary:
    "A birthday present built as a web app: a timeline of shared memories, a gallery, a countdown and a quiz. It was my way into TypeScript and React, built in a week and deployed on Vercel.",
  description: {
    idea: "I wanted to learn TypeScript and React on something that mattered to someone, not on a to-do list. So I built a present: a private album that tells a year of memories and ends in a quiz about them.",
    solution:
      "A single-page app with React, TypeScript and Vite. It opens with a countdown, continues with a timeline of photos and one video, offers a gallery with a lightbox and finishes with a quiz that keeps score. Animations are done with Motion. Linting, formatting, type checks and unit tests run from the first commit, and the app is deployed on Vercel.",
    learnings:
      "Types pay off fastest at the boundaries. Once the shape of a memory and of a quiz question was written down, mistakes showed up in the editor instead of in the browser.",
  },
  facts: [
    { value: "6", label: "days from the first commit to the finished app" },
    { value: "8", label: "unit tests for the quiz and carousel logic" },
    { value: "4", label: "parts: countdown, timeline, gallery, quiz" },
  ],
  decisions: [
    {
      title: "The quiz is a reducer",
      text: "The whole quiz state, meaning the current question, the chosen answer, the score and whether it is finished, lives in one pure function. An answer cannot be changed once it is given, and all of it can be tested without rendering a single component.",
    },
    {
      title: "Content is typed data",
      text: "Memories and questions live in typed data files, and the components only render them. Adding a memory means adding an entry, not touching the layout.",
    },
    {
      title: "Logic lives in hooks",
      text: "Countdown and carousel are small hooks of their own. The components stay short, and the parts that can go wrong are the parts with tests.",
    },
  ],
  role: "Design and implementation, on my own",
  stack: ["TypeScript", "React", "Vite", "Vitest", "Vercel"],
  highlights: [
    "Built to learn TypeScript and React",
    "Quiz state in a tested reducer",
    "Timeline, gallery with lightbox, countdown",
    "Deployed live on Vercel",
  ],
  links: {},
  // AI-generated illustration.
  cover: { src: "/projects/memory-album/cover.webp", alt: "An open book in the rain with photographs rising out of its pages", isPlaceholder: false, ratio: "16 / 10.4", aiGenerated: true },
  gallery: [
    { src: "/projects/memory-album/quiz.jpg", alt: "A quiz inside the Digital Memory Album", isPlaceholder: true, ratio: "16 / 10" },
  ],
  motifHint: "window",
  coverFx: "develop",
};

export default project;
