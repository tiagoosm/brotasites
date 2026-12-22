# Review: BrotaReelPorta ("A porta fechada")

Output: `../video-porta.mp4`, H.264 + AAC, 1080x1920, 30 fps, 38.5 s. Source: `src/porta/`. Prompt: `PROMPT-porta-fechada.md`.

- **Render:** `node scripts/render-porta.mjs` (set `CHROME` to a Chrome Headless Shell if Remotion cannot download one). It renders all frames at 30 fps, renders 16 fast windows again at 240 fps and averages them into motion blur. The Studio preview has no blur.
- **Everything is a function of time** (`src/porta/tempo.ts`), so both frame rates show the same film.
- **Captions:** `scripts/legendas-porta.py` writes `src/porta/legendas.json` from `scripts/voz-porta.raw.json`.
- **Sounds:** `src/porta/sons.ts`, one named track each in the Studio.
- **Example site:** `scripts/gerar-doce-lar.mjs` (needs `apps/jobs` built).
- **Known limits:** the mix was checked with meters and against the voice, not by ear. The Remotion usage event fails here (host blocked) and does not affect the render.
