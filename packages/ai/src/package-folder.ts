import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * A folder shipped with this package (playbooks, skills): next to dist/ normally. In the
 * Trigger.dev image the jobs are bundled, so this file's URL points into the bundle; there the
 * folders ship as files under /app/node_modules/@brotasites/ai (apps/jobs/trigger.config.ts,
 * E35d) and are found by package resolution: from the bundle's location, then from the working
 * directory.
 */
export function packageFolder(name: "playbooks" | "skills"): URL {
  const own = new URL(`../${name}/`, import.meta.url);
  if (existsSync(own)) return own;
  for (const from of [import.meta.url, join(process.cwd(), "index.js")]) {
    try {
      const pkg = createRequire(from).resolve("@brotasites/ai/package.json");
      const found = pathToFileURL(join(dirname(pkg), `${name}/`));
      if (existsSync(found)) return found;
    } catch {
      // Not resolvable from there: try the next place.
    }
  }
  return own;
}
