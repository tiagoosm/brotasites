import { describe, expect, it } from "vitest";
import { firstFamily, footerFontFindings } from "../src/browser-checks.js";

// E58 PR 4: every visible text in the footer is in the site's body or heading font. Any other
// family (the handwriting label font of E57's column headings) is a high finding: it holds the
// site, the footer would read as a separate piece.

const site = { body: "Manrope", heading: "Fraunces" };

describe("footer font", () => {
  it("reads the first family of a stack, without quotes or case", () => {
    expect(firstFamily('"Fraunces Variable", Georgia, serif')).toBe("fraunces variable");
    expect(firstFamily("Manrope, system-ui, sans-serif")).toBe("manrope");
  });

  it("passes when the footer uses only the body and heading fonts", () => {
    expect(
      footerFontFindings(
        {
          ...site,
          texts: [
            { family: "Manrope", text: "Contato" },
            { family: "Fraunces", text: "Padaria" },
          ],
        },
        360,
      ),
    ).toEqual([]);
  });

  it("blocks a footer text in a third font, naming the font and the text", () => {
    const [finding, ...rest] = footerFontFindings(
      {
        ...site,
        texts: [
          { family: "Caveat", text: "Páginas" },
          { family: "Caveat", text: "Contato" },
        ],
      },
      1280,
    );
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({
      check: "footer-font",
      severity: "high",
      where: "page",
      width: 1280,
    });
    expect(finding?.message).toContain("Caveat");
    expect(finding?.message).toContain("Páginas");
  });

  it("says nothing when the page has no site fonts to compare with", () => {
    expect(
      footerFontFindings({ body: "", heading: "", texts: [{ family: "Caveat", text: "x" }] }, 360),
    ).toEqual([]);
  });

  it("says nothing for a page without a footer", () => {
    expect(footerFontFindings({ ...site, texts: [] }, 360)).toEqual([]);
  });
});
