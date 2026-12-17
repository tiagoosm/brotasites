import { ROUND_OR_TILTED, variants } from "@brotasites/catalog";
import { describe, expect, it } from "vitest";
import { drawDirections } from "../src/index.js";
import { businesses } from "./fixtures.js";

// E58 PR 3: new directions show every photo as a plain rectangle. Arched, round and crooked
// photos (treatments and variants) are never drawn; old identities keep them and still render.
describe("rectangular photos", () => {
  it("draws none of the round or tilted photo shapes in 200 directions", () => {
    const drawn: string[] = [];
    let count = 0;
    for (let round = 0; count < 200; round++) {
      for (const business of businesses) {
        for (const photos of ["good", "weak"] as const) {
          if (count >= 200) break;
          const result = drawDirections({ ...business, photos, round }, variants);
          for (const direction of result.directions) {
            const { identity } = direction;
            drawn.push(identity.imageTreatment, identity.heroVariant);
            drawn.push(...Object.values(identity.sectionVariants));
            count++;
          }
        }
      }
    }
    expect(count).toBeGreaterThanOrEqual(200);
    expect(drawn.filter((id) => ROUND_OR_TILTED.includes(id))).toEqual([]);
  });

  // hero-arch is drawn again: since the name hero its photo is a rectangle in an offset frame
  // (HeroCompact), so the families it served keep a third hero and a redo still finds a new one.
  it("draws the arch hero again", () => {
    expect(variants.find((variant) => variant.id === "hero-arch")?.retired).toBeUndefined();
  });

  it("names the shapes it leaves out", () => {
    expect([...ROUND_OR_TILTED].sort()).toEqual([
      "arch-mask",
      "circle-mask",
      "galeria-polaroids",
      "polaroid",
      "stamp",
      "tilt",
    ]);
  });
});
