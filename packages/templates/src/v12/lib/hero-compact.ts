import type { SiteConfig } from "@brotasites/schema/v1.2";
import { HERO_LIMITS, isCompactHero } from "@brotasites/schema/v1.3";
import { hoursSummary } from "./hours";

// E57 PR 3: the compact hero (`design.heroText: "compact"`, written by formToSiteConfig13).
// Its tags are facts the client gave, never text the AI wrote.

/** Whether the config asks for the compact hero; stored configs without the marker do not. */
export function compactHero(config: { design: object }): boolean {
  return isCompactHero(config);
}

/** Up to 3 short facts: the district (or the city), "Desde <year>", the hours summary. */
export function heroTags(config: Pick<SiteConfig, "business">): string[] {
  const { business } = config;
  const place = business.address.district?.trim() || business.address.city.trim();
  return [
    place,
    business.foundedYear ? `Desde ${business.foundedYear}` : "",
    hoursSummary(business.openingHours) ?? "",
  ]
    .filter((tag) => tag.length > 0)
    .slice(0, HERO_LIMITS.tags);
}
