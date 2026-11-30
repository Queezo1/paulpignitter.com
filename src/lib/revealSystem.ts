/**
 * EIN Reveal-System für Text und Blöcke (Iteration 6, Lusion-Veredelung).
 *
 * Gelernt von lusion.co: Überschriften steigen wortweise aus einer Zeilen-
 * maske auf (`overflow: hidden` je Wort, Inhalt von 110 % auf 0 verschoben,
 * gestaffelt), Absätze und Bedienelemente kommen mit kurzem Hub und Deckkraft
 * nach — alles mit derselben weichen Ausklingkurve. Dieses Modul liefert nur
 * den AUSLÖSER; die Bewegung selbst ist reines CSS (`transform`/`opacity`,
 * Tokens in global.css), damit kein React-Render pro Wort nötig ist.
 *
 * Markup:  `data-rv="up"` (Block) · `data-rv="words"` (SplitText) ·
 *          `data-rv="digits"` (Ziffern-Rolle) · `data-rv="line"` (Haarlinie).
 *
 * Regeln, die das sicher machen:
 * - Der verborgene Ausgangszustand gilt NUR unter `html.rv-on`, und diese
 *   Klasse setzt erst dieses Modul. Läuft es nicht, ist alles sofort sichtbar
 *   — kein Inhalt hängt an JavaScript-Animationen.
 * - Wie `useRevealOnce`: Observer PLUS Lage-Prüfung beim Scrollen. Auf
 *   langsamen Geräten verpasst der Observer bei schnellem Scrollen Elemente;
 *   was die Auslöselinie schon passiert hat, wird trotzdem aufgedeckt.
 * - Was im selben Moment ins Bild kommt, wird nach Lesereihenfolge
 *   gestaffelt (`--rv-delay`) — so entsteht die Lade-Sequenz des Heros ohne
 *   eigene Choreografie-Liste.
 * - Nach dem Ausklingen meldet es `REVEAL_SETTLED_EVENT`: die Textmaske der
 *   Partikel (textOcclusion.ts) misst dann neu, weil sich Textflächen um den
 *   Hub verschoben haben.
 */
export const REVEAL_SETTLED_EVENT = "pp:reveal-settled";

/** Ab hier gilt ein Element als „im Bild" (Anteil der Fensterhöhe). */
const TRIGGER_LINE = 0.9;
/** Staffelung zwischen Elementen derselben Welle, in ms. */
const STAGGER_MS = 70;
/** Mehr als so viele Stufen wirken träge — danach kommt der Rest gemeinsam. */
const MAX_STEPS = 7;
/** Längste Reveal-Dauer inkl. Wort-Staffel (CSS `--dur-reveal` + Puffer). */
const SETTLE_MS = 1500;

let started = false;

export function startRevealSystem(): void {
  if (started || typeof window === "undefined") return;
  // QA-Schalter (wie `__disableLenis`): Seite so, als liefe dieses Modul nicht.
  if ((window as unknown as { __disableReveal?: boolean }).__disableReveal) return;
  started = true;
  const root = document.documentElement;
  root.classList.add("rv-on");

  const pending = new Set<HTMLElement>();
  let settleTimer: number | null = null;

  const reveal = (batch: HTMLElement[]) => {
    if (!batch.length) return;
    // Lesereihenfolge: oben vor unten, links vor rechts.
    const ordered = batch
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
    ordered.forEach(({ el }, i) => {
      pending.delete(el);
      io.unobserve(el);
      el.style.setProperty("--rv-delay", `${Math.min(i, MAX_STEPS) * STAGGER_MS}ms`);
      el.setAttribute("data-rv-in", "");
    });
    const settle = SETTLE_MS + Math.min(ordered.length, MAX_STEPS) * STAGGER_MS;
    // Nach dem Auftritt Masken lösen (`data-rv-done`): nichts bleibt beschnitten.
    window.setTimeout(() => ordered.forEach(({ el }) => el.setAttribute("data-rv-done", "")), settle);
    if (settleTimer !== null) window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      settleTimer = null;
      window.dispatchEvent(new Event(REVEAL_SETTLED_EVENT));
    }, settle);
  };

  const io = new IntersectionObserver(
    (entries) => reveal(entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement)),
    { rootMargin: `0px 0px ${-(1 - TRIGGER_LINE) * 100}% 0px` }
  );

  const track = (el: HTMLElement) => {
    if (pending.has(el) || el.hasAttribute("data-rv-in")) return;
    pending.add(el);
    io.observe(el);
  };

  const scan = (node: ParentNode) => {
    if (node instanceof HTMLElement && node.hasAttribute("data-rv")) track(node);
    node.querySelectorAll<HTMLElement>("[data-rv]").forEach(track);
  };

  // Lage-Prüfung (Netz unter dem Observer, s. oben) — rAF-gedrosselt.
  let raf = 0;
  const check = () => {
    raf = 0;
    const line = window.innerHeight * TRIGGER_LINE;
    const late: HTMLElement[] = [];
    for (const el of pending) {
      if (!el.isConnected) {
        pending.delete(el);
        io.unobserve(el);
        continue;
      }
      if (el.getBoundingClientRect().top <= line) late.push(el);
    }
    reveal(late);
  };
  window.addEventListener(
    "scroll",
    () => {
      if (!raf && pending.size) raf = requestAnimationFrame(check);
    },
    { passive: true }
  );

  // Neue Elemente (Routenwechsel, nachgeladene Inhalte) aufnehmen.
  const mo = new MutationObserver((records) => {
    for (const rec of records) {
      rec.addedNodes.forEach((n) => {
        if (n.nodeType === 1) scan(n as Element);
      });
    }
  });
  const begin = () => {
    scan(document.body);
    mo.observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) begin();
  else document.addEventListener("DOMContentLoaded", begin, { once: true });
}
