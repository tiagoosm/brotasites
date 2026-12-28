import { type DefaultTreeAdapterTypes, parseFragment, serialize, serializeOuter } from "parse5";
import type { DrawnPage } from "./contract.js";

// What is done with a part of the drawing that still fails after the fixes (E64): it leaves, and
// our own blocks (blocks.ts) show the same content in its place. No model call.

type Element = DefaultTreeAdapterTypes.Element;
const idOf = (node: DefaultTreeAdapterTypes.ChildNode) =>
  "tagName" in node ? (node as Element).attrs.find((item) => item.name === "id")?.value : undefined;

/** The main part without these sections. The first screen is never taken out. */
export function withoutSections(main: string, ids: ReadonlySet<string>): string {
  const root = parseFragment(main);
  root.childNodes = root.childNodes.filter((node) => {
    const id = idOf(node);
    return !id || id === "abertura" || !ids.has(id);
  });
  return serialize(root).trim();
}

/** Only the first screen. */
export function firstSection(main: string): string {
  const first = parseFragment(main).childNodes.find((node) => idOf(node) === "abertura");
  return first && "tagName" in first ? serializeOuter(first as Element) : "";
}

/** The page without these sentences; the main title becomes the business's name. */
export function withoutTexts(page: DrawnPage, keys: ReadonlySet<string>): DrawnPage {
  const main = [...keys].reduce(
    (html, key) =>
      html.replace(new RegExp(`(<h1\\b[^>]*\\bdata-text=")text\\.${key}(")`), "$1business.name$2"),
    page.main,
  );
  const texts = Object.fromEntries(
    Object.entries(page.texts).map(([key, text]) => [key, keys.has(key) ? "" : text]),
  );
  return { ...page, main, texts };
}
