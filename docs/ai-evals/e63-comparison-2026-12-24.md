# E63: before and after (2026-12-24)

E63 made generated sites look finished and made for their trade: small defects measured and fixed (fronts 1 and 2), a copy playbook for every family (front 3), local search data (front 4), and more ways to show the services, with a different subject and fitting colors per direction (front 5).

- **Before:** `60a6e7c` (E62), the last commit before E63.
- **After:** `ba559f9` (front 5).

Everything here ran in simulated mode (no API call), except the texts, which have their own file: `e63-texts-2026-12-24.md`.

## Blind test with the owner

Ten businesses, one of each family, each drawn before and after from the same answers: one direction per business (the three took turns), half with photos and half without, computer and phone side by side. The order of A and B and of the pairs was drawn at random; the owner answered before seeing the key.

| Pairs | The new version preferred | The old one | No preference |
| --- | --- | --- | --- |
| 10 | **10** | 0 | 0 |

By chance alone, ten out of ten happens about once in a thousand times. Limits: one judge, test photos, texts from the form. The doors and boards of front 5 were not in these pairs, because only the art director picks them.

## Small defects (39 businesses, 117 directions)

Counted by the reviewer's polish check, which front 1 created. "Before" is that front's first count.

| Defect | Before | After |
| --- | --- | --- |
| Title off its content's edge | 115 | 0 |
| WhatsApp link with no message | 114 | 0 |
| Header button in two lines on a phone | 111 | 0 |
| Label repeating the section title | 110 | 0 |
| Search data without phone | 99 | 0 |
| Search data without hours | 84 | 0 |
| Hole in the gallery | 79 | 0 |
| Icon of another trade | 58 | 0 |
| Closing title and button on different axes | 48 | 0 |
| Business name cut in the footer | 20 | 0 |
| "Cardápio" outside food | 11 | 0 |
| Stretched button | 5 | 0 |
| Empty teaser, repeated sentence, skipped heading | 9 | 0 |

## The goals of front 5 (all 427 categories, engine alone, 3 rounds each)

| Measure | Before | After |
| --- | --- | --- |
| Rounds where the 3 directions open on the same subject | 472 of 1,281 | 0 |
| Pink or purple buttons in the first two directions of home services and automotive | 51 of 498 | 0 |

## Taste regression

| Measure | Before (37 businesses) | After (39) |
| --- | --- | --- |
| Mean score | 99.71 | 99.76 |
| Grave problems | 0 | 0 |
| Lowest business mean | 97 | 98 |
| Page structures | 111 | 117 |
| Compositions | 106 | 112 |
| Palettes | 91 | 96 |
| Block arrangements | 23 | 28 |

One direction of Ribeiro Contabilidade fell from 100 to 97. Front 1 added two businesses, which alone explains structures, compositions and palettes; arrangements were 25 with the 39 businesses, before front 5.

## Variety evaluator (30 businesses, 3 rounds, 270 directions)

Same fonts (20), openings (5), palettes (227) and compositions (213) on both sides. With the simulated art director, distinct section arrangements went from 30 to 39 and page structures from 230 to 231.

## Texts (real model, ten businesses, one per family, the same before and after)

Opening and search texts are left out of the counts.

| Measure | Before | After |
| --- | --- | --- |
| About text with the street and number | 8 of 10 | 0 |
| Final call that repeats the opening hours | 5 of 10 | 0 |
| Services titled "O que a gente faz" | 5 of 10 | 0 |
| Hours written as "08:00" | 24 | 0 |
| "WhatsApp" outside the buttons | 15 | 2 |
| Copy, cost per business | US$ 0.084 | US$ 0.120 |

Writing one site's texts costs about 4 cents more, probably because the playbooks are longer. The target per site (US$ 0.70 to 0.90) did not change. The about, services and final call texts are in `e63-texts-2026-12-24.md`.

## Still open

- **Examples copied:** three of the ten final call titles repeat a playbook example word for word. `common@6` forbids it, which was not enough, so the code now asks again; not measured with the real model yet (`e63-texts-2026-12-24.md`).
- **Doors and boards with the real art director:** never seen yet. The text sample draws directions but keeps only the texts, so this shows in the next real round of directions.
- "Outro caminho" may still draw a pink page for an electrician: it is the direction left free on purpose.
