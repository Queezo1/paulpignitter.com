import { useEffect, useRef, useState, type RefObject } from "react";
import { useLocation } from "react-router-dom";
import { prefersReducedMotion } from "./environment";
import { whenScrollQuiet } from "./scrollQuiet";

/**
 * useLiquidGlass — the WebGL refraction layer behind the navigation
 * (`@ybouane/liquidglass`). Initialisation logic carried over from earlier hub
 * projects, where it was measured over several QA rounds (the figures in the
 * comments below come from there). Returns "css" until the WebGL layer really
 * stands; the enriched CSS glass carries the bar until then and on devices
 * where the layer does not run.
 */

/**
 * Ab dieser Breite läuft der WebGL-Glaslayer. Darunter greift der
 * angereicherte CSS-Fallback: Der Rasterschritt der Bibliothek
 * (`html-to-image` über den gesamten Seiteninhalt) ist auf Telefonen der
 * teuerste Einzelposten der Seite und würde das Frame-Budget aus
 * CLAUDE.md Abschnitt 3 reissen. Das ist ein Per-Device-Fallback wie das
 * DPR-Cap — kein Verzicht auf die Technik.
 */
const GLASS_MIN_WIDTH = 1000;

/**
 * Die Bibliothek wird DYNAMISCH nachgeladen (`import()` erst in `start()`).
 * Sie bringt `html-to-image` mit und ist damit ein spürbarer Posten; sie wird
 * aber erst im Leerlauf nach dem ersten Paint und nur auf Desktop-Breiten
 * gebraucht. So bleibt sie aus dem initialen Bundle (CLAUDE.md Abschnitt 3).
 */
type LiquidGlassInstance = Awaited<
  ReturnType<typeof import("@ybouane/liquidglass").LiquidGlass.init>
>;

/**
 * Rasterauflösung der Glasaufnahme.
 *
 * Die Bibliothek rastert jedes direkte Kind des Roots per `html-to-image`;
 * `<main>` ist mehrere Bildschirme hoch, und genau dieser Rasterschritt war im
 * Scroll-Jank-Lauf als Einzelframe von 900 ms messbar. Die Rasterfläche
 * skaliert quadratisch mit diesem Faktor. Sichtbar ist der Unterschied nicht:
 * das Glas verzerrt und verwischt den Inhalt ohnehin, bevor er auf den
 * Bildschirm kommt.
 */
const CAPTURE_DPR = 0.28;

/**
 * Startet die Bibliothek so, dass die Erstaufnahme SCHON in der niedrigen
 * Auflösung läuft — und in ihr bleibt.
 *
 * Vorher stand hier `LiquidGlass.init(...)` und unmittelbar danach
 * `instance.capture.resize(0.28)`. Das sah nach derselben Sache aus, war aber
 * eine andere: `init()` ruft intern `_handleResize()` auf, das die
 * Aufnahme-Auflösung auf `window.devicePixelRatio` setzt, und rastert
 * anschliessend in `_prewarmStaticCaptures()` den ganzen Seiteninhalt in
 * dieser Auflösung. Das nachträgliche `resize(0.28)` machte jede dieser
 * Aufnahmen ungültig (die Grösse stimmt nicht mehr) und löste eine zweite,
 * vollständige Aufnahme aus.
 *
 * Gemessen mit `long-animation-frame` auf 1440 × 900: zwei Blöcke von
 * **503 ms** (Erstaufnahme) und **393 ms** (Zweitaufnahme). Der erste war
 * reine Verschwendung — sein Ergebnis hat nie ein Bild erreicht. Auf einem
 * Gerät mit DPR 2 wäre er zusätzlich viermal so teuer gewesen.
 *
 * Zwei Dinge macht diese Funktion deshalb anders:
 *
 *   1. Sie setzt die Auflösung VOR dem Start. Dafür wird die Bibliothek
 *      genauso zusammengesetzt wie ihr eigenes `init()` es tut (Konstruktor,
 *      dann Start) — mit einem geprüften Rückfall auf `init()`, falls eine
 *      spätere Fassung diesen Schritt anders benennt.
 *   2. Sie nagelt die Auflösung fest. `_handleResize()` läuft bei JEDEM
 *      Fenster-Resize und setzt sie sonst wieder auf `devicePixelRatio` —
 *      auf einem Retina-Gerät also dauerhaft auf das Siebenfache dieses
 *      Werts, mit einer vollständigen Neuaufnahme als Folge. Die
 *      Renderauflösung des Glases selbst (`renderer.resize`) bleibt davon
 *      unberührt und damit scharf.
 */
async function initMitFesterRasterAufloesung(
  LiquidGlass: typeof import("@ybouane/liquidglass").LiquidGlass,
  root: HTMLElement,
  nav: HTMLElement
): Promise<LiquidGlassInstance> {
  const festnageln = (instance: LiquidGlassInstance) => {
    const capture = instance.capture;
    capture.resize = () => {
      capture.dpr = CAPTURE_DPR;
    };
    capture.dpr = CAPTURE_DPR;
  };

  /*
   * Die Prüfung läuft am Prototyp, NICHT an einer Instanz: der Konstruktor
   * legt bereits einen WebGL-Kontext an. Eine Instanz zu bauen, um dann
   * festzustellen, dass der Rückfall nötig ist, hinterliesse genau den
   * verwaisten Kontext, den die Kontextprüfung der Suite zählt.
   */
  const proto = LiquidGlass.prototype as unknown as { _start?: () => Promise<void> };
  if (typeof proto._start !== "function") {
    // Fassung ohne den erwarteten Startschritt: normal initialisieren und die
    // Auflösung danach setzen. Kostet die doppelte Erstaufnahme, bleibt aber
    // korrekt — ein Bibliotheks-Update darf das Glas nicht abschalten.
    const fallback = await LiquidGlass.init({ root, glassElements: [nav] });
    festnageln(fallback);
    return fallback;
  }

  /*
   * Konstruktor und Start in ZWEI Tasks mit einem gezeichneten Frame
   * dazwischen, beide erst in Scroll-Ruhe (Iteration 5, QA-Befund F-15): am
   * Stück waren sie ein Task von 80–140 ms, gemessen genau beim frühen
   * ersten Scroll.
   */
  await whenScrollQuiet(900);
  const instance = new LiquidGlass({ root, glassElements: [nav] });
  festnageln(instance);
  await new Promise<void>((resolve) => requestAnimationFrame(() => window.setTimeout(resolve, 0)));
  await whenScrollQuiet(900);
  await (instance as unknown as { _start: () => Promise<void> })._start();
  return instance;
}

export function useLiquidGlass(navRef: RefObject<HTMLElement | null>, glassRootId: string): "css" | "webgl" {
  const instanceRef = useRef<LiquidGlassInstance | null>(null);
  const [glassMode, setGlassMode] = useState<"css" | "webgl">("css");
  const location = useLocation();

  const firstRouteRef = useRef(true);
  useEffect(() => {
    /*
     * Beim ERSTEN Lauf (Mount) nichts invalidieren: die Bibliothek hat ihre
     * Aufnahmen gerade selbst erstellt. Ohne diese Bremse löste der Effekt
     * unmittelbar nach der Initialisierung eine zweite, vollständige
     * Neuaufnahme aus — in der Longtask-Messung ein zusätzlicher Block von
     * rund 400 ms ohne jeden Nutzen.
     */
    if (firstRouteRef.current) {
      firstRouteRef.current = false;
      return;
    }
    const inst = instanceRef.current;
    if (!inst) return;
    const root = document.getElementById(glassRootId);
    if (root) {
      for (const child of Array.from(root.children)) {
        if (child instanceof HTMLElement) inst.capture.invalidateCache(child);
      }
    }
    inst.markChanged();
  }, [location.pathname, glassRootId]);

  useEffect(() => {
    const nav = navRef.current;
    const root = document.getElementById(glassRootId);
    if (!nav || !root) return;

    /*
     * Der Fähigkeitstest muss seinen Kontext WIEDER FREIGEBEN.
     *
     * Ein `getContext("webgl2")` erzeugt einen echten, lebenden Kontext.
     * Ohne `loseContext()` bleibt er bestehen, obwohl er nur einmal gefragt
     * wurde — gemessen drei gleichzeitig lebende Kontexte statt der
     * zugesagten zwei, und auf Routen ohne Motiv ein verwaister Kontext ganz
     * ohne Zweck. `environment.ts` macht es an der entsprechenden Stelle
     * richtig; hier fehlte es.
     */
    // No probe context here: creating one costs ~10 ms in the first render. The
    // library reports a missing context itself; the navbar then stays plain CSS.
    const probeWebGL2 = () => "WebGL2RenderingContext" in window;

    // Hell ist die Vorgabe; nur die ausdrücklich gewählte dunkle Fassung
    // dreht Vorzeichen und Deckkraft des Glases um.
    const lightTheme = document.documentElement.dataset.theme !== "dunkel";

    const canRun =
      !prefersReducedMotion() &&
      window.innerWidth >= GLASS_MIN_WIDTH &&
      // QA-Schalter: erlaubt eine Vergleichsmessung MIT identischem Aufbau,
      // nur ohne Glas. Ohne ihn liesse sich der Anteil der Glas-Aufnahme an
      // der Frametime nicht sauber zurechnen — der naheliegende Vergleich
      // über `prefers-reduced-motion` entfernt zugleich Lenis, die Haarlinie
      // und das Motiv und ist deshalb keine Kontrolle.
      window.__disableGlass !== true &&
      probeWebGL2();

    if (!canRun) return;

    /*
     * Bibliothek SOFORT anfordern, nicht erst beim Start (Iteration 4, F-15):
     * sonst konkurrierte ihr Abruf nach `load` mit dem grossen 3D-Chunk, kam
     * erst ~0,6 s später an — und der ~100-ms-Konstruktor fiel auf den frühen
     * ersten Scroll. Angefordert ist nicht gestartet: aufgebaut wird weiterhin
     * erst in `start()`.
     */
    const glassModule = import("@ybouane/liquidglass");

    let cancelled = false;

    const start = () => {
      /*
       * Abstimmung gegen den ersten echten Screenshot: mit den
       * Ausgangswerten (specular 0.72, fresnel 0.55, brightness -0.02) las
       * sich die Leiste über hellem Karteninhalt als milchig weisser Balken —
       * technisch Glasbrechung, gestalterisch ein Fremdkörper in einer sehr
       * dunklen Seite. Die Kennwerte sind deshalb so gesetzt, dass das Glas
       * DUNKEL bleibt und die Brechung an Kante und Verzerrung sichtbar wird,
       * nicht über Aufhellung:
       *   - `brightness` deutlich negativ, `opacity` niedriger
       *   - Glanz (`specular`/`fresnel`/`edgeHighlight`) auf ein Mass
       *     zurückgenommen, das die Kante zeichnet statt die Fläche
       *   - `refraction`/`chromAberration` bleiben hoch: sie sind der
       *     Prüfpunkt des Liquid-Glass-Gates
       */
      /*
       * Abstimmung für HELLEN Porzellangrund (CONCEPT.md 2.2): das Glas hellt
       * auf statt abzudunkeln, Refraktion und chromatische Aberration bleiben
       * hoch — sie sind das Prüfmerkmal des Liquid-Glass-Gates. Der Schatten
       * streut weniger weit, als er versetzt ist: er endet an der Oberkante
       * statt als grauer Balken darüber zu liegen (Lehre aus einem früheren Hub-Projekt).
       */
      /*
       * REVIDIERT, Iteration 2 (QA-Befund F-4: „inhaltsunabhängige graue
       * Pille"). Gemessen am Shader der Bibliothek: sie mischt fast
       * vollständig die WEICHGEZEICHNETE Textur (`mix(sharp, blur, 0,85–1)`),
       * die Brechung wirkt nur im Rand-Bevel — und genau diesen Rand hatte
       * die flächige 70-%-Dämpfung zugedeckt. Jetzt: kaum Blur, volle
       * Brechung, breiterer Bevel; die Dämpfung sitzt nur noch im
       * Mittelband hinter den Labels (global.css `.navbar::after`).
       * Beleg: qa-evidence/agent2/it2/tune-vergleich.png.
       */
      nav.dataset.config = JSON.stringify({
        refraction: 0.95,
        chromAberration: 0.28,
        blurAmount: 0.08,
        edgeHighlight: 0.5,
        specular: 0.6,
        fresnel: 0.38,
        distortion: 0.12,
        saturation: 0.22,
        brightness: lightTheme ? 0.1 : -0.4,
        tintStrength: 0.12,
        cornerRadius: 999,
        zRadius: 30,
        opacity: 1,
        shadowOpacity: 0.14,
        shadowSpread: 12,
        shadowOffsetY: 14,
        floating: false,
        button: false,
        bevelMode: 0,
      });

      /*
       * ERST WIRKLICH RUHE ABWARTEN, DANN AUFNEHMEN.
       *
       * Das Zeitfenster oben entscheidet, wann `start()` aufgerufen wird —
       * aber das dynamische `import()` braucht selbst Zeit, und danach lief
       * `init()` los, egal ob der Besucher inzwischen zu scrollen begonnen
       * hatte. Genau so landete die einmalige Erstaufnahme mitten in einer
       * Scrollbewegung: im Dauerscroll-Test ein Task von 376 bis 482 ms und
       * damit zwei Frames über dem Budget, während der übrige Lauf sauber bei
       * 18 ms p95 lag.
       *
       * Die Aufnahme ist teuer (die Bibliothek rastert jedes direkte Kind des
       * Roots per html-to-image, `<main>` ist mehrere Bildschirme hoch) und
       * sie ist nicht wegzuoptimieren — sie muss nur an einer Stelle liegen,
       * an der sie niemandem in die Bewegung fährt. Deshalb wird unmittelbar
       * vor `init()` noch einmal geprüft, ob seit `SCROLL_QUIET_MS` wirklich
       * nicht gescrollt wurde, und sonst gewartet.
       */
      const waitForQuiet = () =>
        new Promise<void>((resolve) => {
          const check = () => {
            if (cancelled) return resolve();
            if (performance.now() - lastScrollAt >= SCROLL_QUIET_MS) return resolve();
            window.setTimeout(check, 200);
          };
          check();
        });

      glassModule
        .then(async ({ LiquidGlass }) => {
          await waitForQuiet();
          if (cancelled) return null;
          return initMitFesterRasterAufloesung(LiquidGlass, root, nav);
        })
        .then((instance) => {
          if (!instance) return;
          if (cancelled) {
            instance.destroy();
            return;
          }
          instanceRef.current = instance;
          // QA-Brücke: Aufnahmen und Szene sind nur so am laufenden System
          // prüfbar (Befund F-4: Glas zeichnete eine inhaltsunabhängige Pille).
          (window as unknown as { __glassInstance?: unknown }).__glassInstance = instance;
          setGlassMode("webgl");
        })
        .catch((error) => {
          // Ein Fehler in DIESER Technik ist ein Fehler dieser Technik — der
          // angereicherte CSS-Fallback bleibt aktiv, das Motiv-WebGL der
          // Seite bleibt davon unberührt.
          console.error("[glass] liquid glass init failed:", error);
        });
    };

    // Erst im Leerlauf nach dem ersten Paint starten: der Rasterschritt der
    // Bibliothek darf den LCP nicht verzögern (CLAUDE.md Abschnitt 3).
    /*
     * WANN der Glaslayer startet — und warum so spät.
     *
     * Der teuerste Einzelschritt der Bibliothek ist nicht das Rendern,
     * sondern das einmalige Rastern des Seiteninhalts (`html-to-image`
     * serialisiert den kompletten `<main>`-Teilbaum samt eingebetteter
     * Schriften). Gemessen: ein Einzelframe von rund 900 ms. Danach kostet
     * das Glas praktisch nichts mehr — mit aktivem Glaslayer liegt die
     * p95-Frametime unter Scroll-Last bei 19,5 ms und der schlechteste Frame
     * bei 27 ms, also praktisch identisch zum Lauf ganz ohne Glas.
     *
     * Der Rasterschritt darf deshalb auf keinen Fall in eine laufende
     * Scroll-Bewegung fallen. Gestartet wird erst, wenn drei Bedingungen
     * zusammenkommen: die Seite ist fertig geladen, seit mindestens
     * `SCROLL_QUIET_MS` wurde nicht gescrollt, und der Browser meldet
     * Leerlauf. Solange trägt der angereicherte CSS-Glass-Fallback.
     *
     * Die niedrige Capture-Auflösung (siehe `capture.resize`) bleibt als
     * zweiter Hebel bestehen — sie senkt die Rasterfläche, nicht die
     * Serialisierung.
     */
    const SCROLL_QUIET_MS = 900;
    /**
     * Zusätzliche Wartezeit nach `load`, bevor überhaupt auf Leerlauf gewartet
     * wird. Die ersten Sekunden nach dem Laden gehören der Seite selbst: dort
     * laufen Schriftwechsel, die Layout-Messung des Motivs und die ersten
     * Scroll-Bewegungen. Der Glas-Rasterschritt ist eine progressive
     * Verbesserung über einem bereits vollwertigen CSS-Glas — er darf sich
     * hinten anstellen.
     */
    /*
     * Kurze Wartezeit nach `load`, DANN so früh wie möglich aufnehmen.
     *
     * Hier standen einmal 2500 ms, damit die Aufnahme sich hinter Schriften
     * und Layout-Messung anstellt. Gemessen war das der falsche Platz: die
     * Aufnahme rückte damit hinter den ersten Scroll und lief los, sobald der
     * Besucher innehielt — als Block von 466 ms plus mehrerer kleinerer,
     * direkt nach dem Loslassen. Die Seite friert genau dann ein, wenn man
     * gerade etwas ansieht.
     *
     * Die Aufnahme ist nicht billiger zu bekommen — die Kosten stecken im
     * Serialisieren des mehrere Bildschirme hohen `<main>`, nicht im Rastern
     * (eine Absenkung der Rasterauflösung von 0,28 auf 0,12 änderte an den
     * Laufzeiten nichts). Sie kann nur an eine Stelle, an der sie niemanden
     * unterbricht: in die Ladephase, in der ohnehin gearbeitet wird und noch
     * niemand scrollt.
     *
     * Scrollt der Besucher doch schon, greift weiterhin `waitForQuiet` und
     * schiebt die Aufnahme auf — lieber spät als mitten in der Bewegung.
     */
    /*
     * Iteration 4 (QA-Befund F-15): 0 statt 300 ms. Der Konstruktor der
     * Bibliothek (Kontext, Puffer, Aufnahme-Vorbereitung) ist ein Task von
     * ~100 ms; mit 300 ms Wartezeit plus Leerlauf fiel er genau auf den
     * frühen ersten Scroll (0,6 s nach `load`). Die eigentliche Aufnahme ist
     * seit Iteration 4 zeitgescheibt und ruht während des Scrollens
     * (vite.config.ts, `glasZeitscheiben`) — sie braucht den Abstand nicht mehr.
     */
    const LOAD_SETTLE_MS = 0;
    /** Zeitpunkt der letzten Scrollbewegung — siehe `waitForQuiet`. */
    let lastScrollAt = 0;
    let quietTimer: number | null = null;
    let idleId: number | null = null;
    const ric = window.requestIdleCallback?.bind(window);
    const cancelIdle = window.cancelIdleCallback?.bind(window);

    const armIdle = () => {
      if (cancelled || instanceRef.current) return;
      idleId =
        ric !== undefined ? ric(start, { timeout: 4000 }) : window.setTimeout(start, 400);
    };

    const scheduleQuiet = () => {
      if (quietTimer !== null) window.clearTimeout(quietTimer);
      if (idleId !== null) {
        if (cancelIdle !== undefined) cancelIdle(idleId);
        else window.clearTimeout(idleId);
        idleId = null;
      }
      quietTimer = window.setTimeout(armIdle, SCROLL_QUIET_MS);
    };

    const onScroll = () => {
      lastScrollAt = performance.now();
      if (instanceRef.current) return;
      scheduleQuiet();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    // Scroll-ABSICHT zählt mit (F-15): Lenis erzeugt die ersten `scroll`-Events
    // erst einige Frames nach dem Mausrad — genau in dieser Lücke startete die
    // Aufnahme noch.
    window.addEventListener("wheel", onScroll, { passive: true });
    window.addEventListener("touchmove", onScroll, { passive: true });
    /*
     * Wurde noch NICHT gescrollt, entfällt die Ruhefrist.
     *
     * Sie ist dafür da, eine laufende Bewegung nicht zu unterbrechen — wenn
     * es keine gibt, verschiebt sie die Aufnahme nur weiter nach hinten, bis
     * der Besucher zu scrollen beginnt. Genau so landete sie regelmässig im
     * ersten Scroll: 300 ms Wartezeit plus 900 ms Ruhefrist trafen exakt den
     * Moment, in dem die meisten Besucher losscrollen.
     */
    /*
     * Noch nicht gescrollt: SOFORT starten, nicht erst im Leerlauf — in der
     * Ladephase meldet der Browser Leerlauf spät (Chunks, erster Motiv-Aufbau),
     * und der ~100-ms-Konstruktor rückte so wieder auf den frühen ersten
     * Scroll (Iteration 4).
     */
    const beginWatching = () =>
      window.setTimeout(() => {
        if (lastScrollAt === 0) start();
        else scheduleQuiet();
      }, LOAD_SETTLE_MS);
    if (document.readyState === "complete") beginWatching();
    else window.addEventListener("load", beginWatching, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onScroll);
      window.removeEventListener("touchmove", onScroll);
      window.removeEventListener("load", beginWatching);
      if (quietTimer !== null) window.clearTimeout(quietTimer);
      if (idleId !== null) {
        if (cancelIdle !== undefined) cancelIdle(idleId);
        else window.clearTimeout(idleId);
      }
      instanceRef.current?.destroy();
      instanceRef.current = null;
      setGlassMode("css");
    };
  }, [glassRootId, navRef]);

  return glassMode;
}
