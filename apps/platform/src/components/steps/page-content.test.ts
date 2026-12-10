import type { FormDraft } from "@brotasites/schema/v1.2";
import { describe, expect, it } from "vitest";
import { cleanPageContent } from "./page-content";

const draft = (extra: Partial<FormDraft>): FormDraft => ({
  business: { name: "Padaria", category: "padaria" },
  ...extra,
});

describe("cleanPageContent (E56 PR 5b)", () => {
  const content = {
    catalog: { cardapio: [{ description: "sem nome" }] },
    about: { numbers: [{ value: "20" }] },
  } as FormDraft["content"] & object;

  it("checks the rows of the pages that are on", () => {
    const clean = cleanPageContent(content, draft({ pages: ["cardapio"], sections: ["sobre"] }));
    expect(clean.catalog.cardapio).toHaveLength(1);
    expect(clean.about?.numbers).toHaveLength(1);
  });

  it("leaves out the cards of pages and Sobre the client switched off", () => {
    const clean = cleanPageContent(content, draft({ pages: [], sections: ["contato"] }));
    expect(clean.catalog.cardapio).toBeUndefined();
    expect(clean.about).toBeUndefined();
  });
});
