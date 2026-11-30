import { prefersReducedMotion } from "./environment";
/**
 * GPU-Programme der Karten-Reveals vorwärmen (Iteration 4, QA-Befund F-1).
 *
 * Befund (Agent 2 + Agent 3, je 5 Kaltläufe): die Einzelframes > 100 ms liegen
 * reproduzierbar an den Kartenreihen und verschwinden, wenn die Karten
 * unsichtbar sind — aber AUCH, wenn derselbe Browser vorher schon einmal
 * Karten eingeblendet hat („warm"). Kein Skript-Anteil, Render 2–4 ms: die
 * Kosten entstehen im GPU-Prozess, der beim ersten Kompositieren einer
 * einblendenden Karten-Ebene (Deckkraft + Skalierung über runder,
 * beschatteter Box mit Text) seine Shader-Programme erst übersetzt
 * (ANGLE/D3D11: kalt ~100 ms).
 *
 * Deshalb wird genau dieser Zustand einmal früh erzeugt: ein unsichtbarer
 * (Deckkraft 0,01), nicht fokussierbarer (`inert`) und für Hilfstechnik
 * verborgener Klon der Kartenreihe durchläuft kurz die Reveal-Werte und wird
 * wieder entfernt. Danach sind die Programme übersetzt und der Glyphen-Cache
 * gefüllt; das echte Einblenden kostet nur noch seinen normalen Frame.
 * Gemessen (Klon-Experiment, je 5 Kaltläufe): Pixel 7 von 4/5 auf 0/5 Läufe
 * mit Frame > 100 ms.
 *
 * Desktop zusätzlich: der verbleibende 117-ms-Frame kam vom HOVER der ersten
 * Karte, die beim Mausrad-Scrollen unter den ruhenden Zeiger gleitet
 * (Kipplung mit Perspektive, Glanzlicht, Blur-Puls der Kennzeile; Trace:
 * `FinishPaintRenderPass` 134 ms, Touch-Geräte ohne Hover waren sauber). Der
 * Hauptanteil — der CSS-Filter der Kennzeile — ist seither durch einen
 * gemalten Schriftschatten ersetzt (RevealCard); Kipplung und Glanz zeigt die
 * Aufwärmung am Klon trotzdem einmal durch.
 */
const WARM_MS = 420;

function runOnce(): void {
  const first = document.querySelector<HTMLElement>("[data-reveal-card]");
  const grid = first?.parentElement;
  if (!grid) return;
  const rect = grid.getBoundingClientRect();
  const clone = grid.cloneNode(true) as HTMLElement;
  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("inert", "");
  clone.dataset.revealWarmup = "true";
  Object.assign(clone.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: "0px",
    width: `${rect.width}px`,
    margin: "0",
    opacity: "0.01",
    pointerEvents: "none",
    zIndex: "-1",
  });
  const shells = [...clone.querySelectorAll<HTMLElement>("[data-reveal-card]")];
  for (const shell of shells) {
    // Kein zweites Element mit dem Kartenmerkmal im Dokument (Tests, Reveal-Hook).
    shell.removeAttribute("data-reveal-card");
    shell.style.willChange = "transform, opacity";
  }
  // Hover-Zustand (s. oben) an der ersten Karte: Kipp-Ebene, Glanz, Blur.
  const tilt = shells[0]?.firstElementChild as HTMLElement | null;
  const card = tilt?.querySelector<HTMLElement>(".card") ?? null;
  const meta = card?.querySelector<HTMLElement>("[data-card-meta]") ?? null;
  if (card) {
    card.dataset.hover = "true";
    const sheen = document.createElement("span");
    sheen.className = "card__sheen";
    sheen.style.setProperty("--mx", "40%");
    sheen.style.setProperty("--my", "30%");
    sheen.style.setProperty("--sheen", "1");
    card.prepend(sheen);
  }
  document.body.appendChild(clone);
  const start = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / WARM_MS);
    for (const shell of shells) {
      shell.style.opacity = String(0.01 + 0.99 * k);
      shell.style.transform = `translateY(${28 * (1 - k)}px) scale(${0.985 + 0.015 * k})`;
    }
    if (tilt) tilt.style.transform = `perspective(900px) rotateX(${4 * k}deg) rotateY(${-5 * k}deg) translateY(${-4 * k}px)`;
    if (meta) meta.style.textShadow = `0px 0px ${(6 * (1 - k)).toFixed(2)}px rgba(68, 86, 94, 0.85)`;
    if (k < 1) requestAnimationFrame(step);
    else window.setTimeout(() => clone.remove(), 120);
  };
  requestAnimationFrame(step);
}

/**
 * Einmal je Seitenaufruf, im ersten Leerlauf nach `load` — so früh wie
 * möglich, damit es vor dem ersten Scroll liegt. Nur mit echter Bewegung
 * (Reduced Motion blendet ohne Transform ein) und nur auf Geräten, die nicht
 * als langsam markiert sind (dort fehlen die teuren Stile ohnehin).
 */
export function scheduleRevealWarmup(): void {
  if (typeof window === "undefined") return;
  if (prefersReducedMotion()) return;
  const idle = () => {
    if (document.documentElement.dataset.motifFallback === "slow-device") return;
    const ric = window.requestIdleCallback?.bind(window);
    if (ric) ric(runOnce, { timeout: 500 });
    else window.setTimeout(runOnce, 50);
  };
  /*
   * Auf die erste Karte WARTEN: `load` feuert lokal schon nach ~90 ms, React
   * hat dann oft noch nichts gerendert — die Aufwärmung fand keine Karte und
   * lief still ins Leere (Messung Iteration 4). Ohne Karte binnen 5 s (Seite
   * ohne Kartenraster) entfällt sie.
   */
  const go = () => {
    if (document.querySelector("[data-reveal-card]")) return idle();
    const mo = new MutationObserver(() => {
      if (!document.querySelector("[data-reveal-card]")) return;
      mo.disconnect();
      window.clearTimeout(giveUp);
      idle();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    const giveUp = window.setTimeout(() => mo.disconnect(), 5000);
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}
