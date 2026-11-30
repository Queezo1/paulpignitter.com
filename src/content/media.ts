import type { MediaItem } from "./types";
import { UI } from "./ui";

/**
 * The portrait, used on the home page (profile section) and on /about.
 * The file is public/about/portrait.jpg (4:5, 768 × 960, studio photo), prepared from
 * assets/originals/portrait.jpg by scripts/prepare-portrait.py. Replace the
 * original and run the script again to swap the photo — both places follow.
 */
export const PORTRAIT: MediaItem = {
  src: "/about/portrait.jpg",
  alt: UI.about.portraitAlt,
  isPlaceholder: false,
  ratio: "4 / 5",
};
