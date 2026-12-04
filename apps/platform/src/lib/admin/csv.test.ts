import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("writes a BOM, a header and ; separated rows with CRLF (Excel in pt-BR)", () => {
    const csv = toCsv(["Nome", "Status"], [["Padaria do Zé", "no ar"]]);
    expect(csv).toBe("﻿Nome;Status\r\nPadaria do Zé;no ar\r\n");
  });

  it("quotes cells with the separator, quotes or line breaks", () => {
    expect(toCsv(["a"], [['Zé; "o bom"\nde novo']])).toBe('﻿a\r\n"Zé; ""o bom""\nde novo"\r\n');
  });

  it("opens a formula a client typed as text, never as a formula", () => {
    const csv = toCsv(["a", "b", "c", "d"], [["=HYPERLINK(1)", "+1", "-2", "@x"]]);
    expect(csv).toBe("﻿a;b;c;d\r\n'=HYPERLINK(1);'+1;'-2;'@x\r\n");
  });

  it("leaves numbers as numbers and an empty value empty", () => {
    expect(toCsv(["n", "v"], [[-3, null]])).toBe("﻿n;v\r\n-3;\r\n");
  });
});
