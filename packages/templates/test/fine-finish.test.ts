import { describe, expect, it } from "vitest";
import { galleryTiles, phoneLabel, sectionLabel, teaserIntro } from "../src/v12/lib/fine";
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

describe("the header button on a phone (E63)", () => {
  const label = (ctaLabel: string, contact: object) =>
    phoneLabel({ navigation: { ctaLabel }, business: { contact } } as unknown as Parameters<
      typeof phoneLabel
    >[0]);

  it("keeps a short label and names the same contact as the link for a long one", () => {
    const all = { whatsapp: "5535999990000", phone: "3535550000", email: "a@b.com" };
    expect(label("Peça já", all)).toBe("Peça já");
    expect(label("Chamar no WhatsApp", all)).toBe("WhatsApp");
    expect(label("Fale com a gente", { phone: "3535550000" })).toBe("Ligar");
    expect(label("Fale com a gente", { email: "a@b.com" })).toBe("E-mail");
    expect(label("Fale com a gente", {})).toBe("Contato");
  });
});

describe("what a teaser says (E63)", () => {
  const items = ["Freios", "Suspensão", "Óleo", "Embreagem", "Injeção"].map((name) => ({ name }));

  it("lists the first names and says how many more", () => {
    expect(teaserIntro("servicos", { items })).toBe("Freios, Suspensão, Óleo, Embreagem e mais 1");
    expect(teaserIntro("servicos", { items: items.slice(0, 2) })).toBe("Freios, Suspensão");
  });

  it("starts the client's own text or questions", () => {
    expect(teaserIntro("sobre", { text: "Desde 1998 na cidade." })).toBe("Desde 1998 na cidade.");
    const questions = ["Aceita cartão?", "Abre no sábado?", "Tem vaga?"].map((question) => ({
      question,
    }));
    expect(teaserIntro("faq", { items: questions })).toBe("Aceita cartão? Abre no sábado?");
  });

  it("says nothing for photos, or instead of a customer's testimonial", () => {
    expect(teaserIntro("galeria", { images: [{ assetId: "a", alt: "" }] })).toBeNull();
    expect(teaserIntro("depoimentos", { items: [{ name: "Ana", text: "Bom" }] })).toBeNull();
    expect(teaserIntro("servicos", { items: [] })).toBeNull();
  });
});

describe("WhatsApp message (E63)", () => {
  it("opens the conversation with a first line, with no fact in it", () => {
    const url = new URL(whatsappHref("5535999990000"));
    expect(url.pathname).toBe("/5535999990000");
    expect(url.searchParams.get("text")).toBe("Olá! Vi o site de vocês e quero saber mais.");
  });
});
