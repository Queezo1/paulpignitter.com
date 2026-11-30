import type { Project } from "../types";

// Facts taken from the project folder (README, PLAN, tests) and the CV.
const project: Project = {
  slug: "vinted-monitor",
  title: "Vinted Monitoring Bot",
  year: 2026,
  status: "shipped",
  featured: true,
  featuredOrder: 3,
  categories: ["Python", "Discord", "SQLite", "Automation"],
  summary:
    "A Discord bot that watches saved Vinted searches and posts each new listing within seconds. 5 filters, more than 11,000 listings posted, 154 automated tests.",
  description: {
    idea: "Good second-hand listings are gone within minutes. I wanted new listings that match my saved searches to arrive in Discord on their own, with photo, price and link, without refreshing a page all day.",
    solution:
      "An asynchronous Python service. Filters are managed with slash commands in Discord, and each filter gets its own channel. A poller per filter asks Vinted for new listings, a shared rate limiter spaces all requests, and SQLite remembers what has already been posted. Posts show up to three photos, a short description, the seller's country and rating. The bot starts with the computer, runs as a single instance and catches up on missed listings after a restart.",
    learnings:
      "The hard part was the moving target, not the code. Vinted had changed its search API a month before I started and most public bots were broken. So I began with a written plan and a probe of six requests, and only then wrote code.",
  },
  facts: [
    { value: "11,000+", label: "listings posted" },
    { value: "154", label: "automated tests" },
    { value: "5", label: "saved filters, one channel each" },
    { value: "20", label: "requests per minute at most, by design" },
  ],
  decisions: [
    {
      title: "Post first, fill in the details afterwards",
      text: "A new listing goes out right after the poll that found it. The extra photos, the description and the seller's rating need further requests, so they are loaded afterwards and the message is edited. Speed where it matters, completeness a moment later.",
    },
    {
      title: "Slow down when the server says no",
      text: "On a 429 or 403 the bot widens the gap between requests by half, up to ten seconds, and only speeds up again after thirty quiet minutes. There are no proxies and the bot identifies itself honestly. The request rate is capped on purpose.",
    },
    {
      title: "Keep the state in a database",
      text: "The feed is not strictly ordered, so duplicates are caught by the set of listing ids already seen, stored in SQLite. A new filter records the current state first and posts only what appears after that. Sellers are cached for thirty days to save requests.",
    },
    {
      title: "Treat every outside text as untrusted",
      text: "Seller texts are defused before they are posted, links may only point to Vinted, responses are limited in size, the bot pings nobody and only the owner can use its commands.",
    },
  ],
  role: "Design and implementation, on my own",
  stack: ["Python", "Discord", "SQLite", "pytest", "Claude Code"],
  highlights: [
    "11,000+ listings posted from 5 saved filters",
    "154 automated tests",
    "Adaptive rate limiter that backs off on 429 / 403",
    "SQLite state: no duplicates, catch-up after a restart",
  ],
  links: { github: "https://github.com/Queezo1/vinted-monitoring-bot" },
  // AI-generated illustration.
  cover: { src: "/projects/vinted-monitor/cover.webp", alt: "A jacket on a clothes rail, surrounded by glowing price tags", isPlaceholder: false, ratio: "16 / 10.4", aiGenerated: true },
  gallery: [
    { src: "/projects/vinted-monitor/discord.jpg", alt: "A listing posted to Discord with image, price and link", isPlaceholder: true, ratio: "16 / 10" },
  ],
  motifHint: "signal",
  coverFx: "radar",
};

export default project;
