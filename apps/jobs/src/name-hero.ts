import type { DesignFeatures } from "@brotasites/engine";
import {
  type SiteConfig13,
  type SiteConfig13Input,
  withFineFinish,
  withNameHero,
} from "@brotasites/schema/v1.3";

// E58 PR 2 (docs/schema-1.3.md, "Name hero"): the name hero, only for directions drawn after it
// (`features.nameHero`). A direction drawn before keeps the compact hero it had, so an approved
// site never changes on a rebuild. E60: the same for the fitted titles (`features.fitTitles`,
// `design.titles: "fit"`). E63: and for the fine finish (`features.fineFinish`).

export function forDirection<T extends SiteConfig13 | SiteConfig13Input>(
  config: T,
  features: Pick<DesignFeatures, "nameHero" | "fitTitles" | "fineFinish">,
): T {
  const named = features.nameHero === true ? withNameHero(config) : config;
  const titled =
    features.fitTitles === true
      ? { ...named, design: { ...named.design, titles: "fit" as const } }
      : named;
  return features.fineFinish === true ? withFineFinish(titled) : titled;
}
