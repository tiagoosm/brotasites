# E57: before and after (2026-12-13)

E57 changed the look of generated sites in five pull requests: exact brand colors (PR 1), the smart logo (PR 2), the visual hero with little text (PR 3), the new footer (PR 4) and richer sections (PR 5). This report compares the end of E56 with the end of E57, using the same tools both times. Every number below comes from simulated mode (no API call); the real model's cost is still an estimate (see "Cost per site").

- **Before:** what was committed at the end of E56: the taste baseline just before the E57 PR 1 merge (`29c0b28`, its first parent; the file is unchanged since the E56 PR 7 merge `7cd3740`), the contact sheets of `baseline-2026-12-11/` and `variety-2026-12-11.md`.
- **After:** `main` after E57 PR 5 (`15cba18`): `taste-baseline.json`, the contact sheets of `baseline-2026-12-13/` (with the new logo sheet `logos.jpg`) and the variety run below.

Tables, not charts: each row compares two or three numbers, which a table reads more exactly than bars would.

## Taste regression (30 evaluation businesses and 7 niches, 3 directions each)

| Measure | End of E56 | End of E57 |
| --- | --- | --- |
| Mean score (simulated critic, 0–100) | 98 | 100 |
| Hierarchy | 91 | 100 |
| Rhythm | 100 | 99 |
| Legibility | 100 | 100 |
| Fit to the brief | 100 | 100 |
| Image use | 99 | 100 |
| Grave problems found by the measured checks | 3 | 0 |
| Lowest business mean | 91 (Chalés Vale Verde) | 98 (Olhar Design de Sobrancelhas) |
| Section variants with a finish score under 4 (new in E57 PR 5) | not measured | 0 |

- The baseline keeps only the count of grave problems (3), not which directions had them. At the end of E57 there are none.
- Hierarchy rose from 91 to 100: the visual hero (PR 3) keeps the first screen to a name, a line and one action, and the measurement no longer takes a large "Sobre" lead for body text (PR 5).
- 29 of the 37 businesses changed score: 26 went up (Chalés Vale Verde 91 → 100, Truck do Beto 94 → 100, Café Grão Mineiro 95 → 100) and 3 went down by 1 point (Olhar Design de Sobrancelhas 99 → 98, Depil Express and Banho & Bigode 100 → 99; the baseline keeps only each direction's total, so which criterion moved is not recorded). None of these drops is near the CI limits (2 points of mean, 8 per business).
- The prompts moved with E57 (art director `art-director-2026-12-12.1`, critics `2026-12-13.1`); the catalog fingerprint did not change (`bcfed6c59dd26d05`): E57 changed how sections are drawn, not which variants exist.

## Variety (taste regression's counts, over 37 businesses × 3 directions)

| Count | End of E56 | End of E57 | Why |
| --- | --- | --- | --- |
| Page structures | 109 | 109 | |
| Compositions | 102 | 101 | |
| Heroes | 7 | 7 | the hero catalog did not grow |
| Font pairs | 19 | 19 | |
| Palettes | 111 | 79 | intended: the client's colors stay exact in all 3 directions (PR 1), so a business's 3 directions share its own brand hex instead of 3 drifted ones |
| Block arrangements | 23 | 23 | |

The variety evaluator (`pnpm --filter @brotasites/ai eval:variety`, 30 businesses × 3 rounds, 270 directions) says the same:

| Measure | End of E56 (engine / simulated art director) | End of E57 (engine / simulated art director) |
| --- | --- | --- |
| Distinct font pairs | 20 / 20 | 20 / 20 |
| Distinct heroes | 7 / 7 | 7 / 7 |
| Distinct palettes | 244 / 248 | 219 / 225 |
| Distinct accent hues (30° buckets) | 12 / 12 | 12 / 12 |
| Distinct compositions | 223 / 234 | 223 / 241 |
| Same family, first directions: min distance | 0.14 / 0.25 | 0.14 / 0.25 |
| Directions with block layouts | 0 / 79 | 0 / 80 |
| Distinct page structures | 212 / 239 | 215 / 238 |
| Distinct generated pieces | 0 / 22 | 0 / 22 |

The palette count falls by about 10% for the same reason as above; accent hues and the distance between businesses of the same family do not move, so sites of different businesses are no closer to each other than before.

## The logo sheet (`baseline-2026-12-13/logos.jpg`, `logos.json`)

Padaria do Zé with good photos, once per synthetic logo case of PR 2 (drawn from SVG at run time; no client image), three directions per row. What the smart logo decided (the same in the 3 directions of each case):

| Logo case | Header | Plate |
| --- | --- | --- |
| Black background | the logo's black, white text | no |
| White background (JPEG) | the site's own header | no |
| Transparent, dark logo | the site's own header | no |
| Transparent, light logo | a dark color of the palette (`picked`), white text | no |
| Gradient background | the site's own header | yes, the gradient's border color |
| Logo on a photo | the site's own header | yes, the photo's border color |
| Very wide | the site's own header | no |
| Very small | the site's own header | no |

Before E57 (`baseline-2026-12-11/`) no logo case was drawn. The E57 PR 2 design describes what E56 did: every logo on the site's own header, so a logo made on black showed as a black rectangle and a white logo disappeared on a light header. Of the 24 directions here, 6 change the header (3 on the logo's own black, 3 on a dark palette color) and 6 sit on a plate. All 24 pass `logoReads`, the part of the blocking check "Logo com contraste ruim" a header decision can fail (a plate for a complex logo, 3:1 otherwise): `logos.json` records it per direction as `check`. The rest of that check (the stored decision equals the one re-derived) holds by construction here, since the sheet derives it with the same function.

## Cost per site and the `logo_style` task

No real call was made for this report (no key in this session; the real-model evaluator is an owner step with a US$ 15 cap). The estimate of `cost-2026-12-11.md` stands for the E56 pipeline: about US$ 0.31 for a typical site and US$ 0.59 for a busy one, under the US$ 0.70–0.90 target.

E57 adds one call: `logo_style` (PR 2), once per logo (cached by the image's hash, so a redo does not repeat it) and only when the client sent a logo. Its size, measured from the prompt: about 410 text tokens (rules and the list of 18 heading fonts) plus one image of at most 512 × 512 (about 350 tokens), and about 120 tokens out.

| Model for `logo_style` | US$ per logo | Share of a typical site (US$ 0.31) |
| --- | --- | --- |
| claude-opus-5-5 (today, when `AI_MODEL_LOGO_STYLE` is not set) | 0.0054 | 1.7% |
| claude-haiku-5-5 (`.env.example`'s suggestion) | 0.0001 | under 0.1% |

So the typical site stays at about US$ 0.32 with a logo. **To verify** against the real `ai_calls` after the first sites with a logo (team page "Custos", task `logo_style`). PR 1, PR 3, PR 4 and PR 5 add no AI call: exact colors, the hero, the footer and the richer sections are decided by rules.

What `logo_style` changes on the page: above the confidence bar it sets the headings of "Do seu jeito" to the closest font of the library (never claimed as the logo's own). In simulated mode the model answers below the bar, so the sheets show no font change; the effect on real logos is read on "IA e gosto" and in each site's `brand.fontMatch`.

## What is still open

- The real-model evaluator (owner step) to replace the cost estimate with measured numbers.
- Three businesses lost 1 point; no change is planned for them (the CI limits are far).
