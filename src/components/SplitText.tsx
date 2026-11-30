import { Children, cloneElement, isValidElement, type ElementType, type ReactElement, type ReactNode } from "react";

/**
 * SplitText — Überschrift, die wortweise aus einer Maske aufsteigt
 * (Iteration 6, Lusion-Prinzip: jede Zeile maskiert, Wörter gestaffelt).
 *
 * Der Text bleibt echter, zusammenhängender Text im DOM (SEO, Vorlesen,
 * Kopieren); nur jedes Wort bekommt zwei Spans: die Maske (`.w`,
 * `overflow: hidden`) und den beweglichen Inhalt (`.w__i`). Elemente im
 * Text (z. B. `<span className="serif">`) bleiben erhalten, ihre Wörter
 * werden mit aufgeteilt. Ausgelöst wird über `data-rv="words"` vom
 * Reveal-System (lib/revealSystem.ts); ohne laufendes System steht der Text
 * einfach da.
 *
 * `by="char"` teilt in Zeichen — für Ziffern („01"), die wie ein Zählwerk
 * hochrollen.
 */
type By = "word" | "char";

function split(node: ReactNode, by: By, counter: { i: number }): ReactNode {
  if (typeof node === "string" || typeof node === "number") {
    const text = String(node);
    const parts = by === "char" ? Array.from(text) : text.split(/(\s+)/);
    return parts.map((part, k) => {
      if (part === "") return null;
      if (/^\s+$/.test(part)) return part;
      const i = counter.i++;
      return (
        <span key={k} className="w">
          <span className="w__i" style={{ ["--wi" as string]: i }}>
            {part}
          </span>
        </span>
      );
    });
  }
  if (isValidElement(node)) {
    const el = node as ReactElement<{ children?: ReactNode }>;
    return cloneElement(el, undefined, split(el.props.children, by, counter));
  }
  if (Array.isArray(node)) {
    return Children.map(node, (child) => split(child, by, counter));
  }
  return node;
}

export function SplitText({
  as: Tag = "span",
  by = "word",
  children,
  className,
  id,
  ...rest
}: {
  as?: ElementType;
  by?: By;
  children: ReactNode;
  className?: string;
  id?: string;
  /** Durchgereichte Daten-Attribute (z. B. `data-track-node` der Leitlinie). */
  [data: `data-${string}`]: string | boolean | undefined;
}) {
  return (
    <Tag {...rest} id={id} className={className} data-rv={by === "char" ? "digits" : "words"}>
      {split(children, by, { i: 0 })}
    </Tag>
  );
}
