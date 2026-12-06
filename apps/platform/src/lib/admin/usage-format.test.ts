import { describe, expect, it } from "vitest";
import { GB, MB } from "@/config/services";
import { formatUsage, missingText, usageShare } from "./usage-format";

describe("formatUsage", () => {
  it("writes sizes in MB or GB, pt-BR", () => {
    expect(formatUsage(450 * MB, "bytes")).toBe("450 MB");
    expect(formatUsage(1.25 * GB, "bytes")).toBe("1,3 GB");
    expect(formatUsage(0, "bytes")).toBe("0 MB");
  });

  it("writes counts with a thousands separator and dollars as dollars", () => {
    expect(formatUsage(12_345, "count")).toBe("12.345");
    expect(formatUsage(2.5, "usd")).toBe("US$ 2,50");
  });

  it("never writes a missing value as zero", () => {
    expect(formatUsage(null, "count")).toBe("sem dados");
  });
});

describe("usageShare", () => {
  it("says how much of the limit is used", () => {
    expect(usageShare(450 * MB, 500 * MB, "bytes")).toBe("450 MB de 500 MB (90%)");
    expect(usageShare(5, null, "count")).toBe("5");
  });
});

describe("missingText", () => {
  it("names why a value is missing", () => {
    expect(missingText("not_configured")).toMatch(/token de leitura/);
    expect(missingText("to_verify")).toMatch(/a verificar/);
    expect(missingText("no_data")).toMatch(/Ainda sem coleta/);
    expect(missingText("unreadable")).toMatch(/Não foi possível ler/);
  });

  it("says payments wait for Stripe in live mode, never the Cloudflare token", () => {
    expect(missingText("not_configured", "stripe")).toBe(
      "Sem dados ainda: os pagamentos reais começam quando a Stripe for ligada em modo real.",
    );
    expect(missingText("not_configured", "cloudflare")).toMatch(/Cloudflare/);
  });
});
