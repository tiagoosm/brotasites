import { facts } from "@brotasites/ai/evals";
import { formDraftSchema } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { LOGO_CASES, logoRow, logoSvg } from "../src/contact-sheet/logos.js";
import {
  draftForState,
  HERO_FIXTURE,
  photosForState,
  SHEET_STATES,
} from "../src/contact-sheet/states.js";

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

  it("puts the strong horizontal photo first, so it is the hero (E58 PR 5)", () => {
    // Sorted by name the hero was a 256 px square PNG, never strong: no direction on the sheet
    // could draw the immersive hero. The taste run already orders the photos this way.
    const named = ["0a.png", "1b.jpg", HERO_FIXTURE];
    expect(photosForState("good", named).map((photo) => photo.file)).toEqual([
      HERO_FIXTURE,
      "0a.png",
      "1b.jpg",
    ]);
    expect(photosForState("weak", named)[0]).toEqual({ file: HERO_FIXTURE, weak: true });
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

// E57 PR 6: the synthetic logos of the logo sheet (drawn here, never a client image).

describe("contact sheet logos", () => {
  it("covers the logo cases of E57 PR 2", () => {
    expect(LOGO_CASES.map((item) => item.id)).toEqual([
      "solid-black",
      "solid-white",
      "transparent-dark",
      "transparent-light",
      "gradient",
      "photo",
      "wide",
      "tiny",
    ]);
  });

  it("draws each case as an SVG of its own size, with a pt-BR label", () => {
    for (const item of LOGO_CASES) {
      const svg = logoSvg(item).toString("utf8");
      expect(svg.startsWith("<svg"), item.id).toBe(true);
      expect(svg).toContain(`width="${item.width}"`);
      expect(svg).toContain(`height="${item.height}"`);
      expect(item.label.trim().length, item.id).toBeGreaterThan(0);
    }
    expect(LOGO_CASES.find((item) => item.id === "solid-white")?.format).toBe("jpeg");
  });
});

// E57 PR 6 review: the logo sheet records what the page rendered and the reviewer's read check.
describe("logo row", () => {
  const palette = {
    background: "#FFFFFF",
    surface: "#F5F5F4",
    text: "#1C1917",
    primary: "#B45309",
    accent: "#0F766E",
    onPrimary: "#FFFFFF",
  };
  const onBlack = {
    background: { kind: "solid" as const, hex: "#000000" },
    content: { tone: "light" as const, color: "#FFFFFF" },
    shape: "regular" as const,
  };
  const photo = {
    background: { kind: "complex" as const, border: "#3A5A40" },
    content: { tone: "mixed" as const, color: "#F2E8CF" },
    shape: "regular" as const,
  };

  it("has no decision when the direction did not render the smart logo", () => {
    const row = logoRow(onBlack, { markStyle: "logo", palette }, {});
    expect(row.header).toBeNull();
    expect(row.check).toBeNull();
    expect(row.reason).toBe("sem logo inteligente nesta direção");
  });

  it("has no decision when the direction draws a monogram", () => {
    const row = logoRow(onBlack, { markStyle: "monogram", palette }, { smartLogo: true });
    expect(row.header).toBeNull();
    expect(row.reason).toBe("sem logo no cabeçalho");
  });

  it("records the header and the read check of a rendered logo", () => {
    const black = logoRow(onBlack, { markStyle: "logo", palette }, { smartLogo: true });
    expect(black.header).toBe("#000000");
    expect(black.check).toBe("passa");
    const plated = logoRow(photo, { markStyle: "logo", palette }, { smartLogo: true });
    expect(plated.plate).toBe("#3A5A40");
    expect(plated.check).toBe("passa");
  });
});
