import { facts } from "@brotasites/ai/evals";
import { formDraftSchema } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { draftForState, photosForState, SHEET_STATES } from "../src/contact-sheet/states.js";

// E56: the states of the visual baseline (good photo, weak photo, no photo, long text).

const files = ["a.jpg", "b.jpg", "logo.png"];
const photos = [
  { assetId: "00000000-0000-4000-8000-000000000001", alt: "Vitrine", use: "hero" as const },
];

describe("contact sheet states", () => {
  it("covers the four states of the brief", () => {
    expect(SHEET_STATES).toEqual(["good", "weak", "none", "long"]);
  });

  it("uses the photos as they are, weakened, or not at all", () => {
    expect(photosForState("good", files)).toEqual([
      { file: "a.jpg", weak: false },
      { file: "b.jpg", weak: false },
      { file: "logo.png", weak: false },
    ]);
    expect(photosForState("weak", files).map((photo) => photo.weak)).toEqual([true, true, false]);
    expect(photosForState("none", files)).toEqual([]);
    expect(photosForState("long", files).every((photo) => !photo.weak)).toBe(true);
  });

  it("drops the photos from the draft when there are none", () => {
    const item = facts[0];
    if (!item) throw new Error("no business");
    expect(draftForState(item, "none", photos).content?.photos).toEqual([]);
    expect(draftForState(item, "good", photos).content?.photos).toEqual(photos);
  });

  it("stretches every text to its form limit and still passes the form schema", () => {
    for (const item of facts) {
      const draft = draftForState(item, "long", photos);
      expect(formDraftSchema.safeParse(draft).success, item.name).toBe(true);
      expect(draft.business?.name?.length).toBe(80);
      expect(draft.business?.description?.length).toBeGreaterThan(450);
      expect(draft.content?.services).toHaveLength(9);
      for (const service of draft.content?.services ?? []) {
        expect(service.name.length).toBeGreaterThan(40);
        expect(service.description?.length ?? 0).toBeGreaterThan(150);
      }
    }
  });
});
