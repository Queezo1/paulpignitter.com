import type { Project } from "../types";

// Facts taken from the public README of the repository and the CV.
const project: Project = {
  slug: "multi-agent-web-hub",
  title: "Multi-Agent System with Claude",
  year: 2026,
  status: "shipped",
  featured: true,
  featuredOrder: 2,
  categories: ["Claude Code", "Agents", "Playwright", "Solo"],
  summary:
    "A pipeline of Claude Code agents that researches, builds and audits websites. The agent that checks the work has never seen how it was built.",
  description: {
    idea: "A language model is good at producing a website and poor at judging its own. I wanted a setup in which building and checking are two jobs with separate context, the way a developer and a reviewer are two people.",
    solution:
      "The hub is a workspace with three roles. A research agent finds candidate companies and keeps a history, so nobody is looked at twice. A build agent writes the site with Vite, GSAP and WebGL. A checker agent then audits the result in 13 steps, from the build to Playwright tests and accessibility, and answers with approved, rejected or escalate. Rejected work goes back to the builder, approved work is deployed as a preview on Vercel. Around the agents sit the standing rules, reusable skills and a log of every library I audited before using it.",
    learnings:
      "Most of the quality came from writing things down: rules precise enough to be checked, and reports that show evidence instead of claiming success. This website was built with the same pipeline.",
  },
  facts: [
    { value: "3", label: "agents: research, build, check" },
    { value: "13", label: "steps in every independent audit" },
    { value: "35", label: "libraries audited, 2 rejected" },
    { value: "4", label: "rounds at most before a human decides" },
  ],
  decisions: [
    {
      title: "The checker never grades its own work",
      text: "It is a separate agent that starts without the build conversation. It only sees the result and collects its own evidence, so it cannot be talked into a pass by the reasoning that produced the code.",
    },
    {
      title: "A hard stop after four rounds",
      text: "Builder and checker could loop forever. After four rejected rounds the work stops and comes to me. If a promised piece of technology was dropped along the way, the checker escalates instead of quietly approving a weaker result.",
    },
    {
      title: "The model is chosen per task",
      text: "Opus takes the decisions that are hard to undo, Sonnet does the routine work. That is a cost decision as much as a quality one, and it is written into the pipeline instead of left to habit.",
    },
    {
      title: "No library without an audit",
      text: "Every dependency gets an entry in an audit log before it is used: author, maintenance, licence, known vulnerabilities. Two of the 35 candidates did not pass and were left out.",
    },
  ],
  role: "Design and implementation, on my own",
  stack: ["Claude Code", "Multi-agent orchestration", "Playwright", "Opus / Sonnet", "Vercel"],
  highlights: [
    "Independent checker agent with a 13-step audit",
    "Approved, rejected or escalate: at most four rounds",
    "Model choice per task: Opus for hard decisions, Sonnet for routine work",
    "35 library audits, documented rules and reusable skills",
  ],
  links: { github: "https://github.com/Queezo1/claude-multi-agent-web-hub" },
  // AI-generated illustration.
  cover: { src: "/projects/multi-agent-web-hub/cover.webp", alt: "A network of connected crystals around a larger one in the centre", isPlaceholder: false, ratio: "16 / 10.4", aiGenerated: true },
  gallery: [
    { src: "/projects/multi-agent-web-hub/pipeline.jpg", alt: "The agent pipeline from build to check", isPlaceholder: true, ratio: "16 / 10" },
    { src: "/projects/multi-agent-web-hub/report.jpg", alt: "A report written by the checker agent", isPlaceholder: true, ratio: "16 / 10" },
  ],
  motifHint: "constellation",
  coverFx: "facets",
};

export default project;
