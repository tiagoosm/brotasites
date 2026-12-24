import { readFileSync } from "node:fs";
import { categoryInfo, siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { businessType, categoryTypes, localBusinessJsonLd } from "../src/v12/lib/json-ld";
import { resolveTheme } from "../src/v12/lib/theme";
import { subPageTitle } from "../src/v13/lib";
import { asV12 } from "../src/v13/nav";

const v13Config = () =>
  siteConfig13Schema.parse(
    JSON.parse(
      readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
    ),
  );

const ld = (change: (business: ReturnType<typeof v13Config>["business"]) => void = () => {}) => {
  const config = v13Config();
  change(config.business);
  return JSON.parse(JSON.stringify(localBusinessJsonLd(config, "https://ze.example.com")));
};

describe("structured data (E63)", () => {
  it("writes a phone with or without the country code the same way", () => {
    // Area code 55 is Santa Maria (RS): the first digits alone do not tell the country code.
    for (const [typed, expected] of [
      ["3534710000", "+553534710000"],
      ["553534710000", "+553534710000"],
      ["35999990000", "+5535999990000"],
      ["5535999990000", "+5535999990000"],
      ["55999990000", "+5555999990000"],
    ]) {
      expect(ld((b) => (b.contact.phone = typed)).telephone).toBe(expected);
    }
  });

  it("falls back to the WhatsApp number, and says nothing without either", () => {
    const only = ld((b) => {
      b.contact.phone = undefined;
      b.contact.whatsapp = "5535999990000";
    });
    expect(only.telephone).toBe("+5535999990000");
    const none = ld((b) => {
      b.contact.phone = undefined;
      b.contact.whatsapp = undefined;
    });
    expect(none).not.toHaveProperty("telephone");
  });

  it("gives the week as the client filled it in, past midnight and lunch included", () => {
    const data = ld((b) => {
      b.openingHours = {
        mode: "schedule",
        rules: [
          {
            days: ["mon", "tue"],
            intervals: [
              { open: "08:00", close: "12:00" },
              { open: "13:00", close: "18:00" },
            ],
          },
          { days: ["sat"], intervals: [{ open: "18:00", close: "02:00" }] },
        ],
      };
    });
    expect(data.openingHoursSpecification).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday"],
        opens: "08:00",
        closes: "12:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday"],
        opens: "13:00",
        closes: "18:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Saturday"],
        opens: "18:00",
        closes: "02:00",
      },
    ]);
  });

  it("covers a business that never closes and leaves out one by appointment", () => {
    const always = ld((b) => (b.openingHours = { mode: "always", rules: [] }));
    expect(always.openingHoursSpecification).toEqual([
      expect.objectContaining({ opens: "00:00", closes: "23:59" }),
    ]);
    expect(always.openingHoursSpecification[0].dayOfWeek).toHaveLength(7);
    const booked = ld((b) => (b.openingHours = { mode: "byAppointment", rules: [] }));
    expect(booked).not.toHaveProperty("openingHoursSpecification");
  });

  it("names the city of a business with no fixed address, never a street", () => {
    const data = ld((b) => {
      b.address = { hasFixedAddress: false, city: "Varginha", state: "MG" };
      b.serviceArea = ["Varginha", "Elói Mendes"];
    });
    expect(data.address).toEqual({
      "@type": "PostalAddress",
      addressLocality: "Varginha",
      addressRegion: "MG",
      addressCountry: "BR",
    });
    expect(data.areaServed).toEqual(["Varginha", "Elói Mendes"]);
  });

  it("uses the trade's own type, and a plain one when the client named the trade", () => {
    expect(ld()["@type"]).toBe("Bakery");
    expect(businessType("health", "dentista")).toBe("Dentist");
    expect(businessType("health", "veterinario")).toBe("LocalBusiness");
    expect(businessType("retail", "loja-pesca")).toBe("Store");
    expect(businessType("education", "idiomas")).toBe("LocalBusiness");
    // The client named the trade: the catalog's category is only the nearest one.
    expect(ld((b) => (b.categoryLabel = "Pão sem glúten"))["@type"]).toBe("LocalBusiness");
  });

  it("claims no trade a business may not have", () => {
    // Regulated, or outside what schema.org calls an automotive business (repair, sales, parts).
    expect(businessType("professionals", "contabilidade-mei")).toBe("LocalBusiness");
    expect(businessType("health", "protese-dentaria")).toBe("LocalBusiness");
    for (const id of ["autoescola", "vistoria-veicular", "guincho", "rastreamento", "motoboy"]) {
      expect(businessType("automotive", id)).toBe("LocalBusiness");
    }
    expect(businessType("beauty", "massagem-spa")).toBe("HealthAndBeautyBusiness");
    expect(businessType("beauty", "maquiagem-cursos")).toBe("LocalBusiness");
    expect(businessType("professionals", "advogado")).toBe("LegalService");
  });

  it("maps only categories that exist", () => {
    expect(Object.keys(categoryTypes).filter((id) => !categoryInfo(id as never))).toEqual([]);
  });

  it("never carries a rating, a review or a price range", () => {
    expect(Object.keys(ld())).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/rating|review|price/i)]),
    );
  });
});

describe("the title of an inner page (E63)", () => {
  it("names the page, the business and the city, and drops the city when long", () => {
    expect(subPageTitle("Cardápio", "Padaria do Zé", "Itajubá")).toBe(
      "Cardápio | Padaria do Zé, Itajubá",
    );
    const long = subPageTitle(
      "Áreas atendidas",
      "Clínica Integrada de Fisioterapia",
      "São José do Rio Preto",
    );
    expect(long).toBe("Áreas atendidas | Clínica Integrada de Fisioterapia");
  });
});

describe("the city in a title", () => {
  it("is not repeated when the business name already has it", () => {
    expect(subPageTitle("Contato", "Padaria Itajubá", "Itajubá")).toBe("Contato | Padaria Itajubá");
  });
});

describe("font preload (E63)", () => {
  it("names the title and text fonts once each, and leaves the accent font for later", () => {
    const { preloadFonts } = resolveTheme(asV12(v13Config()));
    expect(preloadFonts).toEqual([
      "fraunces/fraunces-latin-wght-normal.woff2",
      "manrope/manrope-latin-wght-normal.woff2",
    ]);
  });
});
