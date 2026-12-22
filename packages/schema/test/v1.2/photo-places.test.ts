import { describe, expect, it } from "vitest";
import {
  contentAnswersSchema,
  type FormDraft,
  formToSiteConfig,
  itemPhotos,
  listPhotos,
  missingToGenerate,
  movePhoto,
  PHOTO_LIMITS,
  type PhotoAnswer,
  photoPlacesOf,
} from "../../src/v1.2/index.js";
import { formToSiteConfig13, siteConfig13Schema } from "../../src/v1.3/index.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const photo = (n: number, extra: Partial<PhotoAnswer> = {}): PhotoAnswer => ({
  assetId: id(n),
  alt: `Foto ${n}`,
  ...extra,
});
const draftOf = (
  photos: PhotoAnswer[],
  extra: Partial<FormDraft> = {},
  placed?: true,
): FormDraft => ({
  business: { name: "Pinturas Lima", category: "sapateiro", city: "Lavras", state: "MG" },
  contact: { whatsapp: "5535999990000", hasFixedAddress: false, serviceArea: ["Lavras"] },
  sections: ["sobre", "servicos", "galeria", "cta-final", "contato"],
  pages: [],
  ...extra,
  content: { ...extra.content, photos, ...(placed ? { photosPlaced: true } : {}) },
});
/** Place names with the photo numbers in them. */
const numbers = (draft: FormDraft) => {
  const places = photoPlacesOf(draft);
  const n = (item?: PhotoAnswer) => (item ? Number(item.assetId.slice(-12)) : null);
  return {
    hero: n(places.hero),
    sobre: n(places.sobre),
    galeria: places.galeria.map(n),
    portfolio: places.portfolio.map(n),
    pairs: places.pairs.map((pair) => [n(pair.antes), n(pair.depois)]),
  };
};
const saved = (draft: FormDraft, photos: PhotoAnswer[]): FormDraft => ({
  ...draft,
  content: { ...draft.content, photos, photosPlaced: true },
});

describe("photos by place (E59)", () => {
  it("shows an older draft as its site was built: the first photo on top, extras in the gallery", () => {
    const old = draftOf([
      photo(1),
      photo(2, { use: "sobre" }),
      photo(3),
      photo(4, { use: "hero" }),
    ]);
    expect(numbers(old)).toMatchObject({ hero: 4, sobre: 2, galeria: [1, 3] });
    expect(numbers(draftOf([photo(1, { use: "sobre" })]))).toMatchObject({ hero: 1, sobre: null });
  });

  it("matches what the site config shows, in older and in placed drafts", () => {
    const photos = [photo(1), photo(2, { use: "sobre" }), photo(3, { use: "galeria" })];
    for (const draft of [draftOf(photos), draftOf(photos, {}, true)]) {
      const places = photoPlacesOf(draft);
      const config = formToSiteConfig(draft);
      const image = (section: string) =>
        (
          config.sections.find((item) => item.id === section)?.content as
            | { image?: { assetId: string } | null }
            | undefined
        )?.image?.assetId ?? null;
      expect(image("hero")).toBe(places.hero?.assetId ?? null);
      expect(image("sobre")).toBe(places.sobre?.assetId ?? null);
      const gallery = config.sections.find((item) => item.id === "galeria")?.content as {
        images: { assetId: string }[];
      };
      expect(gallery.images.map((item) => item.assetId)).toEqual(
        places.galeria.map((item) => item.assetId),
      );
    }
  });

  it("keeps every photo where it was when the places are written down", () => {
    const drafts = [
      draftOf([photo(1), photo(2, { use: "sobre" }), photo(3), photo(4, { use: "hero" })]),
      draftOf([photo(1, { use: "sobre" })]),
      draftOf([photo(1, { use: "hero" }), photo(2, { use: "hero" }), photo(3, { use: "sobre" })]),
      draftOf(
        [
          photo(1),
          photo(2, { use: "antes" }),
          photo(3, { use: "antes" }),
          photo(4, { use: "depois" }),
          photo(5, { use: "portfolio" }),
        ],
        { pages: ["antes-depois"] },
      ),
    ];
    for (const draft of drafts) {
      const after = saved(draft, listPhotos(photoPlacesOf(draft)));
      expect(numbers(after)).toEqual(numbers(draft));
      expect(after.content?.photos).toHaveLength(draft.content?.photos?.length ?? 0);
    }
  });

  it("remembers a photo of a page that is off, and shows it in the gallery meanwhile", () => {
    const off = draftOf([photo(1, { use: "hero" }), photo(2, { use: "portfolio" })]);
    const after = saved(off, listPhotos(photoPlacesOf(off)));
    expect(numbers(after).galeria).toEqual([2]);
    const events: FormDraft = {
      ...after,
      business: { ...after.business, category: "fotografo" },
      pages: ["portfolio"],
    };
    expect(numbers(events).portfolio).toEqual([2]);
  });

  it("leaves a placed draft without a main photo when the client chose none", () => {
    expect(numbers(draftOf([photo(1, { use: "galeria" })], {}, true)).hero).toBeNull();
  });

  it("swaps two photos when one is dropped on a filled place", () => {
    const draft = draftOf([photo(1), photo(2), photo(3)]);
    const moved = saved(draft, listPhotos(movePhoto(photoPlacesOf(draft), id(3), "hero")));
    expect(numbers(moved)).toMatchObject({ hero: 3, galeria: [2, 1] });
    const about = saved(moved, listPhotos(movePhoto(photoPlacesOf(moved), id(3), "sobre")));
    expect(numbers(about)).toMatchObject({ hero: null, sobre: 3, galeria: [2, 1] });
  });

  it("reorders the gallery, before the photo it is dropped on or at the end", () => {
    const draft = draftOf([photo(1), photo(2), photo(3), photo(4)]);
    const places = photoPlacesOf(draft);
    expect(
      numbers(saved(draft, listPhotos(movePhoto(places, id(4), "galeria", id(2))))).galeria,
    ).toEqual([4, 2, 3]);
    expect(numbers(saved(draft, listPhotos(movePhoto(places, id(2), "galeria")))).galeria).toEqual([
      3, 4, 2,
    ]);
    expect(
      numbers(saved(draft, listPhotos(movePhoto(places, id(2), "galeria", id(2))))).galeria,
    ).toEqual([2, 3, 4]);
  });

  it("keeps the other pairs when one photo of a pair leaves", () => {
    const draft = draftOf(
      [
        photo(1, { use: "antes" }),
        photo(2, { use: "depois" }),
        photo(3, { use: "antes" }),
        photo(4, { use: "depois" }),
      ],
      { pages: ["antes-depois"] },
    );
    const moved = saved(draft, listPhotos(movePhoto(photoPlacesOf(draft), id(1), "galeria")));
    expect(numbers(moved).pairs).toEqual([
      [null, 2],
      [3, 4],
    ]);
    const page = formToSiteConfig13(moved).pages.find((item) => item.id === "antes-depois");
    expect(page?.content).toMatchObject({
      items: [{ before: { assetId: id(3) }, after: { assetId: id(4) } }],
    });
  });
});

describe("item photos (E59)", () => {
  const content = {
    services: [{ name: "Pintura", photo: photo(10) }, { name: "Textura" }],
    team: [{ name: "Ana", photo: photo(11, { showsPeople: true, peopleConsent: true }) }],
    courses: [{ name: "Pintura básica", photo: photo(12) }],
    catalog: {
      produtos: [{ name: "Tinta", photo: photo(13, { alt: "" }) }],
      precos: [{ name: "Sala", photo: photo(14) }],
    },
  };
  const draft = draftOf([], {
    business: { name: "Loja Lima", category: "outro", city: "Lavras", state: "MG" },
    pages: ["produtos", "precos", "equipe", "cursos-turmas"],
    content,
  });
  const imagesOf = (d: FormDraft) => {
    const config = siteConfig13Schema.parse(formToSiteConfig13(d));
    return JSON.stringify([config.sections, config.pages]);
  };

  it("puts each photo on its item, and none on a price table", () => {
    const config = siteConfig13Schema.parse(formToSiteConfig13(draft));
    const services = config.sections.find((item) => item.id === "servicos");
    expect(services?.id === "servicos" && services.content.items.map((item) => item.image)).toEqual(
      [{ assetId: id(10), alt: "Foto 10" }, undefined],
    );
    const text = imagesOf(draft);
    for (const n of [10, 11, 12, 13]) expect(text, String(n)).toContain(id(n));
    expect(text).not.toContain(id(14));
    expect(text).toContain('"alt":"Tinta"');
  });

  it("never uses a photo without the consent it needs, nor a file that is gone", () => {
    const withPhoto = (extra: Partial<PhotoAnswer>) => ({
      ...draft,
      content: { services: [{ name: "Pintura", photo: photo(10, extra) }] },
    });
    expect(imagesOf(withPhoto({ showsPeople: true }))).not.toContain(id(10));
    expect(imagesOf(withPhoto({ showsMinor: true }))).not.toContain(id(10));
    expect(imagesOf(withPhoto({ showsMinor: true, minorConsent: true }))).toContain(id(10));
    const team = { ...draft, content: { team: [{ name: "Ana", photo: photo(11) }] } };
    expect(imagesOf(team)).not.toContain(id(11));
    const gone = formToSiteConfig13(draft, { availableAssets: new Set([id(13)]) });
    expect(JSON.stringify(gone)).not.toContain(id(10));
    expect(JSON.stringify(gone)).toContain(id(13));
  });

  it("never uses a general photo of people without their consent either", () => {
    const one = (extra: Partial<PhotoAnswer>) => draftOf([photo(1, extra)]);
    expect(imagesOf(one({ showsPeople: true }))).not.toContain(id(1));
    expect(imagesOf(one({ showsPeople: true, peopleConsent: true }))).toContain(id(1));
  });

  it("does not send with a consent missing in a photo the client can see", () => {
    const asks = (d: FormDraft) => missingToGenerate(d).some((item) => item.includes("foto"));
    expect(asks(draftOf([photo(1)]))).toBe(false);
    expect(asks(draftOf([photo(1, { showsPeople: true })]))).toBe(true);
    const team = {
      content: { services: [{ name: "Sola" }], team: [{ name: "A", photo: photo(2) }] },
    };
    expect(asks(draftOf([], { ...team, pages: ["equipe"] }))).toBe(true);
    // The page is off: its card is not on the screen and the photo is not on the site.
    expect(asks(draftOf([], team))).toBe(false);
  });

  it("asks for the consents in the step, always for the team", () => {
    const base = { services: [], highlights: [], faq: [], testimonials: [], photos: [] };
    const passes = (extra: object) => contentAnswersSchema.safeParse({ ...base, ...extra }).success;
    expect(passes({ services: [{ name: "A", photo: photo(1) }] })).toBe(true);
    expect(passes({ services: [{ name: "A", photo: photo(1, { showsPeople: true }) }] })).toBe(
      false,
    );
    expect(passes({ courses: [{ name: "A", photo: photo(1, { showsMinor: true }) }] })).toBe(false);
    expect(passes({ team: [{ name: "A", photo: photo(1) }] })).toBe(false);
    expect(passes({ team: [{ name: "A", photo: photo(1, { peopleConsent: true }) }] })).toBe(true);
    const many = (n: number) => ({
      catalog: { produtos: Array.from({ length: n }, (_, i) => ({ name: "A", photo: photo(i) })) },
    });
    expect(passes(many(PHOTO_LIMITS.items))).toBe(true);
    expect(passes(many(PHOTO_LIMITS.items + 1))).toBe(false);
  });

  it("lists every stored item photo, and survives broken rows", () => {
    expect(itemPhotos(draft.content).map((item) => item.assetId)).toEqual(
      expect.arrayContaining([10, 11, 12, 13, 14].map(id)),
    );
    const broken = { services: [null], team: null, catalog: { produtos: [null] } };
    expect(itemPhotos(broken as unknown as FormDraft["content"])).toEqual([]);
  });

  it("leaves a config without item photos as it was", () => {
    const plain = draftOf([], { content: { services: [{ name: "Pintura" }] } });
    const services = formToSiteConfig(plain).sections.find((item) => item.id === "servicos");
    expect(
      Object.keys((services?.content as { items: object[] } | undefined)?.items[0] ?? {}),
    ).not.toContain("image");
  });
});
