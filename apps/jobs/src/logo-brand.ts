import { type LogoPalette, logoHeader } from "@brotasites/catalog";
import type { DesignFeatures } from "@brotasites/engine";
import type { LogoFacts } from "@brotasites/generator";
import type { SiteConfig13, SiteConfig13Input } from "@brotasites/schema/v1.3";

// E57 PR 2 (docs/art-direction.md, "Logo"): the build stores the logo's facts, the header
// decision taken from them and the logo's font match, only for directions drawn after the smart
// logo (`features.smartLogo`). A direction drawn before keeps its config, so an approved site
// never changes on a rebuild. The decision is taken on the palette as it ends (overrides
// included), the one the reviewer re-derives it from.

export function withSmartLogo<T extends SiteConfig13 | SiteConfig13Input>(
  config: T,
  features: DesignFeatures,
  facts: LogoFacts | undefined,
): T {
  const identity = config.design.identity;
  if (features.smartLogo !== true || !facts || identity?.markStyle !== "logo") return config;
  const palette = { ...identity.palette, ...config.design.overrides?.colors } as LogoPalette;
  return {
    ...config,
    brand: {
      ...config.brand,
      logo: {
        facts,
        header: logoHeader(facts, palette),
        ...(features.logoHasText !== undefined ? { hasText: features.logoHasText } : {}),
      },
      ...(features.fontMatch ? { fontMatch: features.fontMatch } : {}),
    },
  };
}
