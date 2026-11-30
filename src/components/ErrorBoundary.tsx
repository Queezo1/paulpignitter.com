import { Component, type ReactNode } from "react";

/**
 * Fängt Fehler einer dekorativen Ebene ab (QA-Befund F-7): schlug das
 * Nachladen des 3D-Chunks fehl, riss der Fehler die ganze App mit — weisse
 * Seite auf allen Routen. Das Motiv ist Dekoration; ohne es muss der Inhalt
 * vollständig bleiben. Die Slots zeigen dann ihre statischen Poster weiter.
 */
export class DecorBoundary extends Component<{ children: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[motif] decorative layer disabled:", error);
    document.documentElement.dataset.motifFailed = "true";
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
