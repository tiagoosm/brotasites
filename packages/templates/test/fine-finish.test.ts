import { describe, expect, it } from "vitest";
import { galleryTiles, sectionLabel, teaserNames } from "../src/v12/lib/fine";
import { whatsappHref } from "../src/v12/lib/links";

describe("gallery tiles (E63)", () => {
  it.each(["grid", "mosaic"] as const)(
    "fills every row of 6 columns, 1 to 30 photos (%s)",
    (layout) => {
      for (let count = 1; count <= 30; count += 1) {
        const tiles = galleryTiles(count, layout);
        expect(tiles).toHaveLength(count);
        let row = 0;
        for (const span of tiles) {
          row += span;
          expect(row).toBeLessThanOrEqual(6);
          if (row === 6) row = 0;
        }
        expect(row, `${count} photos`).toBe(0);
      }
    },
  );

  it("keeps the two layouts apart", () => {
    expect(galleryTiles(6, "grid")).not.toEqual(galleryTiles(6, "mosaic"));
  });
});

describe("section tags (E63)", () => {
  it("never repeats the title", () => {
    expect(sectionLabel("servicos", "Serviços", "Serviços", "beauty")).toBe("O que fazemos");
    expect(sectionLabel("galeria", "Fotos", "Fotos", "food")).toBe("Veja de perto");
    expect(sectionLabel("sobre", "Nossa história", "Nossa história", "food")).toBeUndefined();
  });

  it("says Cardápio only for food", () => {
    expect(sectionLabel("servicos", "Serviços", "Cardápio", "beauty")).toBe("O que fazemos");
    expect(sectionLabel("servicos", "Doces e pães", "Cardápio", "food")).toBe("Cardápio");
  });

  it("keeps a tag that adds something", () => {
    expect(sectionLabel("faq", "Perguntas frequentes", "Dúvidas", "health")).toBe("Dúvidas");
  });
});

describe("what a teaser names (E63)", () => {
  const items = ["Freios", "Suspensão", "Óleo", "Embreagem", "Injeção"].map((name) => ({ name }));

  it("lists the first names and says how many more", () => {
    expect(teaserNames({ items })).toEqual({
      names: ["Freios", "Suspensão", "Óleo", "Embreagem"],
      more: 1,
    });
    expect(teaserNames({ items: items.slice(0, 2) })).toEqual({
      names: ["Freios", "Suspensão"],
      more: 0,
    });
  });

  it("names nothing when the content has no names", () => {
    expect(teaserNames({ images: [{ assetId: "a", alt: "" }] })).toBeNull();
    expect(teaserNames({ items: [] })).toBeNull();
  });
});

describe("WhatsApp message (E63)", () => {
  it("opens the conversation with a first line, with no fact in it", () => {
    const url = new URL(whatsappHref("5535999990000"));
    expect(url.pathname).toBe("/5535999990000");
    expect(url.searchParams.get("text")).toBe("Olá! Vi o site de vocês e quero saber mais.");
  });
});
