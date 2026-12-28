import { type AnySiteConfig, planPages } from "@brotasites/schema/v1.3";

// What the person has to know before paying for a site the AI drew (E64): which pages are made
// after the payment, and whether the look is not the one they chose.

export interface BeforePaying {
  /** Pages drawn once the payment is confirmed, by name. */
  later: string[];
  /** The chosen look could not be kept: another one was built, and needs a yes. */
  newLook: boolean;
}

export function beforePaying(config: AnySiteConfig | null): BeforePaying {
  if (config?.schemaVersion !== "1.3") return { later: [], newLook: false };
  const later = config.drawing
    ? planPages(config)
        .filter(
          (page) => page.mode === "page" && page.id !== "inicio" && !config.drawing?.pages[page.id],
        )
        .map((page) => page.label)
    : [];
  return { later, newLook: config.drawingDropped === true };
}

/** "Cardápio, Sobre e Contato". */
export const listed = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;
