import { readdirSync } from "node:fs";
import type { Plugin } from "vite";

/**
 * Public address of the site. Used for canonical/OG tags, the sitemap and
 * robots.txt. Set SITE_URL in the build environment once the domain is known.
 */
const SITE_URL = (process.env.SITE_URL ?? "https://paulpignitter.com").replace(/[/]+$/, "");

const STATIC_ROUTES = ["/", "/work", "/about", "/contact", "/imprint", "/privacy"];

/**
 * sitemap.xml + robots.txt, generated from the SAME project files the pages
 * are built from: one file in src/content/projects = one URL. The file name
 * is the slug (enforced by `npm run new:project`), so nothing has to be
 * registered by hand. Also fills %SITE_URL% in index.html.
 */
export function siteFiles(): Plugin {
  const slugs = () =>
    readdirSync("src/content/projects")
      .filter((f) => f.endsWith(".ts") && f !== "index.ts" && !f.startsWith("_"))
      .map((f) => f.slice(0, -3))
      .sort();
  return {
    name: "pp-site-files",
    transformIndexHtml(html) {
      return html.split("%SITE_URL%").join(SITE_URL);
    },
    generateBundle() {
      const urls = [...STATIC_ROUTES, ...slugs().map((s) => `/work/${s}`)];
      const today = new Date().toISOString().slice(0, 10);
      const lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc><lastmod>${today}</lastmod></url>`),
        "</urlset>",
        "",
      ];
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: lines.join("\n") });
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: ["User-agent: *", "Allow: /", "", `Sitemap: ${SITE_URL}/sitemap.xml`, ""].join("\n"),
      });
    },
  };
}
