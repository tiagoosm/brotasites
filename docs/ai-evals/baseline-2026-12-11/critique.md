# Critique of the end-of-E56 contact sheets (2026-12-11), against 2026-12-10

The same 30 businesses, the same four states and the same simulated mode as `baseline-2026-12-10/` (the PR 1 baseline), made with `pnpm --filter @brotasites/jobs contact-sheet --out docs/ai-evals/baseline-2026-12-11` on the code at the end of E56. Manual review of the sheets, read with the same care as the first one: no AI copy, abstract gradient photos. The sheets now carry the art director's simulated layouts and generated pieces (PR 6b), the tuning and fonts (PR 6a) and the pages (PR 5a: long lists move to their own page).

## The four checks of 2026-12-10

| Check | 2026-12-10 | 2026-12-11 | Where to look |
| --- | --- | --- | --- |
| No text overlaps a display numeral or an ornament | failed | **still fails** | Barbearia do Tonho, "Evolução" (good photo, long text) and "Contraste" (good and weak photo): the "2009" still touches or covers the paragraph beside it. |
| With an 80-character name, WhatsApp is on the first screen at 390 × 844 | failed | **still fails** | Studio Bella, long text: "Contraste" still sets the whole name at display size and hyphenates ("Stu-dio"); "Evolução" takes the whole first screen on desktop too. |
| Long service descriptions never make cards taller than the first screen | failed | **passes** | Long text, every direction: the home shows the first services and "Ver todos os serviços"; the rest go to the Serviços page (the hybrid rule, PR 5a). |
| A weak photo never fills the hero | failed | **partly** | Some directions now put it in a smaller frame (Studio Bella, "Fiel à marca": an arch); others still fill the hero with it (Barbearia do Tonho, "Fiel à marca"). |

## What changed for the better

- **More visible variety per business.** Section edges (waves, saw teeth, scallops), block arrangements (services as numbered lists, cards or rows) and generated ornaments now differ between the three directions and between businesses, on top of the mode, type and hero shape that already differed. The numbers are in `../variety-2026-12-11.md`.
- **Long content no longer breaks the home page,** because it earns its own page.
- **Type.** The new font pairs (PR 6a) give the "elegante" and "ousado" personalities their own voice (Studio Bella's "Contraste" no longer looks like a sans default).

## Still open, most important first

1. **Display year collision** (check 1). The numeral and the paragraph need separate columns, or the paragraph must start below the numeral when the column is narrow. The taste regression's measured checks do not catch it yet (they measure overflow, not overlap), so it should get its own measured check.
2. **Long names in the hero** (check 2). A length-aware display size (or a shorter visible name past about 30 characters, with the full name in the text) is still missing. The taste regression's 3 grave problems (`overflow@servicos`, `taste-baseline.json`) are a different defect.
3. **Weak photos in the hero** (check 4). The rule should be the same in every direction: a photo flagged as weak never takes the hero frame.

These three are layout fixes in the templates and the engine, outside this PR (the team panel and the closing measurements of E56); they are listed for the owner in the PR and in `docs/launch-status.md`.
