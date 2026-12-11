import { describe, expect, it } from "vitest";
import { type Block, blockTypes, compositionSchema, MAX_BLOCKS, MAX_DEPTH } from "./blocks.js";

const every: Block[] = [
  { type: "titulo", text: "Nossa história", size: 3 },
  { type: "texto", text: "Pão quente desde cedo.", emphasis: "normal" },
  {
    type: "imagem",
    assetId: "11111111-1111-4111-8111-111111111111",
    alt: "Vitrine",
    ratio: "landscape",
  },
  {
    type: "grade",
    columns: 2,
    gap: "m",
    align: "center",
    children: [{ type: "texto", text: "Coluna", emphasis: "strong" }],
  },
  { type: "lista", items: ["Pães", "Bolos"], marker: "check" },
  { type: "citacao", text: "O melhor café da manhã.", author: "Ana", context: "Cliente" },
  {
    type: "faixa",
    tone: "inverse",
    children: [{ type: "titulo", text: "Encomendas", size: 2 }],
  },
  {
    type: "cartoes",
    columns: 3,
    look: "card",
    items: [{ title: "Pães", text: "Todo dia", icon: "bread", price: "R$ 1,00" }],
  },
  { type: "linha-do-tempo", items: [{ title: "Peça", text: "Pelo WhatsApp" }] },
  {
    type: "tabela-precos",
    items: [{ name: "Pão francês", price: "R$ 1,00", description: "Unidade" }],
  },
  { type: "faq", items: [{ question: "Entregam?", answer: "Sim, no bairro." }] },
  { type: "horarios", compact: false },
  {
    type: "galeria",
    images: [{ assetId: "22222222-2222-4222-8222-222222222222", alt: "Bolo" }],
    layout: "mosaic",
  },
  {
    type: "chamada",
    title: "Faça seu pedido",
    text: "Respondemos rápido.",
    label: "Chamar no WhatsApp",
    action: "whatsapp",
  },
];

const parse = (blocks: unknown[]) => compositionSchema.safeParse({ id: "sobre", blocks });

describe("block schema", () => {
  it("lists the 14 primitives", () => {
    expect(blockTypes).toHaveLength(14);
    expect(new Set(every.map((block) => block.type))).toEqual(new Set(blockTypes));
  });

  it("accepts a composition with every primitive", () => {
    const result = parse(every);
    expect(result.error?.issues).toBeUndefined();
  });

  it.each([
    ["style", { type: "texto", text: "Oi", emphasis: "normal", style: "color:red" }],
    ["href", { type: "chamada", title: "Oi", label: "Ir", action: "whatsapp", href: "https://x" }],
    ["class", { type: "titulo", text: "Oi", size: 3, class: "evil" }],
    ["html", { type: "texto", text: "Oi", emphasis: "normal", html: "<script>" }],
  ])("rejects a %s field", (_field, block) => {
    expect(parse([block]).success).toBe(false);
  });

  it("rejects parameters out of range", () => {
    expect(
      parse([{ type: "grade", columns: 5, gap: "m", align: "start", children: [] }]).success,
    ).toBe(false);
    expect(parse([{ type: "titulo", text: "Oi", size: 9 }]).success).toBe(false);
    expect(parse([{ type: "titulo", text: "x".repeat(121), size: 3 }]).success).toBe(false);
    expect(parse([{ type: "chamada", title: "Oi", label: "Ir", action: "ftp" }]).success).toBe(
      false,
    );
  });

  it("rejects a tree deeper than the limit", () => {
    let block: Block = { type: "texto", text: "fundo", emphasis: "normal" };
    for (let depth = 0; depth < MAX_DEPTH; depth++) {
      block = { type: "grade", columns: 1, gap: "s", align: "start", children: [block] };
    }
    expect(parse([block]).success).toBe(false);
    const ok = (block as { children: Block[] }).children[0];
    expect(parse([ok]).success).toBe(true);
  });

  it("rejects more blocks than the limit", () => {
    const many = Array.from({ length: MAX_BLOCKS + 1 }, () => ({
      type: "texto",
      text: "Oi",
      emphasis: "normal",
    }));
    expect(parse(many).success).toBe(false);
    expect(parse(many.slice(1)).success).toBe(true);
  });

  it("fails, without throwing, on a tree nested a thousand levels deep", () => {
    let block: unknown = { type: "texto", text: "fundo", emphasis: "normal" };
    for (let depth = 0; depth < 1000; depth++) {
      block = { type: "grade", columns: 1, gap: "s", align: "start", children: [block] };
    }
    expect(() => parse([block])).not.toThrow();
    expect(parse([block]).success).toBe(false);
  });

  it("rejects an empty grid or band", () => {
    expect(
      parse([{ type: "grade", columns: 1, gap: "s", align: "start", children: [] }]).success,
    ).toBe(false);
    expect(parse([{ type: "faixa", tone: "base", children: [] }]).success).toBe(false);
  });

  it("rejects a band inside a grid inside a band", () => {
    const inner = {
      type: "faixa",
      tone: "brand",
      children: [{ type: "texto", text: "Oi", emphasis: "normal" }],
    };
    const grid = { type: "grade", columns: 1, gap: "s", align: "start", children: [inner] };
    expect(parse([{ type: "faixa", tone: "base", children: [grid] }]).success).toBe(false);
  });

  it("rejects a band inside a band", () => {
    const inner = {
      type: "faixa",
      tone: "brand",
      children: [{ type: "texto", text: "Oi", emphasis: "normal" }],
    };
    expect(parse([{ type: "faixa", tone: "base", children: [inner] }]).success).toBe(false);
  });

  it("lets a call go without its own title (the section heading names it)", () => {
    expect(parse([{ type: "chamada", label: "Pedir", action: "whatsapp" }]).success).toBe(true);
  });

  it("rejects a section action without its section", () => {
    expect(parse([{ type: "chamada", title: "Oi", label: "Ver", action: "section" }]).success).toBe(
      false,
    );
    expect(
      parse([{ type: "chamada", title: "Oi", label: "Ver", action: "section", section: "faq" }])
        .success,
    ).toBe(true);
  });
});
