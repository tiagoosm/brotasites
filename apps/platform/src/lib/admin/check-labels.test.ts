import { describe, expect, it } from "vitest";
import { checkLabel } from "./check-labels";

// E57 PR 6: the team reads each review check by name, the code beside it.

describe("checkLabel", () => {
  it("names the two E57 checks as the team reads them", () => {
    expect(checkLabel("brand-color")).toBe("Cor da marca alterada");
    expect(checkLabel("logo-header")).toBe("Logo com contraste ruim");
  });

  it("names the other blocking checks", () => {
    expect(checkLabel("contrast")).toBe("Contraste abaixo de AA");
    expect(checkLabel("outro")).toBe("Sem verificação registrada");
  });

  it("answers undefined for a code it does not know", () => {
    expect(checkLabel("nao-existe")).toBeUndefined();
    expect(checkLabel("toString")).toBeUndefined();
  });
});
