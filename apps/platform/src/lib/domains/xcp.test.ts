import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { lookupAvailable, ordersByDomain } from "./fixtures/opensrs";
import { decodeXcp, encodeXcp, signXcp } from "./xcp";

describe("XCP (OpenSRS)", () => {
  it("writes the envelope the toolkit writes", () => {
    const xml = encodeXcp("lookup", "domain", { domain: "padaria&ze.com.br" }, "42");
    expect(xml).toContain("<!DOCTYPE OPS_envelope SYSTEM 'ops.dtd'>");
    expect(xml).toContain(
      "<version>XML:0.1</version><msg_id>42</msg_id><msg_type>standard</msg_type>",
    );
    expect(xml).toContain('<item key="protocol">XCP</item><item key="action">LOOKUP</item>');
    expect(xml).toContain('<item key="object">DOMAIN</item>');
    expect(xml).toContain('<item key="domain">padaria&amp;ze.com.br</item>');
  });

  it("reads back what it writes, maps and lists included", () => {
    const xml = encodeXcp("sw_register", "domain", {
      nameserver_list: [{ name: "ana.ns.cloudflare.com", sortorder: "1" }],
      tld_data: { br_register_number: "11222333000181" },
    });
    expect(decodeXcp(xml)).toEqual({
      protocol: "XCP",
      action: "SW_REGISTER",
      object: "DOMAIN",
      attributes: {
        nameserver_list: [{ name: "ana.ns.cloudflare.com", sortorder: "1" }],
        tld_data: { br_register_number: "11222333000181" },
      },
    });
  });

  it("reads a registrar's answer with blanks between the tags", () => {
    expect(decodeXcp(lookupAvailable)).toMatchObject({
      is_success: "1",
      response_code: "210",
      attributes: { status: "available" },
    });
    expect(decodeXcp(ordersByDomain)).toMatchObject({
      attributes: { orders: [{ id: "3735281", status: "pending" }] },
    });
  });

  it("refuses anything that is not an envelope", () => {
    expect(() => decodeXcp("<html>erro</html>")).toThrow();
  });

  it("signs as md5(md5(xml + key) + key)", () => {
    const md5 = (text: string) => createHash("md5").update(text).digest("hex");
    expect(signXcp("<xml/>", "chave")).toBe(md5(`${md5("<xml/>chave")}chave`));
  });
});
