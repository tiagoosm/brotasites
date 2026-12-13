# Critique of the end-of-E57 contact sheets (2026-12-13), against 2026-12-11

The same 30 businesses, the same four states and the same simulated mode as `baseline-2026-12-11/` (the end of E56), made with `pnpm --filter @brotasites/jobs contact-sheet --out docs/ai-evals/baseline-2026-12-13` on `main` after E57 PR 5. Manual review of the sheets, read the same way as before: no AI copy, abstract gradient photos. New this time: `logos.jpg`, the hard logo cases (`--logos`). The numbers that go with this critique are in `../e57-comparison-2026-12-13.md`.

## The four checks of 2026-12-10

| Check | 2026-12-11 | 2026-12-13 | Where to look |
| --- | --- | --- | --- |
| No text overlaps a display numeral or an ornament | failed | **passes** | Barbearia do Tonho, "Contraste" (good photo) and "Evolução" (long text): "2009" has its own column beside the paragraph on the computer and sits above it on the phone (PR 5's "Desde <ano>"). |
| With an 80-character name, WhatsApp is on the first screen at 390 × 844 | failed | **passes** | Studio Bella, long text: the compact hero (PR 3) sets the name at a size that fits in two or three lines, and "Chamar no WhatsApp" is on the first screen in every direction, on the phone and on the computer. |
| Long service descriptions never make cards taller than the first screen | passes | **passes** | Long text, every direction: the home shows the first services and "Ver todos os serviços". |
| A weak photo never fills the hero | partly | **passes** | Barbearia do Tonho and Studio Bella, weak photo: every direction now puts it in a small framed print over a brand-colored panel, never edge to edge. |

## What changed for the better

- **The client's color leads.** In the 12 businesses that chose colors, the 3 directions share the exact brand color (Studio Bella's magenta in all three) and differ in personality, type, hero shape and tone of the bands instead of in hue; before, "Contraste" often moved to another hue (Studio Bella's dark green). Businesses that chose no color (Barbearia do Tonho) still get three different hues, as intended.
- **A calmer first screen.** Name, one line and one action; the long promise and the tags moved down the page.
- **Sections have an order you can read:** tones alternate (no two neighbors in the same tone), each section has a small label and more space, services carry their price in a pill, and About carries "Desde <ano>" and the city.
- **The footer** closes every page with the contact, the hours and the site map (PR 4), on the dark tone.
- **Logos** (`logos.jpg`): a logo made on black gets a black header, a light logo gets a dark one, and a logo on a gradient or a photo sits on a plate of its own edge color; the rest keep the site's own header. All 24 directions pass the read check of "Logo com contraste ruim" (`check` in `logos.json`).

## Still open, most important first

1. **A very long name in the phone header.** With an 80-character name the header's brand text wraps to three or four lines on the phone and pushes the menu button down (Studio Bella and Barbearia do Tonho, long text). The hero is fixed; the header still needs a length-aware size or a shortened visible name (the full name stays in the text). Real names that long are rare (the form allows 80).
2. **Font match is not visible in simulated mode.** The simulated `logo_style` answers below the bar, so no sheet shows the heading font that a real logo's letters would pick. It is checked by unit tests (`packages/engine/test/font-match.test.ts`) and will show on real sites.

Neither is a blocker for launch; item 1 is listed for the owner in `docs/launch-status.md`.
