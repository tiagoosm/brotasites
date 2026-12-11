import { variants } from "@brotasites/catalog";
import { siteConfigSchema } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { recompose, SAFETY_VARIANTS, safetyComposition } from "../src/compose.js";
import { fixture } from "./helpers.js";

describe("recompose", () => {
  it("gives sections other allowed variants and keeps the rest of the identity", () => {
    const config = fixture();
    const before = config.design.identity;
    const next = recompose(config, "seed-2", variants);
    const after = next.design.identity;
    expect(before && after).toBeTruthy();
    if (!before || !after) return;
    expect(after.palette).toEqual(before.palette);
    expect(after.fontPair).toBe(before.fontPair);
    expect(after.personality).toBe(before.personality);
    const changed = Object.entries(after.sectionVariants).filter(
      ([section, id]) =>
        before.sectionVariants[section as keyof typeof before.sectionVariants] !== id,
    );
    expect(changed.length + (after.heroVariant !== before.heroVariant ? 1 : 0)).toBeGreaterThan(0);
    expect(siteConfigSchema.safeParse(next).success).toBe(true);
  });

  it("is deterministic for a seed", () => {
    const config = fixture();
    expect(recompose(config, "a", variants)).toEqual(recompose(config, "a", variants));
  });
});

describe("safetyComposition", () => {
  it("uses the base variant of every section, with the identity's colors and fonts", () => {
    const config = fixture();
    const safe = safetyComposition(config);
    const identity = safe.design.identity;
    expect(identity?.heroVariant).toBe(SAFETY_VARIANTS.hero);
    for (const [section, id] of Object.entries(identity?.sectionVariants ?? {})) {
      expect(id).toBe(SAFETY_VARIANTS[section as keyof typeof SAFETY_VARIANTS]);
    }
    expect(identity?.palette).toEqual(config.design.identity?.palette);
    expect(siteConfigSchema.safeParse(safe).success).toBe(true);
  });

  it("only names base variants that exist for every family", () => {
    for (const id of Object.values(SAFETY_VARIANTS)) {
      const variant = variants.find((item) => item.id === id);
      expect(variant?.families).toBe("all");
    }
  });
});

describe("the cascade's compositions drop the AI's freedoms (E56 PR 6b)", () => {
  it("removes layouts and the generated piece", () => {
    const config = structuredClone(fixture());
    const identity = config.design.identity as NonNullable<typeof config.design.identity>;
    identity.layouts = { servicos: { arrangement: "tabela", columns: 1, look: "plain" } };
    identity.ornamentPiece = {
      fingerprint: "0123456789abcdef",
      motif: "espiral",
      viewBox: "0 0 100 100",
      parts: [{ kind: "fill", d: "M10 10L90 10L50 90Z" }],
    };
    for (const next of [safetyComposition(config), recompose(config, "s2", variants)]) {
      expect(next.design.identity?.layouts).toBeUndefined();
      expect(next.design.identity?.ornamentPiece).toBeUndefined();
    }
  });
});

describe("swapping a section's variant (E56 PR 6b)", () => {
  it("drops the layout that would otherwise keep drawing that section", async () => {
    const { applyFixes } = await import("../src/review.js");
    const config = structuredClone(fixture());
    const identity = config.design.identity as NonNullable<typeof config.design.identity>;
    identity.layouts = { servicos: { arrangement: "tabela", columns: 1, look: "plain" } };
    const result = await applyFixes(
      config,
      [
        {
          check: "overflow",
          severity: "high",
          where: "servicos",
          message: "x",
          fix: { type: "swap-variant", section: "servicos" },
        },
      ],
      {} as never,
      variants,
    );
    expect(result.fixes.join()).toMatch(/servicos/);
    expect(result.config.design.identity?.layouts?.servicos).toBeUndefined();
  });
});
