import type { Project } from "../types";

// Facts taken from the team repository (TU Graz, OOP1, summer term 2026) and the CV.
const project: Project = {
  slug: "chess-engine",
  title: "Chess Game with AI",
  year: 2026,
  status: "shipped",
  featured: true,
  featuredOrder: 1,
  categories: ["C++", "Algorithms", "Game AI", "Team of 3"],
  summary:
    "A chess variant with sixteen special pieces, written in C++ by a team of three. We were the first team to pass every test case. Afterwards we gave it an AI that has to answer within a second.",
  description: {
    idea: "Chess++ was the team project of the object-oriented programming course at TU Graz. It is chess with the rules bent: next to the six standard pieces there are sixteen with special powers, such as a rook that paints squares or a pawn that explodes. The game is set up from config files, played through terminal commands and graded against a fixed set of test cases.",
    solution:
      "We agreed on the structure before writing code and put it into a design document: one base class for pieces with virtual move validation, one class per piece, a board made of squares, a command layer, and exceptions that turn start-up errors into exit codes. My part was the move validation for the standard pieces, most of the special powers, the commands that end a game, and later the framework the AI searches in. Every feature lived on its own branch until it was merged.",
    learnings:
      "The bugs were where rules meet. My last fixes were all of that kind: mate detection when a friendly piece blocks an attack, en passant inside the search, a promotion the evaluation did not see. And with three people in one codebase, small branches and a design we had agreed on saved more time than any clever line of code.",
  },
  facts: [
    { value: "9,500", label: "lines of C++" },
    { value: "22", label: "piece classes, 16 with special powers" },
    { value: "950 ms", label: "time budget per AI move" },
    { value: "1st", label: "team to pass all test cases" },
  ],
  decisions: [
    {
      title: "Apply and undo instead of copying the board",
      text: "The AI plays every candidate move on the real board and takes it back with an undo record that remembers the captured piece, an en passant victim and the turn counter. Nothing is copied, which is what makes a search four moves deep fit into the time limit.",
    },
    {
      title: "Deepen step by step against a hard deadline",
      text: "The search runs to depth one, then two, up to four. If the 950 milliseconds run out in the middle of a depth, the AI plays the best move of the last depth it finished, so it always answers with a legal move. The best move of one pass is tried first in the next.",
    },
    {
      title: "Look at promising moves first",
      text: "Before searching, moves are sorted by the material they are expected to win. Alpha-beta pruning can then cut off whole branches early, because a strong reply is usually found among the first few moves.",
    },
    {
      title: "Mate has to outweigh everything else",
      text: "Checkmate is scored far above any material and adjusted by depth, so the AI prefers the faster mate and delays one it cannot avoid. Getting this right took a few rounds of debugging against stalemate and against positions without a king.",
    },
  ],
  role: "Developer in a team of three: move validation, special powers, game-end commands, AI search framework",
  stack: ["C++", "Minimax", "Alpha-beta pruning", "Time-limited depth search", "Make"],
  highlights: [
    "First team to pass all test cases",
    "Chess AI: minimax with alpha-beta pruning and iterative deepening",
    "Sixteen pieces with special powers on top of standard chess",
    "Feature branches and a shared design document in a team of three",
  ],
  links: {},
  // AI-generated illustration.
  cover: { src: "/projects/chess-engine/cover.webp", alt: "A marble chess knight with glowing veins on a dark board", isPlaceholder: false, ratio: "16 / 10.4", aiGenerated: true },
  gallery: [
    { src: "/projects/chess-engine/board.jpg", alt: "The chess board during a game", isPlaceholder: true, ratio: "16 / 10" },
    { src: "/projects/chess-engine/search.jpg", alt: "The chess AI searching for a move", isPlaceholder: true, ratio: "16 / 10" },
  ],
  motifHint: "knight",
  coverFx: "tiles",
};

export default project;
