import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { siteFiles } from "./scripts/site-files.plugin.ts";

/**
 * Das 3D-Bundle entsteht als natürlicher Chunk aus dem dynamischen `import()`
 * in `App.tsx` — bewusst KEIN `manualChunks` (Pipeline Phase 1, Schritt 4).
 */

/**
 * Schrift-Preload (CLAUDE.md 3: `font-display` + Preload). Als Plugin, weil die
 * Dateinamen erst beim Bauen einen Inhalts-Hash bekommen — ein von Hand
 * eingetragener Name wäre nach der ersten Schriftänderung still falsch.
 * Vorgeladen werden nur die beiden `latin`-Dateien, die tatsächlich
 * deklariert sind (styles/fonts.css).
 */
function schriftPreload(): Plugin {
  const treffer: string[] = [];
  return {
    name: "pp-font-preload",
    apply: "build",
    generateBundle(_optionen, bundle) {
      treffer.length = 0;
      for (const datei of Object.keys(bundle)) {
        if (/(archivo-latin-standard-normal|jetbrains-mono-latin-wght-normal)-[^/]*\.woff2$/.test(datei)) {
          treffer.push(datei);
        }
      }
    },
    transformIndexHtml(html) {
      if (treffer.length === 0) return html;
      const tags = treffer
        .map((d) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${d}">`)
        .join("\n    ");
      return html.replace("</head>", `  ${tags}\n  </head>`);
    },
  };
}


/**
 * 3D-BUNDLE PARALLEL LADEN. Der 3D-Chunk hängt an einem dynamischen `import()`
 * (bewusst, s. o.) — der Browser erfährt von ihm erst, wenn das Start-Bundle
 * geladen UND ausgeführt ist; die beiden grossen Dateien kamen dadurch
 * nacheinander. Dieses Plugin schreibt für die Routen mit Partikel-Motiv
 * `modulepreload`-Hinweise in den Kopf: beide laden gleichzeitig, ausgeführt
 * wird der 3D-Teil weiterhin erst, wenn die App ihn anfordert. Auf Seiten ohne
 * Motiv (und bei „Reduce effects") wird nichts vorgeladen.
 */
function motifPreload(): Plugin {
  const dateien: string[] = [];
  return {
    name: "pp-motif-preload",
    apply: "build",
    generateBundle(_optionen, bundle) {
      dateien.length = 0;
      for (const [name, chunk] of Object.entries(bundle)) {
        if (chunk.type !== "chunk" || !/MotifHost-[^/]*\.js$/.test(name)) continue;
        dateien.push(name);
        for (const imp of chunk.imports) if (/react-three-fiber/.test(imp)) dateien.push(imp);
      }
    },
    transformIndexHtml(html) {
      if (dateien.length === 0) throw new Error("[motif-preload] 3D-Chunk nicht gefunden");
      const liste = JSON.stringify(dateien.map((d) => `/${d}`));
      const script = `<script>(function(){try{var p=location.pathname;while(p.length>1&&p.charAt(p.length-1)==="/")p=p.slice(0,-1);if(["/","/work","/contact"].indexOf(p)<0)return;if(localStorage.getItem("pp-effects")==="reduced"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;${liste}.forEach(function(h){var l=document.createElement("link");l.rel="modulepreload";l.href=h;document.head.appendChild(l)})}catch(e){}})()</script>`;
      return html.replace("</head>", `  ${script}
  </head>`);
    },
  };
}

/**
 * ZEITSCHEIBEN FÜR DIE GLAS-BIBLIOTHEK (Iteration 4, QA-Befund F-15).
 *
 * `@ybouane/liquidglass` (MIT, AUDIT_LOG #15) rastert den Seiteninhalt einmalig
 * per eingebündeltem `html-to-image`. Dessen Klon-Schritt kopiert für JEDEN
 * Knoten die berechneten Styles und läuft als eine einzige Microtask-Kette —
 * gemessen 345–469 ms am Stück, ohne dass der Browser dazwischen einen Frame
 * zeichnen kann. Dazu linkt der Konstruktor seine drei Shader-Programme
 * synchron und fragt sofort Status und Uniform-Orte ab (weitere ~135 ms
 * Warten auf den GPU-Prozess).
 *
 * Dieser Build-Schritt ändert NUR die Zeitaufteilung, nicht das Ergebnis:
 *  1. Klonen und Serialisieren geben nach ~6 ms Arbeit bis nach dem nächsten
 *     gezeichneten Frame an den Browser zurück (der Klon ist danach identisch, er entsteht nur in
 *     Scheiben statt am Stück).
 *  2. Status-/Log-Abfragen der Shader laufen verzögert (Fehler werden weiter
 *     gemeldet, nur 1,5 s später), Uniform-Orte werden erst beim ersten
 *     Zugriff geholt — dann ist das parallele Linken längst fertig.
 *
 * Jede Ersetzung ist eine exakte Textstelle; fehlt eine (neue Bibliotheks-
 * version), bricht der Build ab, statt still ohne Zeitscheiben zu bauen.
 */
function glasZeitscheiben(): Plugin {
  const ziel = /@ybouane[\\/]liquidglass[\\/]dist[\\/]index\.js$/;
  const helfer = `
let __lgLast = performance.now();
let __lgWaiters = null;
// Scroll-Pause: solange der Besucher scrollt (und bis 1,8 s danach), ruht die
// Aufnahme ganz. Das Rastern des fertigen Seitenbilds (drawImage, s. u.) ist
// unteilbar und belegt die GPU mehrere hundert Millisekunden — es darf nie in
// eine Bewegung fallen. Noch nie gescrollt = Ruhe (Ladephase).
let __lgScrollAt = -1e9;
for (const __t of ["scroll", "wheel", "touchmove"]) addEventListener(__t, () => { __lgScrollAt = performance.now(); }, { passive: true, capture: true });
const __LG_QUIET_MS = 1800;
function __lgQuiet() {
  return new Promise((resolve) => {
    const check = () => {
      const wait = __LG_QUIET_MS - (performance.now() - __lgScrollAt);
      if (wait <= 0) resolve(); else setTimeout(check, Math.min(wait, 250));
    };
    check();
  });
}
function __lgYield(force) {
  if (performance.now() - __lgScrollAt < __LG_QUIET_MS) return __lgQuiet().then(() => __lgYield(true));
  if (!force && performance.now() - __lgLast < 6) return Promise.resolve();
  // Bis NACH dem nächsten gezeichneten Frame warten (rAF, dann Task): ein
  // blosser Task-Wechsel liess Chrome mehrere Scheiben ohne Frame dazwischen
  // abarbeiten. Alle Wartenden eines Frames teilen sich einen Zyklus.
  if (!__lgWaiters) {
    __lgWaiters = [];
    requestAnimationFrame(() => setTimeout(() => {
      const w = __lgWaiters; __lgWaiters = null; __lgLast = performance.now();
      w.forEach((r) => r());
    }, 0));
  }
  return new Promise((resolve) => __lgWaiters.push(resolve));
}
`;
  const ersetzungen: Array<[string, string]> = [
    [
      // 3. Nur bildwirksame Style-Eigenschaften kopieren. Chrome liefert ~370
      //    berechnete Eigenschaften je Knoten; für ein STATISCHES Abbild sind
      //    Animation/Übergang/Scroll/Interaktion wirkungslos und logische
      //    Eigenschaften (margin-block …) nur Dubletten der physischen, die
      //    weiter kopiert werden. Weniger Eigenschaften = kürzerer Klon und
      //    ein vielfach kleineres SVG zum Serialisieren.
      //    Zweiter Filter (15.11.2026): Eigenschaften, die diese Seite nirgends
      //    setzt (geprüft gegen styles/*.css) — ihr Wert ist überall der
      //    Browser-Standard, das Abbild bleibt gleich. 275 → rund 195 je Knoten.
      "  styleProps = toArray(window.getComputedStyle(document.documentElement));\n  return styleProps;",
      "  styleProps = toArray(window.getComputedStyle(document.documentElement)).filter((p) => !/^(-webkit-)?(animation|transition|scroll|overscroll|scrollbar|view-transition|view-timeline|timeline|anchor|position-try|position-anchor|position-area|container|contain-intrinsic|interpolate-size|app-region|cursor|pointer-events|user-select|user-modify|touch-action|caret|will-change|speak|math-|ruby|text-emphasis|shape-|offset|page|break-|orphans|widows|counter-|margin-block|margin-inline|padding-block|padding-inline|border-block|border-inline|border-start|border-end|inset-block|inset-inline|block-size|inline-size|min-block|min-inline|max-block|max-inline|overflow-block|overflow-inline|print-color|field-sizing|reading-flow|reading-order|forced-color|hyphenate|initial-letter|line-clamp|overlay|dynamic-range|interactivity|tap-highlight|highlight|rtl-ordering|locale|text-security|column-rule|mask|border-image|box-reflect)/.test(p)).filter((p) => !/^(corner-|row-rule|rule-overlap|column-(count|fill|height|span|width|wrap)|interest-|trigger-scope|window-drag|-webkit-box-|buffered-rendering|caption-side|empty-cells|table-layout|border-collapse|-webkit-border-(horizontal|vertical)-spacing|color-interpolation|color-rendering|flood-|lighting-color|marker-|font-synthesis|font-variant-(east-asian|emoji|alternates|position)|font-language-override|font-palette|font-size-adjust|image-orientation|line-break|quotes|resize|tab-size|text-autospace|text-combine|text-justify|text-orientation|text-spacing-trim|text-fit|text-underline-position|overflow-anchor|overflow-clip-margin|position-visibility|object-view-box|flex-line-count|baseline-source|border-shape|text-box|zoom|-webkit-user-drag|-webkit-line-break|-webkit-writing-mode|-webkit-text-combine|-webkit-text-orientation|accent-color|hyphens)/.test(p));\n  return styleProps;",
    ],
    [
      // 5. Die Iframe-Abfrage lief für JEDE Eigenschaft JEDES Knotens durch die
      //    Prototypenkette (gemessen 320 ms am Desktop, Startseite). Dieselbe
      //    Bedingung, nur die billigen Vergleiche zuerst — Ergebnis identisch.
      `      if (isInstanceOfElement(nativeNode, HTMLIFrameElement) && name === "display" && value === "inline") {`,
      `      if (name === "display" && value === "inline" && isInstanceOfElement(nativeNode, HTMLIFrameElement)) {`,
    ],
    [
      "async function cloneNode(node, options, isRoot) {",
      "async function cloneNode(node, options, isRoot) {\n  await __lgYield(false);",
    ],
    [
      "return Promise.resolve().then(() => new XMLSerializer().serializeToString(svg)).then(encodeURIComponent)",
      "return __lgYield(true).then(() => new XMLSerializer().serializeToString(svg)).then((x) => __lgYield(true).then(() => encodeURIComponent(x)))",
    ],
    [
      // 4. Startschritt `_handleResize` (Iteration 5c, QA-Befund F-15): legt die
      //    WebGL-Puffer in Grösse der GANZEN Seite an — gemessen 181 ms am Stück,
      //    genau beim frühen ersten Scroll. Jetzt in eigenem Frame und erst in
      //    Scroll-Ruhe (wie die übrige Aufnahme).
      "    this._sortedChildren = this._getSortedChildren();\n    this._handleResize();\n    await this.capture.prefetchFontEmbedCSS();",
      "    this._sortedChildren = this._getSortedChildren();\n    await __lgYield(true);\n    this._handleResize();\n    await __lgYield(true);\n    await this.capture.prefetchFontEmbedCSS();",
    ],
    [
      "  const svg = await toSvg(node, options);\n  const img = await createImage(svg);",
      "  const svg = await toSvg(node, options);\n  await __lgYield(true);\n  const img = await createImage(svg);",
    ],
    [
      // Unteilbarer Schritt: erst NACH Scroll-Ruhe und in einem eigenen Frame.
      "  context.drawImage(img, 0, 0, canvas.width, canvas.height);\n  return canvas;",
      "  await __lgYield(true);\n  context.drawImage(img, 0, 0, canvas.width, canvas.height);\n  return canvas;",
    ],
    [
      `    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("LiquidGlass shader compile error:", gl.getShaderInfoLog(s), src);
      return null;
    }
    return s;`,
      `    gl.compileShader(s);
    setTimeout(() => {
      if (!gl.isContextLost() && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error("LiquidGlass shader compile error:", gl.getShaderInfoLog(s), src);
      }
    }, 1500);
    return s;`,
    ],
    [
      `    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("LiquidGlass program link error:", gl.getProgramInfoLog(p));
    }
    return p;`,
      `    gl.linkProgram(p);
    setTimeout(() => {
      if (!gl.isContextLost() && !gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.error("LiquidGlass program link error:", gl.getProgramInfoLog(p));
      }
    }, 1500);
    return p;`,
    ],
    [
      `    const u = {};
    for (const n of names) {
      u[n] = gl.getUniformLocation(prog, n);
    }
    return u;`,
      `    const cache = {};
    return new Proxy(cache, {
      get(target, n) {
        if (typeof n !== "string" || !names.includes(n)) return target[n];
        if (!(n in target)) target[n] = gl.getUniformLocation(prog, n);
        return target[n];
      }
    });`,
    ],
  ];
  return {
    name: "pp-glass-time-slicing",
    enforce: "pre",
    transform(code, id) {
      if (!ziel.test(id.split("?")[0])) return null;
      let out = code;
      for (const [alt, neu] of ersetzungen) {
        const n = out.split(alt).length - 1;
        if (n !== 1) {
          throw new Error(`[glas-zeitscheiben] Textstelle ${n}× statt 1× gefunden — Bibliotheksversion prüfen: ${alt.slice(0, 60)}`);
        }
        out = out.replace(alt, neu);
      }
      return { code: helfer + out, map: null };
    },
  };
}

export default defineConfig({
  plugins: [glasZeitscheiben(), react(), schriftPreload(), motifPreload(), siteFiles()],
  // Im Dev-Server würde esbuild die Bibliothek vorbündeln und dabei am
  // Transform vorbeigehen — ausgenommen, damit Dev und Build gleich laufen.
  optimizeDeps: { exclude: ["@ybouane/liquidglass"] },
});
