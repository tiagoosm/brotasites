# E59 PR 4: item photos and photos by place

The owner's E59 prompt is the approved spec. This file records the calls it left open.

## Item photos

- `photo` (optional: file, description, people and minor confirmations) on services, team, courses and the catalog lists except Preços. Preços, brands, questions and testimonials never have one.
- A team photo always shows a person, so it always needs the consent. An item photo without a needed consent is left out of the site (and the form refuses it before).
- At most 24 item photos per site, besides the 12 general photos. Both numbers live in `PHOTO_LIMITS` (schema) and `config/limits.ts` reads them. Item photos are shrunk to 1200 px in the browser (general ones to 2000 px).
- Item photos never count as the business's photos: the engine picks heroes and treatments by the general photos only, so a site with only product photos never gets a photo hero with nothing in it.
- Sites without item photos render exactly as before.
- Cards: once one card of a list has a photo, every card gets a 4:3 frame; one without a photo shows its icon or initial there, so titles, prices and buttons line up. The photo keeps its real colors (no duotone).

## Photos by place

- Blocks: Foto principal, Sobre, Galeria, Portfólio (page on), Antes e depois (page on). Drag by a handle (mouse and touch, pointer events, no library), or choose the place in a list (keyboard, WCAG 2.5.7). Dropping on a filled single place swaps the two.
- Pressing a photo opens its options under the block: description, place, order, and the people confirmations folded.
- `content.photosPlaced: true` marks a draft whose places the client saw. With it the site shows exactly what the form shows. Without it (older drafts) the old rules still decide, and the form shows their result; the first change writes the places down. No photo is lost, and no published site changes.
- Before and after pairs carry `pair`, so removing one photo never shuffles the other pairs.

## Approaches considered

- A separate `place` list next to the photos: two sources of truth. Rejected.
- Changing the old fallback ("the first photo is the hero"): changes sites already made. Rejected.
- A drag library: a dependency for one screen; pointer events are enough.
