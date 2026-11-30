import { useSyncExternalStore } from "react";
import { prefersReducedMotion } from "./environment";

/**
 * Colour schemes. Each one is a tinted neutral scale plus exactly ONE accent
 * (text contrast of every accent on its paper ≥ 4.5:1). A click on any particle
 * field moves the whole site to the next scheme: CSS variables, the particle
 * ink, the line, the posters, the glass tint.
 */
export interface Theme {
  id: string;
  name: string;
  paper: string;
  paper2: string;
  surface: string;
  line: string;
  lineStrong: string;
  mute: string;
  ink2: string;
  ink: string;
  accent: string;
  /** Lighter tint of the accent for text and lines on dark panels (≥ 4.5:1 on #0e1016). */
  accentOnDark: string;
}

export const THEMES: Theme[] = [
  { id: "violet", name: "Violet", paper: "#eef0f6", paper2: "#e4e6ef", surface: "#f7f8fc", line: "#cfd3e0", lineStrong: "#a9aec0", mute: "#5c6070", ink2: "#2b2e3a", ink: "#0e1016", accent: "#5b2bff", accentOnDark: "#a995ff" },
  { id: "ember", name: "Ember", paper: "#f4f0ea", paper2: "#ebe5dc", surface: "#fbf9f5", line: "#dcd4c8", lineStrong: "#b8ae9f", mute: "#655d52", ink2: "#332d26", ink: "#14110d", accent: "#cc3308", accentOnDark: "#ff8f66" },
  { id: "forest", name: "Forest", paper: "#edf3ef", paper2: "#e1ebe5", surface: "#f7fbf8", line: "#cbdbd2", lineStrong: "#a3b9ad", mute: "#53625a", ink2: "#27332d", ink: "#0c1410", accent: "#077548", accentOnDark: "#5fd6a4" },
  { id: "rose", name: "Rose", paper: "#f5eff3", paper2: "#ece3e9", surface: "#fcf8fa", line: "#ddd0d8", lineStrong: "#bba9b4", mute: "#65575f", ink2: "#33272e", ink: "#150d12", accent: "#c4107a", accentOnDark: "#ff86c6" },
];

const KEY = "pp-theme";
/** Dispatched with the click position and the new ink; the particle host answers with a colour wave. */
export const WAVE_EVENT = "pp:wave";

let current: Theme = THEMES[0];
const listeners = new Set<() => void>();

function write(theme: Theme): void {
  const s = document.documentElement.style;
  s.setProperty("--paper", theme.paper);
  s.setProperty("--paper-2", theme.paper2);
  s.setProperty("--surface", theme.surface);
  s.setProperty("--line", theme.line);
  s.setProperty("--line-strong", theme.lineStrong);
  s.setProperty("--mute", theme.mute);
  s.setProperty("--ink-2", theme.ink2);
  s.setProperty("--ink", theme.ink);
  s.setProperty("--accent", theme.accent);
  s.setProperty("--accent-on-dark", theme.accentOnDark);
  document.documentElement.dataset.theme = theme.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.paper);
}

/** Restores the stored scheme. Call before the first render. */
export function applyStoredTheme(): void {
  try {
    const id = window.localStorage.getItem(KEY);
    current = THEMES.find((t) => t.id === id) ?? THEMES[0];
  } catch {
    current = THEMES[0];
  }
  if (current !== THEMES[0]) write(current);
  else document.documentElement.dataset.theme = current.id;
}

export function currentTheme(): Theme {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, () => THEMES[0]);
}

interface ViewTransitionDocument {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
}

/**
 * Moves the whole site to the next scheme, spreading from (x, y) in client px.
 * The particles get a colour wave from the same point; the page itself is
 * revealed through a growing circle (View Transitions API) where the browser
 * supports it, and simply switches where it does not or motion is reduced.
 */
export function cycleTheme(x: number, y: number): Theme {
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  const commit = () => {
    current = next;
    write(next);
    try {
      window.localStorage.setItem(KEY, next.id);
    } catch {
      /* private mode: not remembered */
    }
    for (const l of listeners) l();
  };
  window.dispatchEvent(new CustomEvent(WAVE_EVENT, { detail: { x, y, to: next.accent } }));
  const doc = document as unknown as ViewTransitionDocument;
  if (doc.startViewTransition && !prefersReducedMotion()) {
    const root = document.documentElement;
    root.style.setProperty("--vt-x", `${x}px`);
    root.style.setProperty("--vt-y", `${y}px`);
    root.dataset.themeSwitch = "true";
    void doc.startViewTransition(commit).finished.finally(() => delete root.dataset.themeSwitch);
  } else {
    commit();
  }
  return next;
}
