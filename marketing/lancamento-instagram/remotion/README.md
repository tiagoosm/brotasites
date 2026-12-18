# BrotaReelAcao (Remotion 4.0.550)

Instagram reel, 1080x1920, 30 fps, 32 s, no audio. Composition `BrotaReelAcao` in `src/BrotaReelAcao.tsx`.

Open the Studio: `npx remotion studio` (then http://localhost:3000/BrotaReelAcao).

Render: `npx remotion render BrotaReelAcao ../video-acao.mp4 --codec=h264 --is-production=false --browser-executable=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`

- `--browser-executable` is only needed where remotion.media (Remotion's own browser download) is blocked; drop it elsewhere.
- Captions: edit `scripts/build-captions.mjs`, then `node scripts/build-captions.mjs` rewrites `src/captions/legenda-acao.json` and `../legenda-acao.srt`.
- Review notes, trigger table and proofs per line: `REVIEW-remotion.md`. License: see `../provas.md`.
- Remotion writes full-range `yuvj420p` here; convert to standard `yuv420p` before uploading:
  `ffmpeg -i ../video-acao.mp4 -vf "scale=in_range=pc:out_range=tv,format=yuv420p" -c:v libx264 -crf 18 -preset slow -color_range tv -movflags +faststart -an ../video-acao-tv.mp4`
