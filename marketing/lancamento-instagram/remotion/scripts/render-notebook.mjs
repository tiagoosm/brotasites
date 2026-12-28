// Renders the Reel "Notebook no escuro" from public/notebook/placa.mp4 (scripts/notebook makes it).
//   node scripts/render-notebook.mjs   -> ../video-notebook.mp4
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const out = "out/notebook";
mkdirSync(out, { recursive: true });
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: "inherit" });

run(
  "npx",
  "remotion",
  "render",
  "BrotaReelNotebook",
  `${out}/bruto.mp4`,
  "--codec=h264",
  "--crf=12",
  "--image-format=jpeg",
  "--jpeg-quality=96",
  "--color-space=bt709",
  "--license-key=free-license",
  "--log=error",
  ...(process.env.CHROME ? [`--browser-executable=${process.env.CHROME}`] : []),
);
// The night noise costs bits: a ceiling keeps the file light enough to upload.
run(
  "ffmpeg",
  ..."-v error -y -i".split(" "),
  `${out}/bruto.mp4`,
  ..."-c:v libx264 -crf 19 -maxrate 16M -bufsize 32M -preset slow -tune grain -pix_fmt yuv420p".split(
    " ",
  ),
  "-af",
  "volume=9dB,alimiter=limit=0.7:level=false",
  ..."-c:a aac -b:a 192k -ar 48000 -movflags +faststart".split(" "),
  "../video-notebook.mp4",
);
