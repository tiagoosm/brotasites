import { variants } from "@brotasites/catalog";
import { describe, expect, it } from "vitest";
import { drawDirections } from "../src/index.js";
import { businesses } from "./fixtures.js";

// E59: the client chooses the main photo. With photos only in the gallery, no direction may take
// a hero drawn around a photo.
const food = businesses.find((business) => business.family === "food");
if (!food) throw new Error("fixture");

describe("photos without a main one", () => {
  it("offers only heroes that stand without a photo", () => {
    const needsPhoto = new Set(
      variants
        .filter((v) => v.section === "hero")
        .filter((v) => v.requires.goodPhoto || v.requires.photo === "required")
        .map((v) => v.id),
    );
    const drawn = (extra: { heroHasPhoto?: false }) =>
      Array.from(
        { length: 30 },
        (_, round) =>
          drawDirections({ ...food, photos: "good", round, ...extra }, variants).directions,
      )
        .flat()
        .map((direction) => direction.identity.heroVariant)
        .filter((id) => needsPhoto.has(id));
    expect(drawn({}).length).toBeGreaterThan(0);
    expect(drawn({ heroHasPhoto: false })).toEqual([]);
  });
});
