import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { siteConfig13JsonSchema } from "../../src/v1.3/index.js";

describe("JSON Schema 1.3", () => {
  it("matches docs/site-config.schema.v13.json (run `pnpm --filter @brotasites/schema json-schema`)", () => {
    const file = new URL("../../../../docs/site-config.schema.v13.json", import.meta.url);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(siteConfig13JsonSchema());
  });
});
