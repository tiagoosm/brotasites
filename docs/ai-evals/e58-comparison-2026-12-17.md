# E58: before and after (2026-12-17)

E58 changed the look of generated sites in three pull requests: the name hero (PR 2), rectangular photos and the immersive hero (PR 3), and the unified footer in the logo's colors (PR 4). PR 1 (the temporary test price) does not touch the sites. This report compares the end of E57 with the end of E58, using the same tools both times. Every number below comes from simulated mode (no API call).

- **Before:** what was committed at the end of E57 (`15cba18`, E57 PR 6): `taste-baseline.json`, the contact sheets of `baseline-2026-12-13/` and the variety numbers of `e57-comparison-2026-12-13.md`.
- **After:** the E58 PR 5 branch, on `main` after E58 PR 4 (`7ab9203`): `taste-baseline.json`, the contact sheets of `baseline-2026-12-17/` (12 businesses) and the variety run below.

Tables, not charts: each row compares two numbers, which a table reads more exactly than bars would.

## Taste regression (30 evaluation businesses and 7 niches, 3 directions each)

| Measure | End of E57 | End of E58 |
| --- | --- | --- |
| Mean score (simulated critic, 0–100) | 100 | 100 |
| Hierarchy | 100 | 99 |
| Rhythm | 99 | 99 |
| Legibility | 100 | 100 |
| Fit to the brief | 100 | 100 |
| Image use | 100 | 100 |
| Grave problems found by the measured checks | 0 | 0 |
| Lowest business mean | 98 (Olhar Design de Sobrancelhas) | 95 (Olhar Design de Sobrancelhas) |
| Section variants with a finish score under 4 | 0 | 0 |

- The baseline was updated inside E58 PR 3 (`c6afcef`, `eb18771`), when the taste run started giving the hero the strong photo; PR 4 moved no score, and the `--update` run of this PR wrote the same file (no diff).
- 7 of the 37 businesses went down and none went up: Olhar Design de Sobrancelhas 98 → 95 (its directions 100, 100, 95 → 100, 97, 89), Tinta Preta Tattoo 100 → 98, and five by 1 point (Café Grão Mineiro, Açaí Tropical, Pizzaria Forno a Lenha, Clique Eterno Fotografia, Ribeiro Contabilidade); Aluga Festa lost a point in one direction with its mean unchanged. The baseline keeps only each direction's total, so which criterion moved is not recorded; the mean of hierarchy moved by 1. All are far from the CI limits (2 points of mean, 8 per business).
- Most of the change comes from what the run now measures, not only from the design: since E58 PR 3 the hero gets the fixture's strong photo, so heroes that need one (the immersive hero, the full-bleed photo) are drawn and scored for the first time.
- The prompts did not move (art director `art-director-2026-12-12.1`, critics `2026-12-13.1`); the catalog fingerprint did (`bcfed6c59dd26d05` → `ea296dca0326d2b9`): E58 PR 3 added the immersive hero.

## Variety (taste regression's counts, over 37 businesses × 3 directions)

| Count | End of E57 | End of E58 | Why |
| --- | --- | --- | --- |
| Page structures | 109 | 111 | |
| Compositions | 101 | 105 | |
| Heroes | 7 | 8 | the immersive hero (PR 3) |
| Font pairs | 19 | 18 | |
| Palettes | 79 | 78 | |
| Block arrangements | 23 | 23 | |

The variety evaluator (`pnpm --filter @brotasites/ai eval:variety`, 30 businesses × 3 rounds, 270 directions):

| Measure | End of E57 (engine / simulated art director) | End of E58 (engine / simulated art director) |
| --- | --- | --- |
| Distinct font pairs | 20 / 20 | 20 / 20 |
| Distinct heroes | 7 / 7 | 7 / 7 |
| Distinct palettes | 219 / 225 | 220 / 225 |
| Distinct accent hues (30° buckets) | 12 / 12 | 12 / 12 |
| Distinct compositions | 223 / 241 | 220 / 239 |
| Same family, first directions: min distance | 0.14 / 0.25 | 0.10 / 0.24 |
| Directions with block layouts | 0 / 80 | 0 / 80 |
| Distinct page structures | 215 / 238 | 217 / 235 |
| Distinct generated pieces | 0 / 22 | 0 / 24 |

- The evaluator draws no photos, so the immersive hero, which needs a strong one, never shows here (7 heroes both times); the taste run, which has the photo, counts 8.
- The closest pair of first directions in one family moved from 0.14 to 0.10 on the engine alone; the mean distance is 0.70 (0.71 with the art director), and with the art director the closest pair stays 0.24. Worth watching, not a regression of the sites clients see (they always see the art director's directions).

## Hero LCP on a phone

The evaluation fixture (`fixture-v13`) with a synthetic photo, served locally, under the conditions of E58 PR 3: 412 × 823, CPU 4×, 150 ms RTT, 1.6 Mbps, 5 cold loads, median. The largest element is the hero photo in both.

| Layout | Median LCP | Runs |
| --- | --- | --- |
| End of E57: compact hero, full-bleed photo, E57 footer | 1.28 s | 1.27–1.34 s |
| End of E58: name hero, immersive photo, unified footer | 1.29 s | 1.27–1.34 s |

Under 2.5 s and no worse than E57. The footer does not change it (the same layout with either footer measured within 0.05 s). The photo is loaded at about 0.78 s in both and painted at about 1.29 s: the hero's visual block enters with the default motion (since E57 PR 3), and the paint waits for it. Without the compact hero (the layout before E57) the same photo paints at 0.87 s, so the entrance holds the paint about 0.5 s after the photo arrives, and letting the largest image skip it would bring LCP near 0.9 s; left open (`baseline-2026-12-17/critique.md`).

## Cost per site

No real call was made for this report. E58 adds no AI call: the name hero, the photos, the immersive hero's shade and the footer are decided by rules and measures at build. The estimate of `e57-comparison-2026-12-13.md` stands: about US$ 0.32 for a typical site with a logo, under the US$ 0.70–0.90 target. **To verify** against the real `ai_calls` (team page "Custos").

## The team panel

"IA e gosto" now counts, in three tiles below the two of E57, the held sites for each new check: "Topo com mais que nome, linha e botão" (`hero-extra-text`), "Texto do topo sem contraste sobre a foto" (`hero-scrim-contrast`) and "Rodapé com fonte diferente do site" (`footer-font`).

## What is still open

- The real-model evaluator (owner step) to replace the cost estimate with measured numbers.
- An 80-character name drawn small in the name hero, and the long name in the phone header (`baseline-2026-12-17/critique.md`).
- The hero photo's entrance holds its paint about 0.5 s (above).
