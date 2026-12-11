import { describe, expect, it } from "vitest";
import { adminSections, sectionOf } from "./nav";

describe("admin navigation", () => {
  it("lists the sections in the brief's order", () => {
    expect(adminSections.map((section) => section.label)).toEqual([
      "Hoje",
      "Sites",
      "Serviços",
      "Clientes e receita",
      "Qualidade",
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
    expect(sectionOf("/admin/servicos")?.id).toBe("servicos");
    expect(sectionOf("/admin/contas/x")?.id).toBe("clientes");
    expect(sectionOf("/admin/visao-geral")?.id).toBe("funil");
    expect(sectionOf("/admin/dominios")?.id).toBe("dominios");
    expect(sectionOf("/admin/catalogo")?.id).toBe("sistema");
    expect(sectionOf("/admin/categorias")?.id).toBe("sistema");
    expect(sectionOf("/admin/sistema")?.id).toBe("sistema");
  });

  it("opens Serviços on the usage overview, then costs and limits", () => {
    const section = sectionOf("/admin/servicos");
    expect(section?.href).toBe("/admin/servicos");
    expect(section?.pages.map((page) => page.href)).toEqual([
      "/admin/servicos",
      "/admin/custos",
      "/admin/limites",
    ]);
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

  it("opens Clientes e receita on revenue, Qualidade alone and Funil on its trends", () => {
    expect(sectionOf("/admin/receita")?.pages.map((page) => page.href)).toEqual([
      "/admin/receita",
      "/admin/contas",
    ]);
    expect(sectionOf("/admin/receita")?.href).toBe("/admin/receita");
    expect(sectionOf("/admin/qualidade")?.id).toBe("qualidade");
    // E56 PR 8: "IA e gosto" is the section's second page.
    expect(sectionOf("/admin/qualidade/ia")?.pages).toEqual([
      { href: "/admin/qualidade", label: "Qualidade" },
      { href: "/admin/qualidade/ia", label: "IA e gosto" },
    ]);
    expect(sectionOf("/admin/funil")?.pages.map((page) => page.href)).toEqual([
      "/admin/funil",
      "/admin/visao-geral",
    ]);
  });

  it("does not take a longer word for a page", () => {
    expect(sectionOf("/admin/sitesx")).toBeUndefined();
    expect(sectionOf("/conta")).toBeUndefined();
  });
});
