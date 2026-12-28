import { describe, expect, it } from "vitest";
import { campaignOf, deviceOf, isBot, pageOf, sourceOf } from "./visits";

const SITE = "0b6f2a4e-5c1d-4e8a-9f3b-2d7c6a1e4b90";
const own = ["brotasites.com.br", "brotasites.com"];

describe("pageOf", () => {
  it("names a page without the site's id", () => {
    expect(pageOf("/")).toBe("/");
    expect(pageOf("/ajuda/")).toBe("/ajuda");
    expect(pageOf(`/criar/${SITE}/marca`)).toBe("/criar/marca");
    expect(pageOf(`/meus-sites/${SITE}`)).toBe("/meus-sites/site");
    expect(pageOf(`/meus-sites/${SITE}/pagamento`)).toBe("/meus-sites/pagamento");
  });

  it("never counts the team's area nor an address that is not a page", () => {
    for (const path of [
      "/admin",
      "/admin/sites",
      "/entrar/equipe",
      "/api/x",
      "/qualquer",
      `/criar/${SITE}/x`,
    ]) {
      expect(pageOf(path)).toBeNull();
    }
  });
});

describe("sourceOf", () => {
  it("prefers utm_source, then the site the person came from", () => {
    expect(sourceOf("Instagram", "https://www.google.com", own)).toBe("Instagram");
    expect(sourceOf("panfleto-natal", "", own)).toBe("panfleto-natal");
    expect(sourceOf(null, "https://www.google.com.br", own)).toBe("Google");
    expect(sourceOf(null, "https://l.instagram.com", own)).toBe("Instagram");
    expect(sourceOf(null, "https://chatgpt.com", own)).toBe("ChatGPT");
    expect(sourceOf(null, "https://www.blogdaana.com.br", own)).toBe("blogdaana.com.br");
  });

  it("reads our own pages and nothing at all as direct, a client's site as such", () => {
    expect(sourceOf(null, "", own)).toBe("Direto");
    expect(sourceOf(null, "https://brotasites.com.br", own)).toBe("Direto");
    expect(sourceOf(null, "https://padaria.brotasites.com", own)).toBe("Sites dos clientes");
    expect(sourceOf(null, "http://localhost", own)).toBe("Direto");
  });

  it("does not let a look-alike address pass for a known one", () => {
    expect(sourceOf(null, "https://google.exemplo.net", own)).toBe("google.exemplo.net");
  });
});

describe("campaignOf", () => {
  it("keeps a short plain label, and drops what may identify a person", () => {
    expect(campaignOf(" Natal-2026 ")).toBe("natal-2026");
    for (const value of ["ana@exemplo.com", "11987654321", "<b>x</b>", "", null, "a".repeat(41)]) {
      expect(campaignOf(value)).toBeNull();
    }
    expect(sourceOf("ana@exemplo.com", "", own)).toBe("Direto");
  });
});

describe("deviceOf and isBot", () => {
  it("tells a phone from a computer, and a robot from a person", () => {
    const phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148";
    const desk = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0";
    expect(deviceOf(phone)).toBe("Celular");
    expect(deviceOf(desk)).toBe("Computador");
    expect([isBot(phone), isBot(desk), isBot(`${desk} CUBOT`)]).toEqual([false, false, false]);
    expect([isBot(""), isBot("curl/8"), isBot("Mozilla/5.0 (compatible; bingbot/2.0)")]).toEqual([
      true,
      true,
      true,
    ]);
  });
});
