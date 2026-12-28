import { describe, expect, it } from "vitest";
import { beforePaying, listed } from "./drawn-site";

describe("before paying for a drawn site (E64)", () => {
  it("asks nothing of a site of the catalog, or of none", () => {
    expect(beforePaying(null)).toEqual({ later: [], newLook: false });
  });

  it("lists names the way they are said", () => {
    expect(listed([])).toBe("");
    expect(listed(["Cardápio"])).toBe("Cardápio");
    expect(listed(["Cardápio", "Sobre", "Contato"])).toBe("Cardápio, Sobre e Contato");
  });
});
