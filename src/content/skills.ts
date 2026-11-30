import type { SkillGroup } from "./types";

/** Levels exactly as in the CV. No percentages, no bars. */
export const SKILLS: SkillGroup[] = [
  {
    id: "core",
    title: "C and C++",
    level: "Advanced",
    note: "My strongest languages and the foundation of my studies.",
    items: ["C", "C++"],
    matches: ["C", "C++"],
  },
  {
    id: "languages",
    title: "Further languages",
    level: "Basic",
    note: "Working knowledge from coursework and my own projects.",
    items: ["Java", "Python", "TypeScript / React", "SystemVerilog"],
    matches: ["Java", "Python", "TypeScript", "React"],
  },
  {
    id: "algorithms",
    title: "Algorithms",
    note: "Game-tree search, applied in the chess AI.",
    items: ["Alpha-beta pruning", "Time-limited depth search"],
    matches: ["Alpha-beta pruning", "Time-limited depth search"],
  },
  {
    id: "tools",
    title: "Tools",
    note: "What I build, test and ship with.",
    items: ["Git", "Docker", "Spring Boot", "JUnit 5", "pytest", "SQL / SQLite", "Linux (VM)"],
    matches: ["Spring Boot", "JUnit 5", "SQLite", "Docker", "pytest"],
  },
  {
    id: "agents",
    title: "AI & agents",
    note: "Systems in which several agents build and check each other.",
    items: [
      "Agentic coding",
      "Multi-agent orchestration",
      "RAG",
      "Vector databases",
      "Tool use",
      "Prompt and context engineering",
    ],
    matches: ["Multi-agent orchestration", "Claude Code"],
  },
  {
    id: "claude",
    title: "Claude",
    note: "Claude Code in depth, plus the Anthropic API.",
    items: ["Skills", "Subagents", "Hooks", "MCP", "Plugins", "Headless mode", "Anthropic API"],
    matches: ["Claude Code"],
  },
  {
    id: "systems",
    title: "Systems",
    note: "I work on all three.",
    items: ["Windows", "macOS", "Linux"],
    matches: [],
  },
];
