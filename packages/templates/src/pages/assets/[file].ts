import { GRAIN_SVG } from "@brotasites/catalog";
import type { APIRoute, GetStaticPaths } from "astro";
import { loadAnyConfig } from "../../lib/config";
import { findAsset } from "../../v12/lib/assets";
import { headerName } from "../../v12/lib/header-name";
import { detailColor, logoBrand, resolveTheme } from "../../v12/lib/theme";

// Files of a 1.2 site generated at build time: its stylesheet of tokens and the grain texture.
// 1.1 sites have none.
export const getStaticPaths: GetStaticPaths = () =>
  loadAnyConfig().version !== "1.1"
    ? [{ params: { file: "site.css" } }, { params: { file: "grain.svg" } }]
    : [];

export const GET: APIRoute = ({ params }) => {
  if (params.file === "grain.svg") {
    return new Response(GRAIN_SVG, { headers: { "Content-Type": "image/svg+xml" } });
  }
  const loaded = loadAnyConfig();
  if (loaded.version === "1.1") return new Response(null, { status: 404 });
  // E57 PR 1: a 1.3 site's 3rd brand color draws the ornaments of surface bands.
  // E57 PR 2: a 1.3 site with the logo decision colors its header, menu and footer tile from it.
  const { config } = loaded;
  const logo = logoBrand(config);
  const { css, identity } = resolveTheme(config, { detail: detailColor(config), logo });
  const hasLogo = identity.markStyle === "logo" && Boolean(findAsset(config.brand.logoAsset));
  const name = headerName(config, { hasLogo, logo });
  return new Response(name ? `${css}\n${name.css}` : css, {
    headers: { "Content-Type": "text/css" },
  });
};
