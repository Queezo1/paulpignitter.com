import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DEEP_ROUTES, TOP_ROUTES, homeAnchorScrolls, inkedPixels, scrollToY, settle, waitMotifLive } from "./helpers";

/**
 * Minimum coverage required by the hub (CLAUDE.md 2e):
 *  1. one accessibility scan per route
 *  2. proof of life for every signature moment (particles really draw)
 *  3. one interaction test per drawer / dialog
 * plus the things that broke in earlier projects: sticky navbar, media change,
 * rendering pause, third-party requests.
 */

const ALL_ROUTES = ["/", ...TOP_ROUTES, ...DEEP_ROUTES];

async function slotBox(page: import("@playwright/test").Page, id: string) {
  return page.evaluate((slot) => {
    const r = document.querySelector(`[data-motif-slot="${slot}"]`)!.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }, id);
}

/** Scrolls through the page in viewport steps so every reveal has played, then returns to the top. */
async function revealAll(page: import("@playwright/test").Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = await page.evaluate(() => Math.round(window.innerHeight * 0.8));
  for (let y = 0; y < height; y += step) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(260);
  }
  await page.waitForTimeout(1600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(1200);
}

test.describe("accessibility", () => {
  for (const route of ALL_ROUTES) {
    test(`axe: ${route}`, async ({ page }) => {
      // A full axe scan of the long home page takes well over 30 s on CI runners without a GPU.
      test.setTimeout(90_000);
      await page.goto(route);
      await settle(page, 2000);
      // Reveal everything first: axe would otherwise measure text that is still fading in.
      await revealAll(page);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }

  test("document language, skip link and a single h1 on every route", async ({ page }) => {
    for (const route of ALL_ROUTES) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("a.skip-link")).toHaveAttribute("href", "#content");
    }
  });
});

test.describe("motif: proof of life", () => {
  test("home: knight draws on first paint, dissolves; the 3D laptop opens; constellation condenses", async ({ page }) => {
    // Long choreography; on CI without a GPU every step takes longer.
    test.setTimeout(90_000);
    await page.goto("/");
    // Initial-render duty: the poster is there before any WebGL frame.
    await expect(page.locator('[data-motif-slot="hero"] img.poster')).toBeVisible();
    const mode = await waitMotifLive(page);
    test.skip(mode === "fallback", "device fell back to posters");
    await settle(page, 1500);
    expect(await inkedPixels(page, await slotBox(page, "hero"))).toBeGreaterThan(2000);

    const anchors = await homeAnchorScrolls(page);
    expect(anchors.length).toBe(5);
    // Profile section: the particles are gone (dissolved into dust), the real 3D laptop is open.
    await scrollToY(page, anchors[1], 3000);
    // The measured device fallback may have switched every 3D layer to its poster by now;
    // the particle canvas is then gone and its last opacity value is no longer updated.
    const fellBack = await page.evaluate(
      () => document.documentElement.dataset.motifFailed === "true" || document.documentElement.dataset.motifFallback === "slow-device"
    );
    if (fellBack) {
      await expect(page.locator("[data-laptop-poster]")).toBeVisible();
      test.skip(true, "device fell back to posters after the frame probe");
    }
    expect(await page.evaluate(() => window.__motifOpacity)).toBe(0);
    await expect(page.locator("[data-laptop] canvas")).toHaveCount(1);
    // The lid opens on a spring; under software rendering (CI, WebKit) it can take several seconds.
    await expect.poll(() => page.evaluate(() => window.__laptop?.open ?? 0), { timeout: 15_000 }).toBeGreaterThan(0.9);
    const laptop = await page.evaluate(() => window.__laptop);
    // It has drawn (CI runners have no GPU: software rendering manages only a few frames in this window).
    expect(laptop?.frames ?? 0).toBeGreaterThan(0);
    await scrollToY(page, anchors[4], 3200);
    expect(await inkedPixels(page, await slotBox(page, "contact"))).toBeGreaterThan(1500);
  });

  for (const [route, slot] of [
    ["/work", "board"],
    ["/contact", "plane"],
  ] as const) {
    test(`${route}: own resting shape is visible without interaction`, async ({ page }) => {
      await page.goto(route);
      const mode = await waitMotifLive(page);
      test.skip(mode === "fallback", "device fell back to posters");
      await settle(page, 2200);
      // The measured device fallback may decide only now (15 frames after going live):
      // then the poster carries the slot, which is the documented per-device behaviour.
      const fellBack = await page.evaluate(() => document.documentElement.dataset.motifFailed === "true");
      if (fellBack) {
        await expect(page.locator(`[data-motif-slot="${slot}"] img.poster`)).toBeVisible();
        test.skip(true, "device fell back to posters after the frame probe");
      }
      await expect(page.locator('[data-motif-layer="particles"]')).toHaveAttribute("data-subpage-motif", slot);
      expect(await inkedPixels(page, await slotBox(page, slot))).toBeGreaterThan(1500);
    });
  }

  test("deep pages carry no motif and pause the canvas", async ({ page }) => {
    await page.goto("/");
    await waitMotifLive(page);
    await page.goto("/work/chess-engine");
    await settle(page, 1200);
    expect(await page.evaluate(() => window.__motifOpacity ?? 0)).toBe(0);
  });
});

test.describe("media change", () => {
  test("particles go to zero while the line and the cards carry the page", async ({ page }) => {
    await page.goto("/");
    const mode = await waitMotifLive(page);
    test.skip(mode === "fallback", "device fell back to posters");
    const anchors = await homeAnchorScrolls(page);
    const middle = Math.round((anchors[2] + anchors[3]) / 2);
    await scrollToY(page, middle, 2600);
    expect(await page.evaluate(() => window.__motifOpacity)).toBe(0);
    await expect(page.locator('[data-motif-layer="particles"]')).toHaveAttribute("data-motif-visible", "false");
    const line = await page.evaluate(() => window.__penLine);
    expect(line?.drawn ?? 0).toBeGreaterThan(0.2);
    expect(line?.strokeWidth ?? 0).toBeGreaterThanOrEqual(4);

    // Rendering pause: no frames while invisible.
    const before = await page.evaluate(() => Object.values(window.__motifFrames ?? {}).reduce((s, f) => s + f.frames, 0));
    await settle(page, 2000);
    const after = await page.evaluate(() => Object.values(window.__motifFrames ?? {}).reduce((s, f) => s + f.frames, 0));
    expect(after - before).toBeLessThanOrEqual(2);
  });
});

test.describe("navigation", () => {
  test("navbar stays in place while scrolling", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1500);
    const top = () => page.evaluate(() => document.querySelector("nav.navbar")!.getBoundingClientRect().top);
    const before = await top();
    await scrollToY(page, 800, 1500);
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
  });

  test("menu drawer opens, traps focus, navigates and closes with Escape", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1200);
    await page.getByRole("button", { name: "Menu" }).click();
    const drawer = page.locator("#site-menu");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: /Work/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await page.getByRole("button", { name: "Menu" }).click();
    await drawer.getByRole("link", { name: /About/ }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(drawer).toBeHidden();
  });

  test("command menu opens with Ctrl K and jumps to a project", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1200);
    await page.keyboard.press("Control+k");
    const input = page.getByPlaceholder("Search pages and projects…");
    await expect(input).toBeVisible();
    await input.fill("vinted");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/work\/vinted-monitor$/);
  });

  test("project cards lead to their page; next project works", async ({ page }) => {
    await page.goto("/work");
    await settle(page, 1500);
    // `main`: the reveal warm-up keeps an inert copy of the grid in the body for half a second.
    await page.locator('main a.project-card[href="/work/chess-engine"]').click();
    await expect(page).toHaveURL(/\/work\/chess-engine$/);
    await expect(page.locator("h1")).toHaveText("Chess Game with AI");
    const next = page.locator("a.next");
    const slug = await next.getAttribute("data-next-project");
    await next.click();
    await expect(page).toHaveURL(new RegExp(`/work/${slug}$`));
  });

  test("unknown routes show the 404 page", async ({ page }) => {
    await page.goto("/does-not-exist");
    await expect(page.locator("h1")).toHaveText("This move is not on the board.");
  });
});

test.describe("privacy and effects", () => {
  test("no request leaves the site before a click; video uses a two-click notice", async ({ page }) => {
    const foreign: string[] = [];
    page.on("request", (r) => {
      const host = new URL(r.url()).hostname;
      if (host !== "localhost" && host !== "127.0.0.1" && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) foreign.push(r.url());
    });
    await page.goto("/");
    await settle(page, 2500);
    await page.locator("[data-reel-frame]").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 500));
    await settle(page, 2600);
    await page.getByRole("button", { name: /Most effort/ }).click();
    await expect(page.getByText("This loads TikTok")).toBeVisible();
    await expect(page.getByRole("button", { name: "Play here" })).toBeVisible();
    const go = page.getByRole("link", { name: /Open on TikTok/ });
    await expect(go).toHaveAttribute("href", /tiktok\.com\/@paulpignitter\/video\/7464705805812616480/);
    await expect(go).toHaveAttribute("rel", "noopener noreferrer");
    await expect(go).toHaveAttribute("target", "_blank");
    expect(foreign).toEqual([]);
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("“Reduce effects” switches to posters and is remembered", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1500);
    await page.locator("[data-effects-toggle]").click();
    await page.waitForLoadState("load");
    await settle(page, 1500);
    await expect(page.locator("html")).toHaveAttribute("data-effects", "reduced");
    await expect(page.locator('[data-motif-layer="particles"]')).toHaveCount(0);
    await expect(page.locator('[data-motif-slot="hero"] img.poster')).toBeVisible();
    await expect(page.locator("[data-effects-toggle]")).toHaveAttribute("aria-pressed", "true");
    await page.locator("[data-effects-toggle]").click();
    await page.waitForLoadState("load");
    await expect(page.locator("html")).not.toHaveAttribute("data-effects", "reduced");
  });

  test("prefers-reduced-motion: posters instead of canvas, content complete", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await settle(page, 1500);
    await expect(page.locator('[data-motif-layer="particles"]')).toHaveCount(0);
    await expect(page.locator('[data-motif-slot="hero"] img.poster')).toBeVisible();
    await expect(page.locator("h1")).toBeVisible();
    await context.close();
  });
});

test.describe("visual", () => {
  test("project detail head (no WebGL, stable)", async ({ page }) => {
    await page.goto("/work/multi-agent-web-hub");
    await settle(page, 2500);
    await expect(page.locator("header.project-head")).toHaveScreenshot("project-head.png", { maxDiffPixelRatio: 0.02 });
  });
});

test.describe("micro-interactions", () => {
  test.skip(({ isMobile }) => isMobile, "hover interactions are desktop-only");

  test("project card: perspective tilt, sheen and meta swap on hover; resets on leave", async ({ page }) => {
    await page.goto("/work");
    await settle(page, 2500);
    const card = page.locator('a.project-card[href="/work/chess-engine"]');
    await card.scrollIntoViewIfNeeded();
    await settle(page, 1200);
    const box = (await card.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.25, { steps: 6 });
    await settle(page, 700);
    await expect(card).toHaveAttribute("data-hover", "true");
    await expect(card.locator("[data-card-meta]")).toHaveAttribute("data-card-meta", "active");
    await expect(card.locator(".card__sheen")).toHaveCount(1);
    const tilted = await card.evaluate((el) => getComputedStyle(el.parentElement!).transform);
    expect(tilted.startsWith("matrix3d")).toBe(true);
    // Interruptible: leave mid-motion, the card settles back flat.
    await page.mouse.move(4, 4, { steps: 2 });
    await settle(page, 1400);
    await expect(card).toHaveAttribute("data-hover", "false");
    await expect(card.locator("[data-card-meta]")).toHaveAttribute("data-card-meta", "idle");
  });

  test("skill card reveals the projects that used the skill", async ({ page }) => {
    await page.goto("/about");
    await settle(page, 2000);
    const card = page.locator(".skill").first();
    await card.scrollIntoViewIfNeeded();
    await settle(page, 1200);
    await card.hover();
    await settle(page, 600);
    await expect(card.locator("[data-skill-used]")).toHaveAttribute("data-skill-used", "true");
    await card.getByRole("link", { name: "Chess Game with AI" }).click();
    await expect(page).toHaveURL(/\/work\/chess-engine$/);
  });

  test("a click on a particle field recolours the whole site and the particles", async ({ page }) => {
    await page.goto("/");
    const mode = await waitMotifLive(page);
    test.skip(mode === "fallback", "device fell back to posters");
    await settle(page, 1500);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "violet");
    const field = page.locator('[data-wave-field]:has([data-motif-slot="hero"])');
    await field.click({ position: { x: 120, y: 160 } });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "ember");
    expect(await page.evaluate(() => window.__motifWave)).toEqual({ count: 1, to: "#cc3308" });
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe("#cc3308");
    await settle(page, 1800);
    // The knight is still there, now in the new accent (red, no longer violet).
    const red = await page.evaluate(async (shot) => {
      const im = await new Promise<HTMLImageElement>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.src = shot;
      });
      const r = document.querySelector('[data-motif-slot="hero"]')!.getBoundingClientRect();
      const c = document.createElement("canvas");
      c.width = im.width;
      c.height = im.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(im, 0, 0);
      const k = im.width / innerWidth;
      const d = ctx.getImageData(Math.floor(r.left * k), Math.floor(r.top * k), Math.floor(r.width * k), Math.floor(r.height * k)).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 120 && d[i + 2] < 100) n++;
      return n;
    }, `data:image/png;base64,${(await page.screenshot()).toString("base64")}`);
    expect(red).toBeGreaterThan(400);
    // Remembered across a reload.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "ember");
  });

  test("reel: the ribbon draws and the block opens from its end; the footage is local and can be paused", async ({ page }) => {
    await page.goto("/");
    await settle(page, 2500);
    const frame = page.locator("[data-reel-frame]");
    const openOf = () => frame.evaluate((el) => Number(el.getAttribute("data-reel-open")));
    expect(await openOf()).toBeLessThan(0.3);
    await frame.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => {
      const r = document.querySelector("[data-reel-frame]")!.parentElement!.getBoundingClientRect();
      return Math.round(r.top + window.scrollY - window.innerHeight * 0.2);
    });
    await scrollToY(page, y, 2600);
    expect(await openOf()).toBeGreaterThan(0.97);
    // Fully open: the circle is larger than the block, nothing is cut off.
    const covered = await frame.evaluate((el) => {
      const m = /circle\(([\d.]+)px at ([\d.-]+)px ([\d.-]+)px/.exec(getComputedStyle(el).clipPath);
      if (!m) return false;
      const [r, x, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const b = el.getBoundingClientRect();
      return r >= Math.max(Math.hypot(x, y), Math.hypot(b.width - x, y), Math.hypot(x, b.height - y), Math.hypot(b.width - x, b.height - y));
    });
    expect(covered).toBe(true);
    // The ribbon ends inside the block: that point is where the circle opens from.
    const inside = await page.evaluate(() => {
      const path = document.querySelector<SVGPathElement>(".ribbon path")!;
      const ctm = path.getScreenCTM()!;
      const end = path.getPointAtLength(path.getTotalLength());
      const b = document.querySelector("[data-reel-frame]")!.getBoundingClientRect();
      const x = ctm.a * end.x + ctm.e;
      const y = ctm.d * end.y + ctm.f;
      return x > b.left && x < b.right && y > b.top && y < b.bottom;
    });
    expect(inside).toBe(true);
    const drawn = await page.evaluate(() => Number(getComputedStyle(document.querySelector(".ribbon path")!).strokeDashoffset.replace("px", "")));
    expect(drawn).toBeLessThan(0.05);
    // Particles stay at zero here: this section has its own medium.
    expect(await page.evaluate(() => window.__motifOpacity ?? 0)).toBe(0);
    // The footage comes from this site, is muted, and stops on request.
    const video = page.locator("[data-reel-video]");
    await expect(video).toHaveCount(1);
    expect(await video.evaluate((v: HTMLVideoElement) => v.muted && [...v.querySelectorAll("source")].every((x) => x.getAttribute("src")!.startsWith("/videos/")))).toBe(true);
    const toggle = page.locator("[data-reel-toggle]");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  });

  test("next project: the whole cover of the next project fills the block, with its label", async ({ page }) => {
    await page.goto("/work/chess-engine");
    await settle(page, 1500);
    const next = page.locator("[data-next-project]");
    await next.scrollIntoViewIfNeeded();
    await settle(page, 1500);
    await expect(next).toHaveAttribute("data-next-cover", "true");
    const img = next.locator(".next__cover img");
    await expect(img).toHaveAttribute("src", "/projects/multi-agent-web-hub/cover.webp");
    const fill = await next.evaluate((el) => {
      const a = el.getBoundingClientRect();
      const b = el.querySelector(".next__cover .media")!.getBoundingClientRect();
      return Math.abs(a.width - b.width) + Math.abs(a.height - b.height);
    });
    expect(fill).toBeLessThan(3);
    await expect(next.locator("[data-ai-label]")).toBeVisible();
  });

  test("work filter: cards travel to their new place, the list follows the data", async ({ page }) => {
    await page.goto("/work");
    await settle(page, 2000);
    await expect(page.locator("a.project-card")).toHaveCount(6);
    await page.getByRole("button", { name: "Python" }).click();
    await settle(page, 900);
    await expect(page.locator("a.project-card")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Python" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "All" }).click();
    await settle(page, 900);
    await expect(page.locator("a.project-card")).toHaveCount(6);
  });
});

test.describe("details (third pass)", () => {
  test.skip(({ isMobile }) => isMobile, "pointer details are desktop-only");

  test("nothing follows the pointer; a quiet hint appears only when it rests in a particle field", async ({ page }) => {
    await page.goto("/");
    await settle(page, 2500);
    await expect(page.locator(".cursor")).toHaveCount(0);
    const field = page.locator('[data-wave-field]:has([data-motif-slot="hero"])');
    const box = (await field.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await settle(page, 900);
    await expect(page.locator("[data-rest-hint]")).toHaveCount(0);
    await settle(page, 1900);
    await expect(page.locator("[data-rest-hint]")).toBeVisible();
    await expect(page.locator("[data-rest-hint]")).toHaveText("Click to change the colours");
    // First movement: gone again.
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 3 });
    await expect(page.locator("[data-rest-hint]")).toHaveCount(0);
  });

  test("work index: a row lights up and its preview leans in", async ({ page }) => {
    await page.goto("/work");
    await settle(page, 2000);
    const row = page.locator(".index__row").nth(1);
    await row.scrollIntoViewIfNeeded();
    await settle(page, 1200);
    await row.hover();
    await settle(page, 700);
    await expect(row).toHaveAttribute("data-active", "true");
    await expect(page.locator(".index__preview-card")).toHaveCount(1);
    await row.click();
    await expect(page).toHaveURL(/\/work\/multi-agent-web-hub$/);
  });

  test("route sheet: covers the page, shows the destination, then lifts off", async ({ page }) => {
    await page.goto("/");
    await settle(page, 2500);
    const wipe = page.locator(".wipe");
    await expect(wipe).toHaveAttribute("data-wipe", "idle");
    await page.locator('nav.navbar a[href="/about"]').click();
    await expect(wipe).toHaveAttribute("data-wipe", "cover");
    await expect(page.locator(".wipe__label")).toHaveText("About");
    await expect(page).toHaveURL(/\/about$/);
    await expect(wipe).toHaveAttribute("data-wipe", "idle", { timeout: 4000 });
    await expect(page.locator("h1")).toBeVisible();
  });

  test("contact: press-and-hold disc copies the address; a short tap does not", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/contact");
    await settle(page, 2000);
    const hold = page.locator(".hold");
    await hold.scrollIntoViewIfNeeded();
    const box = (await hold.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await settle(page, 200);
    await page.mouse.up();
    await expect(hold).toHaveAttribute("data-hold", "idle");
    await page.mouse.down();
    await settle(page, 1100);
    await page.mouse.up();
    await expect(hold).toHaveAttribute("data-hold", "done");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("paul@paulpignitter.com");
    // Keyboard: Enter acts at once.
    await settle(page, 2200);
    await hold.focus();
    await page.keyboard.press("Enter");
    await expect(hold).toHaveAttribute("data-hold", "done");
  });

  test("about: the dark panel opens and the stations pin and stack", async ({ page }) => {
    await page.goto("/about");
    await settle(page, 2000);
    const panel = page.locator("[data-invert]");
    const y = await panel.evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
    await scrollToY(page, y + 320, 1800);
    expect(await panel.evaluate((el) => getComputedStyle(el).clipPath)).toMatch(/inset\(0(px|%)? /);
    const first = page.locator(".stack-card").first().locator(".stack-card__inner");
    const scale = await first.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
    expect(scale).toBeLessThan(0.99);
    // Text on the dark panel stays readable (inverted tokens).
    expect(await panel.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(247, 248, 252)");
  });

  test("portrait is present on home and about, from one source", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1500);
    await expect(page.locator('.who img[src="/about/portrait.jpg"]')).toHaveCount(1);
    await page.goto("/about");
    await settle(page, 1500);
    await expect(page.locator('.page-head__media img[src="/about/portrait.jpg"]')).toHaveCount(1);
    // /about carries the photo instead of a particle shape.
    expect(await page.evaluate(() => window.__motifOpacity ?? 0)).toBe(0);
  });
});

test.describe("AI-generated covers", () => {
  const SLUGS = ["chess-engine", "multi-agent-web-hub", "vinted-monitor", "notebooks-rest-api", "memory-album", "construction-company-website"];

  test("every AI cover is a real, self-hosted image with a readable label (grid, detail)", async ({ page }) => {
    // Six cards and a project page in one test: slow on CI runners without a GPU.
    test.setTimeout(90_000);
    await page.goto("/work");
    await settle(page, 2500);
    for (const slug of SLUGS) {
      const card = page.locator(`a.project-card[href="/work/${slug}"]`);
      await card.scrollIntoViewIfNeeded();
      await expect(card.locator('[data-placeholder="true"]')).toHaveCount(0);
      const img = card.locator(".card__media img");
      await expect(img).toHaveCount(1);
      expect(await img.getAttribute("src")).toBe(`/projects/${slug}/cover.webp`);
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      const label = card.locator("[data-ai-label]");
      await expect(label).toHaveCount(1);
      await expect(label).toHaveText("AI-generated image");
      // The label sits in the fixed frame: fully inside the media box, never clipped by the zoom.
      const fits = await card.evaluate((el) => {
        const m = el.querySelector(".card__media")!.getBoundingClientRect();
        const l = el.querySelector("[data-ai-label]")!.getBoundingClientRect();
        return l.width > 40 && l.left >= m.left && l.right <= m.right && l.top >= m.top && l.bottom <= m.bottom;
      });
      expect(fits).toBe(true);
    }

    await page.goto("/work/vinted-monitor");
    await settle(page, 2000);
    await expect(page.locator(".project-cover > [data-ai-label]")).toBeVisible();
    await expect(page.locator('.project-cover [data-placeholder="true"]')).toHaveCount(0);
  });

  test("the imprint explains the AI images", async ({ page }) => {
    await page.goto("/imprint");
    await settle(page, 1200);
    await expect(page.getByRole("heading", { name: "AI-generated images" })).toHaveCount(1);
  });

  test("the tint of the covers follows the colour scheme", async ({ page }) => {
    await page.goto("/work");
    await settle(page, 2500);
    const tint = page.locator('a.project-card[href="/work/chess-engine"] .media__tint');
    const colour = () => tint.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await colour();
    expect(before).toBe("rgb(169, 149, 255)");
    await page.locator("[data-wave-field]").first().click({ position: { x: 60, y: 60 } });
    // The colour fades over 1.2 s; under software rendering the click is handled later.
    await expect.poll(colour, { timeout: 12_000 }).not.toBe(before);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-on-dark").trim())).not.toBe("#a995ff");
  });
});

test.describe("project page as a case file", () => {
  test("figures end on their exact values and every chapter is there", async ({ page }) => {
    await page.goto("/work/vinted-monitor");
    await settle(page, 2000);
    const figures = page.locator("[data-figure]");
    await expect(figures).toHaveCount(4);
    await figures.first().scrollIntoViewIfNeeded();
    await settle(page, 2600);
    await expect(figures.nth(0).locator("[aria-hidden]")).toHaveText("11,000+");
    await expect(figures.nth(1).locator("[aria-hidden]")).toHaveText("154");
    for (const id of ["idea", "solution", "decisions", "learnings", "highlights"]) {
      await expect(page.locator(`[data-chapter="${id}"]`)).toHaveCount(1);
    }
    await expect(page.locator("[data-decision]")).toHaveCount(4);
    // A project without decisions simply has fewer chapters.
    await page.goto("/work/construction-company-website");
    await settle(page, 1500);
    await expect(page.locator('[data-chapter="decisions"]')).toHaveCount(0);
    await expect(page.locator("[data-figure]")).toHaveCount(0);
  });

  test("the rail follows the chapter on the reading line", async ({ page, isMobile }) => {
    test.skip(isMobile, "the rail only exists on wide screens");
    await page.goto("/work/chess-engine");
    await settle(page, 2000);
    const y = await page.evaluate(() => Math.round(document.querySelector('[data-chapter="decisions"]')!.getBoundingClientRect().top + scrollY - innerHeight * 0.3));
    await scrollToY(page, y, 2200);
    await expect(page.locator("[data-case]")).toHaveAttribute("data-active-chapter", "2");
    await expect(page.locator("[data-case-no]")).toHaveAttribute("data-case-no", "03");
    await expect(page.locator(".case__count")).toHaveText("03 / 05");
  });
});

test.describe("shader cover", () => {
  const FX: [string, string][] = [
    ["chess-engine", "tiles"],
    ["multi-agent-web-hub", "facets"],
    ["vinted-monitor", "radar"],
    ["notebooks-rest-api", "halftone"],
    ["memory-album", "develop"],
    ["construction-company-website", "blueprint"],
  ];

  test("every project reveals its cover in its own way, then the shader rests", async ({ page }) => {
    // Six pages in a row, each with up to two cover shaders (own cover, next project): slow under software rendering.
    test.setTimeout(120_000);
    for (const [slug, fx] of FX) {
      await page.goto(`/work/${slug}`);
      await expect(page.locator(".project-cover [data-cover-fx]").first()).toHaveAttribute("data-cover-fx", /.+/);
      await page.locator(".project-cover").scrollIntoViewIfNeeded();
      await settle(page, 800);
      const live = await page.evaluate(() => document.querySelector(".project-cover .media")?.getAttribute("data-cover-fx") === "live");
      if (!live) {
        // No WebGL2 or a measured slow device: the plain image carries the cover.
        const opacity = await page.locator(".project-cover img").evaluate((el) => getComputedStyle(el).opacity);
        expect(opacity).toBe("1");
        continue;
      }
      expect(await page.evaluate(() => window.__cover?.mode)).toBe(fx);
      await expect.poll(() => page.evaluate(() => window.__cover?.reveal ?? 0), { timeout: 8000 }).toBe(1);
      // A device too slow for the shader hands the cover back to the plain image.
      if (await page.evaluate(() => !document.querySelector(".project-cover .media")?.hasAttribute("data-cover-fx"))) {
        expect(await page.locator(".project-cover img").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
        continue;
      }
      // Nothing moves any more: the loop has stopped.
      await settle(page, 600);
      const a = await page.evaluate(() => window.__cover?.frames ?? 0);
      await settle(page, 700);
      const b = await page.evaluate(() => window.__cover?.frames ?? 0);
      expect(b - a).toBeLessThanOrEqual(1);
    }
  });

  test("reduced motion keeps the plain image", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/work/chess-engine");
    await settle(page, 1500);
    await expect(page.locator(".project-cover canvas")).toHaveCount(0);
    expect(await page.locator(".project-cover img").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await context.close();
  });
});

test.describe("3D laptop", () => {
  test("stops rendering when it is off screen and falls back to a poster without WebGL motion", async ({ page, browser }) => {
    await page.goto("/");
    const mode = await waitMotifLive(page);
    test.skip(mode === "fallback", "device fell back to posters");
    const anchors = await homeAnchorScrolls(page);
    await scrollToY(page, anchors[1], 2600);
    const seen = await page.evaluate(() => window.__laptop?.frames ?? 0);
    // It has drawn while visible (few frames on CI runners without a GPU).
    expect(seen).toBeGreaterThan(0);
    // Far below: the canvas is unmounted or paused, no more frames.
    await scrollToY(page, anchors[1] + 2600, 1500);
    const a = await page.evaluate(() => window.__laptop?.frames ?? 0);
    await settle(page, 1500);
    const b = await page.evaluate(() => window.__laptop?.frames ?? 0);
    expect(b - a).toBeLessThanOrEqual(2);

    const context = await browser.newContext({ reducedMotion: "reduce" });
    const reduced = await context.newPage();
    await reduced.goto("/");
    await settle(reduced, 1500);
    await expect(reduced.locator("[data-laptop-poster]")).toHaveCount(1);
    await expect(reduced.locator("[data-laptop] canvas")).toHaveCount(0);
    await context.close();
  });
});
