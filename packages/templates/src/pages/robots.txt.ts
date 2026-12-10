import type { APIRoute } from "astro";
import { loadAnyConfig, siteUrl12 } from "../lib/config";

// A 1.3 site names its sitemap (E56 PR 5a). The Worker serves sitemap.xml only on the
// published host; on the preview the line points to an address crawlers never reach from it.
export const GET: APIRoute = () => {
  const loaded = loadAnyConfig();
  const sitemap =
    loaded.version === "1.3" ? `Sitemap: ${siteUrl12(loaded.config)}/sitemap.xml\n` : "";
  return new Response(`User-agent: *\nAllow: /\n${sitemap}`, {
    headers: { "Content-Type": "text/plain" },
  });
};
