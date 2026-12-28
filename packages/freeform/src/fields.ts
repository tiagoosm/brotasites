import type { DrawingField } from "@brotasites/schema/v1.3";
import { type DefaultTreeAdapterTypes, parseFragment } from "parse5";
import type { DrawnPage } from "./contract.js";

// The drawing's own sentences, named for the client (E64): "Meu site" lists them by the part of
// the page they are in and by what they are there.

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.ChildNode;

const attr = (element: Element, name: string) =>
  element.attrs.find((item) => item.name === name)?.value.trim();

const textKey = (element: Element) => /^text\.([a-z0-9-]+)$/.exec(attr(element, "data-text") ?? "");

function kindOf(tag: string, parents: readonly string[]): Omit<DrawingField, "key" | "group"> {
  const field = (label: string, max: number, optional = true, multiline = false) => ({
    label,
    max,
    multiline,
    optional,
  });
  if (tag === "h1") return field("Título principal", 90, false);
  if (/^h[2-4]$/.test(tag)) return field("Título", 90);
  if (tag === "a" || parents.includes("a")) return field("Botão ou link", 40, false);
  if (tag === "summary" || parents.includes("summary")) return field("Título que abre", 90, false);
  if (["dt", "th", "small", "strong", "b"].includes(tag)) return field("Rótulo", 60);
  return field("Frase", 400, true, true);
}

/** Every text the page shows, once, in reading order. `skip` leaves out what another page has. */
export function textFieldsOf(
  page: Pick<DrawnPage, "header" | "main" | "footer" | "texts">,
  skip: ReadonlySet<string> = new Set(),
): DrawingField[] {
  const fields = new Map<string, DrawingField>();
  const visit = (nodes: readonly Node[], group: string, parents: readonly string[]) => {
    for (const node of nodes) {
      if (!("tagName" in node)) continue;
      const key = textKey(node)?.[1];
      if (key && page.texts[key] && !skip.has(key) && !fields.has(key)) {
        fields.set(key, { key, group, ...kindOf(node.tagName, parents) });
      }
      // Read aloud only (a menu's name): nothing the client would look for.
      visit(node.childNodes, group, [...parents, node.tagName]);
    }
  };
  const firstTitle = (nodes: readonly Node[]): string | undefined => {
    for (const node of nodes) {
      if (!("tagName" in node)) continue;
      if (/^h[1-3]$/.test(node.tagName)) {
        const key = textKey(node)?.[1];
        if (key && page.texts[key]) return page.texts[key].slice(0, 60);
      }
      const inside = firstTitle(node.childNodes);
      if (inside) return inside;
    }
    return undefined;
  };
  visit(parseFragment(page.header).childNodes, "Menu", []);
  let at = 0;
  for (const node of parseFragment(page.main).childNodes) {
    if (!("tagName" in node)) continue;
    at++;
    const group =
      attr(node, "id") === "abertura"
        ? "Topo da página"
        : (firstTitle(node.childNodes) ?? `Parte ${at}`);
    visit([node], group, []);
  }
  visit(parseFragment(page.footer).childNodes, "Rodapé", []);
  return [...fields.values()];
}
