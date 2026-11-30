# paulpignitter.com

[![CI](https://github.com/Queezo1/paulpignitter.com/actions/workflows/ci.yml/badge.svg)](https://github.com/Queezo1/paulpignitter.com/actions/workflows/ci.yml)

Source code of my portfolio, live at **[paulpignitter.com](https://paulpignitter.com)**.

React and TypeScript, a particle system simulated on the GPU, a 3D laptop, raw WebGL shaders for the project covers, and a Playwright suite that checks accessibility, privacy and the animations in three browsers. No template, no page builder.

## Highlights

- **GPU particles.** One particle instance for the whole site (GPGPU with `GPUComputationRenderer`): a chess knight that dissolves, a search tree, and a resting shape per page. A single scroll progress drives particles, camera and the path line.
- **Changing media.** The home page hands over on purpose from particles to a drawn line, to cards, to a ribbon that opens into the video reel, and back to particles.
- **Shader covers.** Each project page reveals its cover with its own fragment shader (tiles, facets, radar sweep, halftone, photo development, blueprint) in a small raw WebGL2 context, then answers the pointer with a ripple. It only renders while something moves.
- **Liquid glass navigation.** A WebGL refraction layer on the navbar, with a CSS fallback.
- **Spring physics everywhere.** Tilt, magnetic buttons, odometer counters and reveals run on springs (Motion), interruptible, never on fixed CSS easing.

## Quality

- **Playwright** end-to-end tests on desktop Chrome, Pixel 7 and iPhone (WebKit): navigation, every interaction with a drawer or menu, the scroll choreography, WebGL fallbacks and visual regression.
- **axe-core** scan (WCAG 2.1 AA) of every route.
- **Privacy test:** no request leaves the site before the visitor clicks; fonts are self-hosted; TikTok videos load only after a notice and a second click.
- **CI on every push and pull request:** type check, build, `npm audit`, the full Playwright suite (`.github/workflows/ci.yml`). Workflows run with a read-only token.

## Performance and accessibility

- Three.js is a separate chunk, never part of the initial bundle; it is preloaded in parallel only on pages that use it.
- Every canvas stops rendering when it is off screen or idle; device pixel ratio is capped.
- Responsive images in four widths; the cover shader loads the texture that fits its size.
- `prefers-reduced-motion` and a visible "Reduce effects" switch replace every canvas with a static poster of the same shape. Devices measured as too slow get the same.

## Stack

React 18 · TypeScript (strict) · Vite · React Three Fiber / Three.js · GSAP ScrollTrigger · Lenis · Motion · Vaul · Sonner · cmdk · Playwright · axe-core · Vercel

## Structure

| Layer | What | Where |
|---|---|---|
| Content | One typed file per project, plus profile, skills, videos and all UI strings | `src/content/` |
| Pages | Home, work, project detail, about, contact, legal, 404 | `src/pages/` |
| Motif | The particle system, its shapes and the scroll-driven host | `src/motif/` |
| 3D | The laptop on the home page | `src/three/` |
| Components | Cards, shader cover, reel, case-file chapters, navigation | `src/components/` |
| Scroll | One GSAP timeline for the home page, Lenis smooth scrolling | `src/lib/` |

## Run it

```bash
npm ci
npm run dev          # development server
npm run build        # type check + production build into dist/
npm run test:e2e     # Playwright suite
```

Node 24. `.npmrc` sets `ignore-scripts=true`: no dependency runs install scripts.

## Notes

- Project cover images were created with an AI image generator and are labelled as such on the site.
- Some code comments are in German; this repository is a published snapshot of my working repository.
- © Paul Pignitter. The code is public for reference; please ask before reusing it.
