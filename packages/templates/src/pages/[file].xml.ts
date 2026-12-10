import { planPages } from "@brotasites/schema/v1.3";
import type { APIRoute } from "astro";
import { loadAnyConfig, siteUrl12 } from "../lib/config";
import { pageHref } from "../v13/nav";

// sitemap.xml of a 1.3 site (E56 PR 5a): every page on the site's canonical address. The build
// writes it for every 1.3 site; the Worker serves it only on the published host, never on the
// preview or the testing address. The .zip export keeps it (docs/hosting.md). Other versions
// get no file.

export function getStaticPaths() {
  return loadAnyConfig().version === "1.3" ? [{ params: { file: "sitemap" } }] : [];
}

const xmlText = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const GET: APIRoute = () => {
  const loaded = loadAnyConfig();
  if (loaded.version !== "1.3") return new Response(null, { status: 404 });
  const origin = siteUrl12(loaded.config);
  const urls = planPages(loaded.config)
    .filter((item) => item.mode === "page")
    .map((item) => `  <url><loc>${xmlText(`${origin}${pageHref(item.id, "/")}`)}</loc></url>`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
};
