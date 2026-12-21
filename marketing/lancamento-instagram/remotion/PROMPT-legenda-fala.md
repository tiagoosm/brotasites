# Prompt: captions that follow the spoken voice (BrotaReelAcao)

Use these skills, in this order, with the Skill tool, before the step they cover:
`remotion-best-practices`, then `remotion-captions` (transcribe and display), then
`remotion-studio` at the end.

## Input

The owner sent `WhatsApp_Video_2026-12-21_at_09.13.12.mp4`. It is our `video-acao.mp4`
(the same picture, 1080x1920, 30 fps, 32 s) with a spoken voice track (AAC, 44.1 kHz, stereo).

## Task

Change the captions so that they say exactly what the voice says, word for word, timed to the
voice. Change nothing else.

1. Extract the voice track from the owner's video to `public/audio/voz.m4a`. Copy it as it is,
   without re-encoding.
2. Transcribe it in pt-BR with word timestamps. There is no GPU in this container, so use
   `@remotion/install-whisper-cpp` (Whisper on the CPU, the Remotion package for Node.js)
   instead of `@remotion/whisper-webgpu`. Pin the same Remotion version as the project (4.0.550).
   The model comes from huggingface.co, so that host must be allowed.
3. Turn the result into `Caption[]` (`toCaptions`) and save it to `src/captions/legenda-acao.json`.
   Fix only spellings that Whisper cannot know: the brand is "BrotaSites", and a number is
   written as a digit when the old caption wrote it that way ("5 passos", "3 direções").
   Do not rewrite, shorten or "improve" anything that was said.
4. Split the pages along the pauses in the voice, the same way the old captions were split:
   at most one sentence per page, and short enough to fit two lines.
5. Write `../legenda-acao.srt` from the same captions (one cue per page).
6. Add the voice to the composition with `<Audio>` so that it plays in the Studio and in the
   render. This is the only change outside the captions.
7. Keep everything else as it is: scenes, timing, effects, colors, the look of the captions
   (no plate, a green letter on the active word), the 32 s length.

## Checks

- `npm run lint` passes.
- Read the transcript against the old captions. If the voice says something that is not in
  `../provas.md`, keep it in the caption (it is what was said) and flag it to the owner. Do not
  change it on your own.
- Render `BrotaReelAcao` with `--license-key=free-license`, then convert to yuv420p, keeping
  the audio (AAC). Look at a contact sheet of frames to see that the captions still fit the
  safe area.
- Update `../provas.md` (where the caption text comes from) and `REVIEW-remotion.md` (audio:
  the owner's own voice; captions transcribed from it).
- Commit, push to `claude/nifty-dijkstra-70n1gg`, send the video to the owner and open the Studio.
