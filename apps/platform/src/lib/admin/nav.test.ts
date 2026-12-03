import { describe, expect, it } from "vitest";
import { adminSections, sectionOf } from "./nav";

describe("admin navigation", () => {
  it("lists the sections in the brief's order", () => {
    expect(adminSections.map((section) => section.label)).toEqual([
      "Hoje",
      "Sites",
      "Serviços",
      "Clientes e receita",
      "Funil",
      "Domínios",
      "Sistema",
    ]);
  });

  it("finds the section of each page", () => {
    expect(sectionOf("/admin")?.id).toBe("hoje");
    expect(sectionOf("/admin/sites")?.id).toBe("sites");
    expect(sectionOf("/admin/sites/abc")?.id).toBe("sites");
    expect(sectionOf("/admin/revisao")?.id).toBe("sites");
    expect(sectionOf("/admin/custos")?.id).toBe("servicos");
    expect(sectionOf("/admin/limites")?.id).toBe("servicos");
    expect(sectionOf("/admin/contas/x")?.id).toBe("clientes");
    expect(sectionOf("/admin/visao-geral")?.id).toBe("funil");
    expect(sectionOf("/admin/dominios")?.id).toBe("dominios");
    expect(sectionOf("/admin/catalogo")?.id).toBe("sistema");
  });

  it("lists the Sites tabs in the brief's order, with the review queue last", () => {
    expect(sectionOf("/admin/sites/producao")?.pages.map((page) => page.label)).toEqual([
      "No ar",
      "Em produção",
      "Precisam de atenção",
      "Revisão",
    ]);
    expect(sectionOf("/admin/sites/atencao")?.id).toBe("sites");
  });

  it("does not take a longer word for a page", () => {
    expect(sectionOf("/admin/sitesx")).toBeUndefined();
    expect(sectionOf("/conta")).toBeUndefined();
  });
});
