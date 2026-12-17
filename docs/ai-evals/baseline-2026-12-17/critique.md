# Critique of the end-of-E58 contact sheets (2026-12-17), against 2026-12-13

Twelve of the 30 businesses of `baseline-2026-12-13/` (Padaria do Zé, Café Grão Mineiro, Pizzaria Forno a Lenha, Clínica Pele Leve, Studio Bella, Barbearia do Tonho, Tinta Preta Tattoo, Buffet Alegria, Clique Eterno Fotografia, Chalés Vale Verde, Hortifruti Boa Safra, Espaço Jardim das Flores), one or more per family, in the same four states and the same simulated mode, made with `pnpm --filter @brotasites/jobs contact-sheet --out docs/ai-evals/baseline-2026-12-17 --only <slug> …` on the E58 PR 5 branch. Manual review of the sheets, read the same way as before: no AI copy, abstract gradient photos. The numbers that go with this critique are in `../e58-comparison-2026-12-17.md`.

One change to the tool first: the sheet now hands the fixture's strong horizontal photo (1600 × 1000) to the hero, as the taste run has done since E58 PR 3. Before, the hero was the first file by name, a 256 px square PNG that is never strong, so no sheet could show a hero that needs a strong photo. In the "Foto boa" rows of the 2026-12-13 sheets the hero photo is that small square; here it is the large photo.

## What E58 changed, and where to look

| E58 change | 2026-12-13 | 2026-12-17 | Where to look |
| --- | --- | --- | --- |
| Name hero (PR 2): only the name, one line of the client's services and the button | name, a written line, two tags above the name | name, the services line, the button; no tags | Every row, every direction: the small tags over the name are gone. |
| Photos keep their rectangle (PR 3) | the hero photo as a tilted print with a white border; galleries in prints | the photo straight, cut to its frame; a weak photo stays a small print, now straight | Padaria do Zé, "Foto boa" and "Foto fraca"; Studio Bella, "Foto fraca". |
| Immersive hero (PR 3): a strong horizontal photo fills the first screen, with a measured shade | never drawn (see the tool change above) | drawn where the engine offers it | Studio Bella and Padaria do Zé, "Texto longo", "Contraste" or "Do seu jeito": the photo edge to edge, the name and the button on its lower left. |
| Unified footer (PR 4) | the E57 footer | the logo's colors when they keep AA, the site's two fonts, one order | Below the cut of these sheets (each direction is cut at the sheet's height). Checked at 360, 768 and 1280 px in the PR 4 browser tests (`packages/reviewer/test/e2e/footer-build.test.ts`). |

## What got better

- **The first screen reads in one look.** With the tags and the written line gone, the name is the only large element and the button sits right under the line; nothing on the first screen was written by the AI.
- **The photo leads when it is good.** A strong photo now fills the arch, the square or the whole first screen; before it was a small tilted print inside a colored shape.
- **No crooked prints.** The polaroid tilt read as decoration and cut the photo's corners; the straight frame keeps the whole photo.

## Still open, most important first

1. **An 80-character name is drawn small.** The name hero shows the exact name, in at most 2 lines on the computer, so with the 80-character stress name ("Padaria do Zé de Santa Rita do Sapucaí · Padaria do Zé…") the name comes out near body size and loses its weight; on E57 the hero showed a shorter written title instead. Real names that long are rare (the form allows 80); a shorter "display name" field would be a product decision for the owner, not a layout fix.
2. **The same long name in the phone header** still wraps to four or more lines and pushes the menu button down (left from E57).
3. **The hero photo waits for its entrance animation.** Measured in the LCP run of the report: the photo is loaded at about 0.78 s but painted at about 1.29 s, because the hero's visual block enters with the default motion (since E57 PR 3). Still under 2.5 s and the same as the end of E57; the largest image could skip the entrance to paint sooner.

None of these blocks launch; items 1 and 2 are listed in `docs/launch-status.md`.
