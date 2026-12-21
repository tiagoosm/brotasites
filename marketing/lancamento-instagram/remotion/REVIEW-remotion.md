# Review: BrotaReelAcao

Output: `../video-acao.mp4`, H.264 + AAC, 1080x1920, 30 fps, 32.0 s, with the owner's voice. Re-rendered 2026-12-21 (third version: captions are the transcript of the owner's voice, nothing else changed) with Remotion 4.0.550 and `--license-key=free-license`, then converted to yuv420p (tv range).

## Triggers (every 3 s)

Proof frames are in `out/gatilhos/` (gitignored; rebuild with `npx remotion render BrotaReelAcao out/gatilhos --frames=0,90,180,270,360,450,540,630,720,810,900 --image-format=png --is-production=false`).

| Time | Frame | Effect | Proof frame |
|---|---|---|---|
| 0 s | 0 | Impact zoom: the "5" slams in, "passos" whips in from the right | `element-000.png` |
| 3 s | 90 | Whip cut with horizontal speed lines; the broto starts out of the ground, leaf 1 and "Seu negócio" | `element-090.png` |
| 6 s | 180 | Leaf burst at leaf 2 and a short camera shake | `element-180.png` |
| 9 s | 270 | Leaf burst at leaf 3 as "Páginas" leads | `element-270.png` |
| 12 s | 360 | Leaf wash flash as leaf 4 opens | `element-360.png` |
| 15 s | 450 | The full broto grows in the center, then bursts into leaves as a big "3 direções" slams in | `element-450.png` |
| 18 s | 540 | The 3 Doce Lar directions drop one after another with motion blur and squash; the middle one is picked | `element-540.png` |
| 21 s | 630 | Impact zoom on the phone page (1.6 to 1), then a push and a ring on WhatsApp | `element-630.png` |
| 24 s | 720 | Paper flash, "grátis" lands hard with a shake and a pollen underline, then "Você só paga para publicar." | `element-720.png` |
| 27 s | 810 | Radial speed lines, the logo zooms in and grows its sprout, "Gere seu site agora" lands | `element-810.png` |
| 30 s | 900 | Leaf burst under "link na bio", which punches up (no button) | `element-900.png` |

Each trigger differs from the one before. Full screen flashes: 2 in 32 s (12 s and 24 s), 9 frames each, in brand light tones (no saturated red, no strobe); well under 3 per second (WCAG 2.3.1).

The broto: during the 5 steps one big broto grows out of the ground, opens one leaf per step (alternating sides, with veins and a glow on the newest) and opens the BrotaSites sprout with its pollen bud on step 5. Each step name sits beside its leaf. No screenshots of the platform in the video. Logo at the start (scene 1) and at the end (scene 7).

## Safe areas

Text and labels stay inside x 108 to 972 and y 220 to 1600 (`src/brand/tokens.ts`, `safe`). Checked on the test frames every 1.5 s (`out/frames/`):

- Captions: no plate (Ink letters with a soft Paper halo; the word being said turns Leaf, letters only), last line bottom at y 1580, max 2 lines (`fitTextOnNLines`, max 68 px), width 864.
- Label "Exemplo: negócio fictício. Fotos de teste." (P22) under the Doce Lar images, above the captions. No platform screenshots remain, so the "Ilustração da página do BrotaSites" label is gone.
- Logo top at y 250; step counter at y 236.
- Decorative elements only (stem, leaves, speed lines, flashes) may cross the margins. The stem sits at x 24 to 104, outside the text area.

## Proofs per line (captions, `../legenda-acao.srt`)

The captions are the owner's spoken words, transcribed with Whisper (`scripts/transcribe-voz.mjs`) and split into 26 pages by hand along the pauses (`scripts/build-captions.mjs`, which checks the pages against the transcript word for word). Only the spelling changed: "BrotaSites", "5" and "3" as digits, a full stop instead of "!".

| Time | Line | Proof |
|---|---|---|
| 0.07 to 5.18 s | Você já conhece o BrotaSites, uma plataforma onde você está a apenas 5 passos de ter seu próprio site. | P01, P30 |
| 5.18 to 15.26 s | É muito simples, você preenche o formulário com as informações do seu negócio, a identidade da sua marca, as páginas que desejam, os conteúdos e as formas de contato para os seus clientes. E pronto. | P04, P30 |
| 15.26 to 20.80 s | O BrotaSites gera 3 propostas diferentes de sites, para você escolher aquela que mais combina com o seu negócio. | P02, P30 |
| 20.80 to 25.04 s | E o melhor, seus clientes terão acesso direto ao seu contato apenas a um toque de distância. | P07, P19, P30 |
| 25.04 to 28.14 s | Criar seu site é grátis, você só paga na hora de publicar. | P03, P30 |
| 28.14 to 31.76 s | Acesse agora o link na bio e comece a criar seus sites com o BrotaSites. | P03, P30 |

On-screen text outside the captions: "5 passos" (P01), the 5 step names with their numbers (P04), "3 direções" (P02, P29), the 3 direction names "Do seu jeito", "Um passo além", "Outro caminho" (P22), "WhatsApp a um toque" (P07, P19), "Criar é grátis" and "Você só paga para publicar." (P03), "Gere seu site agora" and "link na bio" (P29). Images: the 3 directions and the phone page of Doce Lar Confeitaria, a fictional test business, from the real directions job (`../provas.md`).

Copy checks (grep over `src/` and the srt): no "!", no em or en dashes, no "etapa", no minutes, no prices, numbers only from proofs (5 passos, 3 direções, 3 propostas). The CTA appears once, at the end, with no button.

## Open problems

1. Remotion's own Chrome Headless Shell cannot be downloaded here (remotion.media blocked). Renders used `--browser-executable` with Playwright's chrome-headless-shell 158. The remotion-render skill advises against this; the prompt allowed it. Re-render on a machine with access to confirm identical output.
2. Motion blur (`HtmlInCanvasMotionBlur`) once failed in `createWebGlCompositor`; fixed with `Config.setChromiumOpenGlRenderer("angle")` in `remotion.config.ts`. Later renders were stable.
3. Pixel format is `yuvj420p` (full range). Instagram accepts it; switch to `--pixel-format=yuv420p` if a player shows washed blacks.
4. Captions come from an imported JSON, so they are not editable in the Studio caption editor; edit `scripts/build-captions.mjs`. The stem, bursts, speed lines and counter are procedural and not keyframe editable in the Studio.
5. `@remotion/transitions` is installed but unused (scene changes are hard cuts on a Track, which suits the action style). Remove it or keep it for later edits.
6. License: closed. Remotion is free for individuals and companies of up to 3 people. The owner confirmed on 2026-12-18 that BrotaSites has up to 3 people (`../provas.md`). Final renders from now on pass `--license-key=free-license`; this video, rendered before the confirmation, stays valid.
7. Audio: the owner's own voice (`public/audio/voz.m4a`), played with `<Audio>` from `@remotion/media`. Adding music in the Instagram app would play over the voice. "as páginas que desejam" is what Whisper heard; the owner chose on 2026-12-21 to keep it as spoken.
8. The impeccable skill's `scripts/context.mjs` does not exist in this install; the skill was applied from its SKILL.md only.
