import type { Video } from "./types";

/**
 * "Beyond code": three edits. Swap a URL or a poster here; nothing else changes.
 * Posters are self-hosted; nothing is ever loaded from TikTok before a click.
 */
export const VIDEOS: Video[] = [
  {
    id: "professional-style",
    label: "Professional style",
    note: "Edited in a professional style.",
    url: "https://www.tiktok.com/@paulpignitter/video/7541849561845763350",
    poster: {
      src: "/videos/professional-style.jpg",
      alt: "Poster frame of the edit labelled Professional style",
      isPlaceholder: true,
      ratio: "9 / 16",
    },
  },
  {
    id: "most-effort",
    label: "Most effort",
    note: "The edit I put the most work into.",
    url: "https://www.tiktok.com/@paulpignitter/video/7464705805812616480",
    poster: {
      src: "/videos/most-effort.jpg",
      alt: "Poster frame of the edit labelled Most effort",
      isPlaceholder: true,
      ratio: "9 / 16",
    },
  },
  {
    id: "most-views",
    label: "Most views — 3.1M",
    note: "My most-watched edit so far.",
    url: "https://www.tiktok.com/@paulpignitter/video/7440155593752497441",
    poster: {
      src: "/videos/most-views.jpg",
      alt: "Poster frame of the edit labelled Most views",
      isPlaceholder: true,
      ratio: "9 / 16",
    },
  },
];
