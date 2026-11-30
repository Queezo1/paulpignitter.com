import type { Project } from "../types";

// Facts taken from the project folder (TU Graz, OOP2, winter term 2026) and the CV.
const project: Project = {
  slug: "notebooks-rest-api",
  title: "Notebooks REST API",
  year: 2026,
  status: "in-progress",
  featured: true,
  featuredOrder: 4,
  categories: ["Java", "Spring Boot", "Testing", "University"],
  summary:
    "A REST API for lab notebooks and their entries in Java and Spring Boot: ten endpoints, clear layers and one place where errors become responses. Checked by 80 API tests.",
  description: {
    idea: "An assignment in the second object-oriented programming course at TU Graz: an API for lab notebooks and the entries inside them. It started as a single controller that did everything. The interesting part is turning that into code where every layer has one job.",
    solution:
      "Ten endpoints cover listing, reading, creating, updating and deleting notebooks and entries. I split the code into a controller, services and repositories. The controller only speaks HTTP, the services hold the rules, the repositories hold the data. Requests and responses have their own classes, separate from the model. The suite of JUnit 5 and RestAssured tests calls the running API the way a client would.",
    learnings:
      "With a test suite behind me I could move logic from the controller into services in small steps and see after every step that the behaviour was still the same. The project is still in progress this semester.",
  },
  facts: [
    { value: "10", label: "REST endpoints" },
    { value: "80", label: "API tests with JUnit 5 and RestAssured" },
    { value: "3", label: "layers: controller, service, repository" },
  ],
  decisions: [
    {
      title: "Repositories behind interfaces",
      text: "The services only know an interface. Today an in-memory implementation sits behind it. A database-backed one can replace it without a change to the services. Hibernate and the PostgreSQL driver are already part of the project for that step.",
    },
    {
      title: "One place where errors become responses",
      text: "Services throw a not-found or bad-request exception and know nothing about HTTP. A global exception handler translates them, along with unreadable bodies and wrong parameter types, into the same JSON error format with the right status code.",
    },
    {
      title: "Requests and responses are not the model",
      text: "What a client may send and what it gets back are separate classes. The internal model can change without breaking the API, and a client cannot set fields it has no business setting.",
    },
  ],
  role: "University assignment",
  stack: ["Java", "Spring Boot", "JUnit 5", "RestAssured", "Maven"],
  highlights: [
    "Ten endpoints for notebooks and entries",
    "Controller, service and repository layers",
    "Global exception handler with one error format",
    "80 API tests with JUnit 5 and RestAssured",
  ],
  links: {},
  // AI-generated illustration.
  cover: { src: "/projects/notebooks-rest-api/cover.webp", alt: "A desk with an open notebook, a pencil and a keyboard", isPlaceholder: false, ratio: "16 / 10.4", aiGenerated: true },
  gallery: [
    { src: "/projects/notebooks-rest-api/tests.jpg", alt: "The test suite of the Notebooks REST API", isPlaceholder: true, ratio: "16 / 10" },
  ],
  motifHint: "grid",
  coverFx: "halftone",
};

export default project;
