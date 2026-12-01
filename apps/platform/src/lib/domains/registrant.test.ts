import { describe, expect, it } from "vitest";
import { REGISTRANT_ENV } from "./fixtures/registrant";
import { eppPhone, formattedCep, isValidCnpj, registrantFromEnv } from "./registrant";

// E51: the holder of every managed domain comes from DOMAIN_REGISTRANT_*, checked at start;
// errors name the variables, never their values.

describe("isValidCnpj", () => {
  it("checks both check digits", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("11.222.333/0001-91")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
    expect(isValidCnpj("1122233300018")).toBe(false);
  });
});

describe("registrantFromEnv", () => {
  it("reads and tidies the holder's data", () => {
    const result = registrantFromEnv(REGISTRANT_ENV);
    expect(result).toEqual({
      ok: true,
      registrant: expect.objectContaining({
        cnpj: "11222333000181",
        state: "SP",
        postalCode: "01310100",
        phone: "5511999990000",
        country: "BR",
      }),
    });
  });

  it("names the wrong or missing variables, never their values", () => {
    const result = registrantFromEnv({
      ...REGISTRANT_ENV,
      DOMAIN_REGISTRANT_CNPJ: "11.222.333/0001-82",
      DOMAIN_REGISTRANT_STATE: "XX",
      DOMAIN_REGISTRANT_EMAIL: undefined,
    });
    expect(result).toEqual({
      ok: false,
      invalid: ["DOMAIN_REGISTRANT_CNPJ", "DOMAIN_REGISTRANT_STATE", "DOMAIN_REGISTRANT_EMAIL"],
    });
    expect(JSON.stringify(result)).not.toContain("11.222.333");
  });

  it("refuses markup and line breaks in the text fields", () => {
    const result = registrantFromEnv({
      ...REGISTRANT_ENV,
      DOMAIN_REGISTRANT_ADDRESS: "Rua <b>1</b>",
    });
    expect(result).toEqual({ ok: false, invalid: ["DOMAIN_REGISTRANT_ADDRESS"] });
  });

  it("writes the phone and the CEP as registrars take them", () => {
    expect(eppPhone("5511999990000")).toBe("+55.11999990000");
    expect(formattedCep("01310100")).toBe("01310-100");
  });
});
