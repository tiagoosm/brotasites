// Writes the JSON Schemas of the site config from the built Zod schemas. Run `pnpm json-schema`.
import { writeFileSync } from "node:fs";
import { siteConfigJsonSchema } from "../dist/v1.2/index.js";
import { siteConfig13JsonSchema } from "../dist/v1.3/index.js";

for (const [file, schema] of [
  ["site-config.schema.json", siteConfigJsonSchema()],
  ["site-config.schema.v13.json", siteConfig13JsonSchema()],
]) {
  writeFileSync(
    new URL(`../../../docs/${file}`, import.meta.url),
    `${JSON.stringify(schema, null, 2)}\n`,
  );
  console.log(`Wrote docs/${file}`);
}
