# E62: before and after (2026-12-24)

E62 made the 3 directions start from different places (PR 1: starting points, openings, no loose shapes) and, when the client chose no color, gave them 3 clearly different palettes (PR 2: color climates). Everything here ran in simulated mode (no API call).

- **Before:** `230bc4e` (E61), the last commit before E62.
- **After:** E62 PR 2 (`6ca9d0c`).

## The goals of E62 (all 427 categories, engine alone)

| Rounds where | Before | After |
| --- | --- | --- |
| directions 1 and 2 share a personality (no feeling or one) | 92% to 100% | 0% |
| an opening repeats among the 3 directions | 34% to 100% | 0% |
| two cream pages have a serif title | up to 42% | 0% |
| two near-black pages have a bright color | up to 74% | 0% |
| two palettes use the trade's usual color | up to 5% | 0% |
| two palettes are too close (`paletteDistance` under 0.08) | up to 39% | 0% |

The color rows cover 8 cases without a chosen color: no feeling, one, two, a blue logo, dark photos, bright photos, "Mais escuro" and "Mais claro". They are first rounds: in redos, where the distance from earlier rounds comes first, under 2% may break a color rule, with a warning for the team.

## Taste regression (37 businesses, 3 directions each)

| Measure | Before | After |
| --- | --- | --- |
| Mean score | 100 | 100 |
| Grave problems | 0 | 0 |
| Lowest business mean | 95 | 97 |
| Page structures | 111 | 111 |
| Compositions | 105 | 106 |
| Openings | 8 | 6 |
| Font pairs | 18 | 20 |
| Palettes | 78 | 91 |
| Block arrangements | 23 | 23 |

Ten businesses went up and three went down. Each drop is one direction whose title lost size:

- **Pizzaria Forno a Lenha** 99 → 97, **Movimento Fisioterapia** 100 → 98, **Barbearia do Tonho** 100 → 99. The new draw gave these long names Syne, a wide font, so the fitted title (E60) comes out smaller and only "hierarchy" falls (68, 71 and 87). It is the limit already known for long names, not a color or opening problem, and no direction scores under 94.
- **Openings 8 → 6** is on purpose: `hero-bento` and `hero-collage` were retired with the loose shapes the owner asked to remove.

The baseline (`taste-baseline.json`) moves to the numbers above. Against the one of E62 PR 1, compositions went from 108 to 106 and palettes from 89 to 91, because the new palettes change which attempt each direction keeps.

## Variety evaluator (30 businesses, 3 rounds, 270 directions)

| Measure | Before (engine / simulated art director) | After (engine / simulated art director) |
| --- | --- | --- |
| Distinct font pairs | 20 / 20 | 20 / 20 |
| Distinct openings | 7 / 7 | 5 / 5 |
| Distinct palettes | 224 / 225 | 227 / 228 |
| Distinct accent hues (30° buckets) | 12 / 12 | 12 / 12 |
| Distinct compositions (personality, opening, fonts, scale, shape) | 224 / 232 | 213 / 213 |
| Distinct page structures | 209 / 236 | 207 / 230 |
| Same family, first directions: mean distance | 0.70 / 0.71 | 0.70 / 0.70 |
| Same family, first directions: closest pair | 0.18 / 0.24 | 0.14 / 0.14 |
| Directions with block layouts | 0 / 82 | 0 / 78 |
| Distinct generated pieces | 0 / 25 | 0 / 0 |

Why each drop:

- **Openings, compositions and structures:** two openings fewer to combine. The whole composition (every section's variant, without ornaments) went the other way: 260 distinct before, 268 after, on the engine.
- **Closest pair:** ornaments no longer count as a difference between two sites. The mean did not move, and the minimum distance from sites of the same family in the same city (`MIN_SITE_DISTANCE`, 0.30) still applies in production; this evaluator has no neighbors.
- **Block layouts:** the simulated art director adds them by a fixed draw over the engine's choices, which are now others. What the real one may do did not change.
- **Generated pieces:** none on purpose (no loose shapes).

## The art director stays free

The owner's rule of 2026-12-24: the AI must not be tied to what we suggest. E62 left it these choices, for each direction: personality, opening, each section's variant, fonts, type scale, shape, photo treatment, dividers, rhythm, mark, color climate and harmony, 6 continuous tuning values, the order of the sections and its own block layouts. The starting points are suggestions. The only choice removed is the drawn motif, because of the loose shapes. The new round rules (no repeated opening, no color habit twice) send a proposal back once, with the reasons and what would fit, before the engine takes over.

A permanent test (`packages/ai/test/director.test.ts`) sends a proposal that departs from every suggested trio, with its own block layout and section order, and requires it to be used as sent.

The limit that was there before E62 and stays: every value comes from the closed catalog, and the AI never writes code (`CLAUDE.md`, "AI rules").

## Contact sheets

`baseline-2026-12-24/`: one business per family, in the four usual states. `critique.md` there says what to look at.

## Cost per site

No new AI call. The generated pieces are no longer drawn, so a site can only cost the same or less; not measured on real calls.

## What is still open

- How often the real art director's answers are refused by the new color rules. With climates swapped at random, 127 of 1,708 proposals were (7%). To watch on the team page "IA e gosto".
- Long names in wide fonts (above).
- The other 10 candidates of E61.
