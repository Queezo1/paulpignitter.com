import { motion } from "motion/react";
import { Link, type LinkProps } from "react-router-dom";
import { SPRING, useSpringGestures } from "../lib/springGestures";

/**
 * Federphysik für Textlinks — die in `CONCEPT.md` 6.1 zugesagte
 * Micro-Interaction (stiffness 500, damping 30, X-Versatz 4 px).
 *
 * DREI KORREKTUREN, JEDE AUS EINEM BEFUND.
 *
 * 1. Sie wurde **nirgends eingesetzt** (N16). Das Modul lag im Baum, Rollup
 *    entfernte es, und die Textlinks hatten nur eine CSS-Zustandsänderung —
 *    genau das, was CLAUDE.md Abschnitt 1 ausschliesst.
 * 2. Der hier ebenfalls liegende `SpringButton` ist entfernt: er stylte sich
 *    über `--color-accent` und `--color-accent-contrast`, zwei Variablen, die
 *    es in diesem Projekt nie gab.
 * 3. **Die Geste sitzt jetzt auf dem Link selbst, nicht auf einer Hülle**
 *    (N26). Die frühere `motion.span`-Hülle bekam von Motion wegen `whileTap`
 *    ein `tabindex="0"` — 17 zusätzliche, rollenlose Tabstopps auf der
 *    Startseite, jeder direkt vor dem Link, den er umschloss. Eine
 *    Micro-Interaction darf die Tastaturbedienung nicht verdoppeln.
 *
 * WO SIE EINGESETZT WIRD — und wo bewusst nicht.
 *
 * Der Versatz gilt für Links, die **allein auf ihrer Zeile** stehen und dort
 * als Wegweiser wirken („Die ganze Zuchtgeschichte lesen", „Alle elf Hengste
 * ansehen · Zuchtstuten"). Innerhalb eines Satzes bleibt der Link bei der
 * Unterstreichung: ein um 4 px verschobenes Wort im Fliesstext schiebt sich
 * über das folgende Satzzeichen und zerstört den Zeilenrhythmus. Das steht
 * auch in `CONCEPT.md` 6.1, damit es nicht als stillschweigende Kürzung
 * durchgeht.
 *
 * Iteration 6: ohne eigene Klasse bekommt der Link `ulink` — die
 * Unterstreichung läuft beim Hovern nach rechts aus und zieht sich von links
 * neu (Lusion-Prinzip); Pfeil-Links (`link-arrow`) zeichnen ihre Linie erst
 * beim Hovern.
 */
const MotionLink = motion.create(Link);

/**
 * React und Motion belegen dieselben vier Ereignisnamen unterschiedlich
 * (`onAnimationStart`, `onDrag*`). Sie werden hier ausgenommen, weil dieser
 * Link keines davon braucht — sonst kollidieren die Typen.
 */
type SpringLinkProps = Omit<
  LinkProps,
  "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
>;

export function SpringLink({ children, className = "ulink", ...props }: SpringLinkProps) {
  const gesten = useSpringGestures({
    whileHover: { x: 4 },
    whileTap: { x: 1 },
  });

  return (
    <MotionLink
      {...props}
      className={className}
      {...gesten}
      transition={SPRING}
      style={{ display: "inline-block" }}
    >
      {children}
    </MotionLink>
  );
}
