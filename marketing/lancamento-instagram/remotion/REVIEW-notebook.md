# Review: BrotaReelNotebook ("Notebook no escuro")

Output: `../video-notebook.mp4`, H.264 + AAC, 1080x1920, 30 fps, 34 s. Source: `src/notebook/` and `scripts/notebook/`. Prompt: `PROMPT-notebook.md`.

The filmed plate (`public/notebook/placa.mp4`) is not in Git. To make it again:

1. `node scripts/notebook/gravar-site.cjs <site folder> <frames folder>`: 1020 frames of the site, with the clock of its animations set by hand.
2. `python cena.py <scene folder> 1 32` in a Python 3.11 environment with `bpy==4.5.18`, `numpy<2` and `opencv-python-headless==4.11.0.86` (tools only, not project dependencies). It renders the room once per tile of the screen. `RAPIDO=1` lights the whole screen in one file, for look tests.
3. `python compor.py <scene folder> <frames folder> public/notebook/placa.mp4`: puts the site on the screen, on the table and in the light of the room, through the camera (`CHAVES`), and writes `src/notebook/camera.json`, which moves the text.
4. `node scripts/render-notebook.mjs` (set `CHROME` if Remotion cannot download a browser).

If the camera of `cena.py` changes, update the four corners in `src/notebook/plano.ts`.

- **Known limits:** the mix was checked with meters, not by ear. There is no hand on the trackpad: a synthetic one would not convince.
