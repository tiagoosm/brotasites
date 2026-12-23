import type { FormPageId, PhotoAnswer } from "./form.js";

// E59: the general photos by the place of the site they show in. The site config and the form
// both read `placePhotos`, so the form shows what the site will.

/** Photos per site: the general ones, and the ones on items (products, services, team...). */
export const PHOTO_LIMITS = { general: 12, items: 24 } as const;

export interface PhotoPair {
  antes?: PhotoAnswer;
  depois?: PhotoAnswer;
}
export interface PhotoPlaces {
  hero?: PhotoAnswer;
  sobre?: PhotoAnswer;
  galeria: PhotoAnswer[];
  portfolio: PhotoAnswer[];
  pairs: PhotoPair[];
}
export type PhotoPlace =
  | "hero"
  | "sobre"
  | "galeria"
  | "portfolio"
  | `antes:${number}`
  | `depois:${number}`;

/** The uses that belong to a page, and that page: with the page off, an ordinary photo. */
const usePages: Partial<Record<NonNullable<PhotoAnswer["use"]>, FormPageId>> = {
  portfolio: "portfolio",
  antes: "antes-depois",
  depois: "antes-depois",
};

/**
 * Where each photo shows. `placed` drafts show exactly what was arranged. In an older one the
 * first photo no page reserves is the main one, and befores and afters pair up in order.
 */
export function placePhotos(
  photos: readonly PhotoAnswer[],
  pages: readonly string[],
  placed: boolean,
): PhotoPlaces {
  const reserved = (photo: PhotoAnswer) => {
    const page = photo.use && usePages[photo.use];
    return Boolean(page && pages.includes(page));
  };
  const hero =
    photos.find((photo) => photo.use === "hero") ??
    (placed ? undefined : photos.find((photo) => !reserved(photo)));
  const sobre = photos.find((photo) => photo.use === "sobre" && photo !== hero);
  const places: PhotoPlaces = { hero, sobre, galeria: [], portfolio: [], pairs: [] };
  for (const photo of photos) {
    if (photo === hero || photo === sobre) continue;
    if (!reserved(photo)) places.galeria.push(photo);
    else if (photo.use === "portfolio") places.portfolio.push(photo);
    else {
      const side = photo.use as "antes" | "depois";
      let index = placed ? (photo.pair ?? 0) : 0;
      while (places.pairs[index]?.[side]) index++;
      while (places.pairs.length <= index) places.pairs.push({});
      (places.pairs[index] as PhotoPair)[side] = photo;
    }
  }
  return places;
}

/** The places as the draft stores them (with `photosPlaced`). */
export function listPhotos(places: PhotoPlaces): PhotoAnswer[] {
  const at = ({ pair: _, ...photo }: PhotoAnswer, use: PhotoAnswer["use"]) => ({ ...photo, use });
  return [
    ...(places.hero ? [at(places.hero, "hero")] : []),
    ...(places.sobre ? [at(places.sobre, "sobre")] : []),
    // A photo of a page that is off waits in the gallery and goes back with the page.
    ...places.galeria.map((photo) =>
      photo.use && usePages[photo.use] ? photo : at(photo, "galeria"),
    ),
    ...places.portfolio.map((photo) => at(photo, "portfolio")),
    ...places.pairs
      .filter((pair) => pair.antes || pair.depois)
      .flatMap((pair, index) =>
        (["antes", "depois"] as const).flatMap((side) =>
          pair[side] ? [{ ...pair[side], use: side, pair: index }] : [],
        ),
      ),
  ];
}

const copy = (places: PhotoPlaces): PhotoPlaces => ({
  ...places,
  galeria: [...places.galeria],
  portfolio: [...places.portfolio],
  pairs: places.pairs.map((pair) => ({ ...pair })),
});

/** The place of a photo, by its file. */
export function placeOf(places: PhotoPlaces, assetId: string): PhotoPlace | undefined {
  if (places.hero?.assetId === assetId) return "hero";
  if (places.sobre?.assetId === assetId) return "sobre";
  for (const list of ["galeria", "portfolio"] as const)
    if (places[list].some((photo) => photo.assetId === assetId)) return list;
  for (const [index, pair] of places.pairs.entries())
    for (const side of ["antes", "depois"] as const)
      if (pair[side]?.assetId === assetId) return `${side}:${index}`;
  return undefined;
}

/** Puts `photo` in a place and returns who was there (only in the places that hold one). */
function put(
  places: PhotoPlaces,
  place: PhotoPlace,
  photo: PhotoAnswer | undefined,
  index?: number,
): PhotoAnswer | undefined {
  if (place === "galeria" || place === "portfolio") {
    if (photo) places[place].splice(index ?? places[place].length, 0, { ...photo, use: place });
    return undefined;
  }
  if (place === "hero" || place === "sobre") {
    const before = places[place];
    places[place] = photo;
    return before;
  }
  const [side, at] = place.split(":") as ["antes" | "depois", string];
  while (places.pairs.length <= Number(at)) places.pairs.push({});
  const pair = places.pairs[Number(at)] as PhotoPair;
  const before = pair[side];
  pair[side] = photo;
  return before;
}

/** Adds a new photo to a place; the one it replaces, if any, comes back as `replaced`. */
export function addPhoto(places: PhotoPlaces, photo: PhotoAnswer, place: PhotoPlace) {
  const next = copy(places);
  const replaced = put(next, place, photo);
  return { places: next, replaced };
}

/**
 * Moves a photo: before `beforeId` in a list (at the end without it), or to a place that holds
 * one, where the photo already there takes the place the moved one left.
 */
export function movePhoto(
  places: PhotoPlaces,
  assetId: string,
  to: PhotoPlace,
  beforeId?: string,
): PhotoPlaces {
  const from = placeOf(places, assetId);
  if (!from || beforeId === assetId || (from === to && to !== "galeria" && to !== "portfolio"))
    return places;
  const next = copy(places);
  let photo: PhotoAnswer | undefined;
  let left: number | undefined;
  if (from === "galeria" || from === "portfolio") {
    left = next[from].findIndex((item) => item.assetId === assetId);
    [photo] = next[from].splice(left, 1);
  } else photo = put(next, from, undefined);
  const before =
    beforeId && (to === "galeria" || to === "portfolio")
      ? next[to].findIndex((item) => item.assetId === beforeId)
      : -1;
  const swapped = put(next, to, photo, before < 0 ? undefined : before);
  if (swapped) put(next, from, swapped, left);
  return next;
}

/** Without the photo. */
export function removePhoto(places: PhotoPlaces, assetId: string): PhotoPlaces {
  const from = placeOf(places, assetId);
  if (!from) return places;
  const next = copy(places);
  if (from === "galeria" || from === "portfolio")
    next[from] = next[from].filter((photo) => photo.assetId !== assetId);
  else put(next, from, undefined);
  return next;
}
