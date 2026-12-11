import { z } from "zod";
import { siteConfig13Schema } from "./site-config.js";

/**
 * JSON Schema of the 1.3 config (1.2 plus pages and the navbar style), generated from Zod.
 * Rules that tie fields together (contact channel, contrast, before-and-after by family) only
 * exist in Zod.
 */
export function siteConfig13JsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(siteConfig13Schema, { io: "input", target: "draft-2020-12" }),
    title: "BrotaSites site configuration 1.3",
  };
}
