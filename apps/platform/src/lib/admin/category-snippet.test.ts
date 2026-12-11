import { describe, expect, it } from "vitest";
import { categorySnippet } from "./category-snippet";

describe("categorySnippet (E56)", () => {
  it("drafts a catalog row from the request, near the classified category", () => {
    const snippet = categorySnippet("escola de capoeira", {
      status: "found",
      categoryId: "artes-marciais",
      family: "education",
      risk: "low",
      source: "ai",
    });
    expect(snippet).toContain("// categoryRows.education, perto de: Artes marciais (risco baixo)");
    expect(snippet).toContain('["escola-capoeira", "Escola de capoeira", "", "');
    expect(snippet).not.toContain(", R]");
  });

  it("marks the review level from the risk and prefers the confirmed category", () => {
    const snippet = categorySnippet(
      "clínica de estética avançada",
      { status: "found", categoryId: "padaria", family: "food", risk: "high", source: "ai" },
      "estetica",
    );
    expect(snippet).toMatch(/categoryRows\.beauty/);
    expect(snippet).toMatch(/, M\],$/);
  });

  it("drafts nothing for a blocked or unknown request", () => {
    expect(
      categorySnippet("cassino", { status: "blocked", topic: "apostas", source: "rules" }),
    ).toBe(null);
    expect(categorySnippet("xyz", { status: "unknown" })).toBe(null);
    expect(categorySnippet("xyz", null)).toBe(null);
  });

  it("escapes quotes so the row stays valid TypeScript", () => {
    const snippet = categorySnippet('loja "do bairro"', {
      status: "found",
      categoryId: "padaria",
      family: "food",
      risk: "low",
      source: "search",
    });
    expect(snippet).toContain('"Loja \\"do bairro\\""');
  });
});
