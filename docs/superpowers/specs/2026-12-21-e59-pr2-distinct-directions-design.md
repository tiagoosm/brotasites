# E59 PR 2: three directions with identity, but different

Approved by the owner's written brief (E59). Replaces "the chosen colors stay exact in all 3" (E57 PR 1) for new directions; stored directions and sites do not change.

## Problem

With chosen colors, the 3 palettes were the same primary and accent on near-white: only type and shapes told them apart, and the client saw one site three times.

## The rule

| Direction | Treatment | Colors |
|---|---|---|
| `fiel-a-marca` | `exact` | As E57: exact, in today's roles, on near-gray neutrals. |
| `evolucao` | `evolved` | Primary within 15° of the client's 1st color (6° to 11° drawn), another lightness and chroma; neutrals tinted with a neighbor hue; the accent is the 2nd color moved the same way, or an analogous color (30°). A gray, black or white brand stays near gray. |
| `contraste` | `contrast` | The opposite light or dark of "Do seu jeito", on a new base, with a chosen color exact and visible. In order: (1) two chosen colors that work as page and button; (2) a chosen color as the button and closing band on a deep or pale base (the 1st color's hue when another color leads, its complement when it is alone); (3) the chosen color is the page itself. |

- The logo, the header and the footer are untouched (E57, E58).
- AA and the color-blind fix hold on all three.
- `contraste` inverts whatever the personality and the photos ask; only the client's own "Mais claro" and "Mais escuro" set its mode.

## Approaches considered

1. **A treatment per direction in the catalog (chosen).** One pure function per treatment; engine and art director share it; the reviewer checks the same rule.
2. Let the engine draw free palettes and keep the farthest: random hues, no reason a designer could give, and no guarantee.
3. Let the AI pick the colors: it returns only catalog ids by rule, and costs a call.

## Measured

`paletteDistance` (catalog): OKLCH distance per role, weighted by the area each takes (background 0.4, primary 0.3, surface 0.15, accent 0.15). `MIN_PALETTE_DISTANCE` joins the design distance in the engine's score. Tests sweep 1, 2 and 3 colors, black, white, yellow and red included, over every personality.

## Data

- `features.brandRule`: `"evolved"` or `"contrast"` on new directions (`exactBrand` stays for the exact one). Not part of the distance or the fingerprint.
- `brand.colorUsage.rule` (1.3, optional): the same; absent means exact, so stored sites keep their check.
- Reviewer: "Cor da marca alterada" (`brand-color`, high) only for exact; `brand-rule` (medium, never holds a site alone on its first sight) for the other two.

## Not in this PR

Letting the client pick a treatment; recoloring stored directions.
