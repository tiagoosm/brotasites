import { readFileSync } from "node:fs";
import { logoHeader } from "@brotasites/catalog";
import { siteConfig13Schema } from "@brotasites/schema/v1.3";
import { describe, expect, it } from "vitest";
import { logoBrand, resolveTheme } from "../src/v12/lib/theme";

// E57 PR 2: the header, phone menu and footer follow the logo decision stored in brand.logo.

const example = siteConfig13Schema.parse(
  JSON.parse(
    readFileSync(new URL("../../../docs/site-config.example.v13.json", import.meta.url), "utf8"),
  ),
);
const palette = example.design.identity?.palette;
if (!palette) throw new Error("fixture");

function withLogo(
  background:
    | { kind: "solid"; hex: string }
    | { kind: "transparent" }
    | { kind: "complex"; border: string },
  color: string,
  shape: "wide" | "square" | "regular" = "wide",
  height = 200,
) {
  const facts = {
    background,
    content: { tone: "mixed" as const, color },
    aspect: shape === "wide" ? 3 : shape === "square" ? 1 : 2,
    width: 600,
    height,
    shape,
    lowResolution: false,
  };
  return {
    ...example,
    brand: { ...example.brand, logo: { facts, header: logoHeader(facts, palette as never) } },
  };
}

describe("logo theme", () => {
  it("changes nothing without brand.logo", () => {
    expect(logoBrand(example)).toBeUndefined();
    const css = resolveTheme(example).css;
    expect(css).not.toContain("logo-header");
    expect(resolveTheme(example, { logo: logoBrand(example) }).css).toBe(css);
  });

  it("a solid black logo makes the header, and its menu, black", () => {
    const config = withLogo({ kind: "solid", hex: "#000000" }, "#FFFFFF");
    const css = resolveTheme(config, { logo: logoBrand(config) }).css;
    expect(css).toContain(".site-header.logo-header{--bg:#000000;--fg:#FFFFFF");
    // The current page pill reads on a dark logo header: it mixes from the header colors.
    expect(css).toContain("--card:color-mix(in oklab,#FFFFFF 14%,#000000)");
    expect(logoBrand(config)).toMatchObject({ shape: "wide", height: 40, plate: false });
  });

  it("keeps the site's pill color when the header keeps the site background", () => {
    const config = withLogo({ kind: "transparent" }, "#1A1A1A");
    const css = resolveTheme(config, { logo: logoBrand(config) }).css;
    expect(css).toContain(".site-header.logo-header{--bg:#FFFBEB");
    expect(css).not.toContain("--card:color-mix");
  });

  it("a complex logo sits on a plate of its border color", () => {
    const config = withLogo({ kind: "complex", border: "#3366CC" }, "#FFFFFF", "square");
    const brand = logoBrand(config);
    expect(brand).toMatchObject({ plate: true, shape: "square", height: 48 });
    expect(resolveTheme(config, { logo: brand }).css).toContain(".mark-plate{background:#3366CC");
  });

  it("never asks for more pixels than the logo has", () => {
    const config = withLogo({ kind: "transparent" }, "#1A1A1A", "regular", 30);
    expect(logoBrand(config)?.height).toBe(30);
  });

  it("tiles the footer mark when the footer background does not suit the logo", () => {
    // The footer is the inverse tone: its background is the palette's text color (dark here).
    expect(palette.text).toBe("#1C1917");
    expect(logoBrand(withLogo({ kind: "transparent" }, "#1A1A1A"))?.footerTile).toBe(true);
    expect(logoBrand(withLogo({ kind: "transparent" }, "#F2F2F2"))?.footerTile).toBe(false);
    // A solid logo keeps its own color: tiled unless the footer is that same color.
    expect(logoBrand(withLogo({ kind: "solid", hex: "#000000" }, "#FFFFFF"))?.footerTile).toBe(
      true,
    );
  });

  it("shows the name beside a logo without letters", () => {
    const config = {
      ...withLogo({ kind: "transparent" }, "#1A1A1A"),
    };
    const noText = {
      ...config,
      brand: {
        ...config.brand,
        fontMatch: {
          fontId: "archivo",
          confidence: 0.2,
          reason: "Só um símbolo.",
          applied: false,
          hasText: false,
        },
      },
    };
    expect(logoBrand(config)?.showName).toBe(false);
    expect(logoBrand(noText)?.showName).toBe(true);
  });

  it("shows the name when the logo has no letters, even below the font bar", () => {
    const config = withLogo({ kind: "transparent" }, "#1A1A1A");
    const logo = config.brand.logo;
    if (!logo) throw new Error("fixture");
    const noText = { ...config, brand: { ...config.brand, logo: { ...logo, hasText: false } } };
    expect(logoBrand(noText)?.showName).toBe(true);
  });

  describe("footer in the logo's colors (E58 PR 4)", () => {
    const unified = <T extends { design: object }>(config: T) => ({
      ...config,
      design: { ...config.design, footer: "unified" as const },
    });

    it("keeps the inverse footer for a stored rich config", () => {
      const config = withLogo({ kind: "solid", hex: "#000000" }, "#FFFFFF");
      expect(logoBrand(config)?.footerColors).toBe(false);
      expect(resolveTheme(config, { logo: logoBrand(config) }).css).not.toContain("logo-footer");
    });

    it("paints a unified footer with the logo header colors, with no tile", () => {
      const config = unified(withLogo({ kind: "transparent" }, "#1A1A1A"));
      const logo = logoBrand(config);
      expect(logo).toMatchObject({ footerColors: true, footerTile: false });
      const css = resolveTheme(config, { logo }).css;
      const header = config.brand.logo.header;
      expect(css).toContain(
        `.site-footer.logo-footer{--bg:${header.background};--fg:${header.text};--fg-muted:${header.text};--button-bg:${header.buttonBg};--button-fg:${header.buttonFg}`,
      );
      expect(css).not.toContain(".mark-tile");
    });

    it("falls back to the inverse footer when the header colors miss 4.5:1", () => {
      const config = unified(withLogo({ kind: "transparent" }, "#1A1A1A"));
      const weak = {
        ...config,
        brand: {
          ...config.brand,
          logo: {
            ...config.brand.logo,
            header: { ...config.brand.logo.header, background: "#777777", text: "#888888" },
          },
        },
      };
      expect(logoBrand(weak)?.footerColors).toBe(false);
    });
  });
});
