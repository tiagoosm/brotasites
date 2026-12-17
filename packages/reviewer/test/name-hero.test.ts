import { type SiteConfig13, withNameHero } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { HERO_NAME_TEXT_MAX_RATIO, heroFindings } from "../src/browser-checks.js";
import { checkConfig, heroTextFinding, shortenHeroText } from "../src/index.js";
import { fixture13 } from "./helpers.js";

// E58 PR 2: the name hero. Its text is re-derived from the answers and blocks when it drifts;
// in the browser its text block takes under 40% of the hero and holds nothing but the name, the
// line and the actions.

function named(): SiteConfig13 {
  return withNameHero(fixture13());
}
const heroOf = (config: SiteConfig13) => {
  const hero = config.sections.find((section) => section.id === "hero");
  if (hero?.id !== "hero") throw new Error("fixture");
  return hero;
};

describe("name hero in the browser", () => {
  it("allows 40% on a name hero and 45% on a compact one", () => {
    expect(HERO_NAME_TEXT_MAX_RATIO).toBe(0.4);
    expect(heroFindings({ ratio: 0.42, name: true }, 1280).map((f) => f.check)).toEqual([
      "hero-text-area",
    ]);
    expect(heroFindings({ ratio: 0.42 }, 1280)).toEqual([]);
    expect(heroFindings({ ratio: 0.38, name: true }, 1280)).toEqual([]);
  });

  it("blocks anything in the text block but the name, the line and the actions", () => {
    const [finding] = heroFindings({ name: true, extra: 1 }, 360);
    expect(finding?.check).toBe("hero-extra-text");
    expect(finding?.severity).toBe("high");
    expect(heroFindings({ extra: 1 }, 360)).toEqual([]);
  });
});

describe("name hero in the config", () => {
  it("passes when the text is the one the answers give", () => {
    expect(heroTextFinding(named())).toBeUndefined();
  });

  it("blocks a line with words the client did not give, and puts the answers back", () => {
    const config = named();
    const hero = heroOf(config);
    const line = hero.content.subtitle;
    hero.content.subtitle = "O melhor pão da cidade";
    const finding = heroTextFinding(config);
    expect(finding?.severity).toBe("high");
    expect(finding?.fix?.type).toBe("hero-text");
    const fixed = shortenHeroText(config);
    expect(heroOf(fixed).content.subtitle).toBe(line);
    expect(heroTextFinding(fixed)).toBeUndefined();
    expect(checkConfig(config).config).toBeDefined();
  });

  it("puts the business name back as the title", () => {
    const config = named();
    heroOf(config).content.title = "Pão quentinho todo dia";
    expect(heroTextFinding(config)).toBeDefined();
    expect(heroOf(shortenHeroText(config)).content.title).toBe(config.business.name);
  });
});
