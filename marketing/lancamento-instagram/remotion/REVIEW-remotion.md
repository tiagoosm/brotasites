# Review: BrotaReelAcao

Output: `../video-acao.mp4`, H.264, 1080x1920, 30 fps, 32.0 s, video stream only (no audio). Rendered 2026-12-18 with Remotion 4.0.550, `--is-production=false`, no `--license-key`.

## Triggers (every 3 s)

Proof frames are in `out/gatilhos/` (gitignored; rebuild with `npx remotion render BrotaReelAcao out/gatilhos --frames=0,90,180,270,360,450,540,630,720,810,900 --image-format=png --is-production=false`).

| Time | Frame | Effect | Proof frame |
|---|---|---|---|
| 0 s | 0 | Impact zoom: the "5" slams in, "passos" whips in from the right | `element-000.png` |
| 3 s | 90 | Whip cut with motion blur trail and horizontal speed lines, step 1 card | `element-090.png` |
| 6 s | 180 | Leaf burst and a short camera shake | `element-180.png` |
| 9 s | 270 | "Passo N de 5" counter spins 360 degrees and scales up | `element-270.png` |
| 12 s | 360 | Leaf wash flash and a reframe of the step 4 card (x1.14, -3 degrees) | `element-360.png` |
| 15 s | 450 | The full broto grows in the center, then bursts into leaves as the choice screen slams in | `element-450.png` |
| 18 s | 540 | The 3 direction cards drop one after another with motion blur and squash | `element-540.png` |
| 21 s | 630 | Impact zoom on the phone page (1.6 to 1), then a push and a ring on WhatsApp | `element-630.png` |
| 24 s | 720 | Paper flash, "grátis" lands hard with a shake and a pollen underline | `element-720.png` |
| 27 s | 810 | Radial speed lines, the logo zooms in and grows its sprout | `element-810.png` |
| 30 s | 900 | Leaf burst out of the "Criar meu site" button, plus the press | `element-900.png` |

Each trigger differs from the one before. Full screen flashes: 2 in 32 s (12 s and 24 s), 9 frames each, in brand light tones (no saturated red, no strobe); well under 3 per second (WCAG 2.3.1).

The broto and the stem: the stem climbs on the left during the 5 steps, one leaf per step, and opens with a pollen bud on step 5. Logo at the start (scene 1) and at the end (scene 7).

## Safe areas

Text and labels stay inside x 108 to 972 and y 220 to 1600 (`src/brand/tokens.ts`, `safe`). Checked on the test frames every 1.5 s (`out/frames/`):

- Captions: plate bottom edge at y 1580, max 2 lines (`fitTextOnNLines`, max 66 px), width 864.
- Labels "Ilustração da página do BrotaSites" (P21) and "Exemplo: negócio fictício. Fotos de teste." (P22) between y 975 and 1268, above the captions.
- Logo top at y 250; step counter at y 236.
- Decorative elements only (stem, leaves, speed lines, flashes) may cross the margins. The stem sits at x 24 to 104, outside the text area.

## Proofs per line (captions, `../legenda-acao.srt`)

| Time | Line | Proof |
|---|---|---|
| 0.25 to 2.9 s | 5 passos e seu site pronto. | P01 |
| 3.0 to 5.3 s | Você responde um passo por tela. | P11 |
| 5.4 to 14.9 s | Marca e sensação. / Páginas. / Conteúdo. / Contato. | P04 |
| 15.0 to 17.9 s | Depois, escolhe entre 3 visuais. | P02 |
| 18.0 to 20.95 s | As cores que você escolheu / ficam exatas nas 3. | P06 |
| 21.0 to 23.95 s | No celular, seu cliente chama / no WhatsApp com um toque. | P07, P19 |
| 24.0 to 26.95 s | Criar é grátis. / Você só paga para publicar. | P03 |
| 27.0 to 31.8 s | Crie o seu grátis. / Link na bio. | P03 |

On-screen text outside the captions: "5 passos" (P01), "Passo N de 5" (P01, P11), "Escolha" image and the 3 direction names "Do seu jeito", "Um passo além", "Outro caminho" (P02, P22), "WhatsApp a um toque" (P07, P19), "Criar é grátis" (P03), the "Criar meu site" button image (P21). Images are the real screenshots from `../project/assets/img`, no edits.

Copy checks (grep over `src/` and the srt): no "!", no em or en dashes, no "etapa", no minutes, no prices, numbers only from proofs (5 passos, 3 visuais). The CTA appears once, at the end.

## Open problems

1. Remotion's own Chrome Headless Shell cannot be downloaded here (remotion.media blocked). Renders used `--browser-executable` with Playwright's chrome-headless-shell 158. The remotion-render skill advises against this; the prompt allowed it. Re-render on a machine with access to confirm identical output.
2. Motion blur (`HtmlInCanvasMotionBlur`) once failed in `createWebGlCompositor`; fixed with `Config.setChromiumOpenGlRenderer("angle")` in `remotion.config.ts`. Later renders were stable.
3. Pixel format is `yuvj420p` (full range). Instagram accepts it; switch to `--pixel-format=yuv420p` if a player shows washed blacks.
4. Captions come from an imported JSON, so they are not editable in the Studio caption editor; edit `scripts/build-captions.mjs`. The stem, bursts, speed lines and counter are procedural and not keyframe editable in the Studio.
5. `@remotion/transitions` is installed but unused (scene changes are hard cuts on a Track, which suits the action style). Remove it or keep it for later edits.
6. License: closed. Remotion is free for individuals and companies of up to 3 people. The owner confirmed on 2026-12-18 that BrotaSites has up to 3 people (`../provas.md`). Final renders from now on pass `--license-key=free-license`; this video, rendered before the confirmation, stays valid.
7. Audio: none. The owner picks a sound in the Instagram app.
8. The impeccable skill's `scripts/context.mjs` does not exist in this install; the skill was applied from its SKILL.md only.
