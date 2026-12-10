import type { Facts } from "@brotasites/ai/evals";
import type { FormDraft, PhotoAnswer } from "@brotasites/schema/v1.2";
import { draftOf } from "../blind-test/businesses.js";

// E56: the states of the visual baseline. Each business is shown with good photos, weak
// photos (small, soft, cropped off-center, like a quick phone picture), no photo at all, and
// every text stretched to its form limit. The facts stay the business's own.

export const SHEET_STATES = ["good", "weak", "none", "long"] as const;
export type SheetState = (typeof SHEET_STATES)[number];

export const STATE_LABELS: Record<SheetState, string> = {
  good: "Foto boa",
  weak: "Foto fraca",
  none: "Sem foto",
  long: "Texto longo",
};

export interface StatePhoto {
  file: string;
  /** Degrade it before upload. PNGs (logos, drawings) stay as they are. */
  weak: boolean;
}

export function photosForState(state: SheetState, files: readonly string[]): StatePhoto[] {
  if (state === "none") return [];
  return files.map((file) => ({ file, weak: state === "weak" && !/\.png$/i.test(file) }));
}

/** Repeats the text until it reaches the limit, cut at the limit. */
function stretch(text: string, max: number, joiner = " "): string {
  const base = text.trim() || "Texto";
  let out = base;
  while (out.length < max) out = `${out}${joiner}${base}`;
  return out.slice(0, max).trimEnd().padEnd(max, ".");
}

export function draftForState(item: Facts, state: SheetState, photos: PhotoAnswer[]): FormDraft {
  const draft = draftOf(item, state === "none" ? [] : photos);
  if (state !== "long") return draft;
  const services =
    item.services.length > 0 ? item.services : [["Serviço", "Atendimento", undefined]];
  return {
    ...draft,
    business: {
      ...draft.business,
      name: stretch(`${item.name} de ${item.city}`, 80, " · "),
      description: stretch(item.description, 500),
    } as FormDraft["business"],
    content: {
      ...draft.content,
      services: Array.from({ length: 9 }, (_, index) => {
        const [name, description, price] = services[index % services.length] ?? [];
        return {
          name: stretch(`${name ?? "Serviço"} especial ${index + 1}`, 50),
          description: stretch(description ?? item.description, 200),
          ...(price ? { price } : {}),
        };
      }),
    } as FormDraft["content"],
  };
}
