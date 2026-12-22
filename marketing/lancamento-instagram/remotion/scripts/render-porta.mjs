// Renders the Reel "A porta fechada" with real shutter blur on the fast moves.
//   node scripts/render-porta.mjs            -> ../video-porta.mp4
// 1. every frame at 30 fps; 2. the fast windows again at 240 fps, averaged 5 of every 8 frames
// (a 225° shutter); 3. the mix from the composition, mastered; 4. one H.264 file.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const out = "out/porta";
const fps = 30;
const total = 1155;
// Seconds where something crosses more than about 80 px per frame.
const fast = [
  [2.2, 2.93],
  [5.2, 6.0],
  [6.8, 7.5],
  [8.6, 9.3],
  [12.6, 13.0],
  [15.97, 17.6],
  [17.84, 18.3],
  [19.83, 20.43],
  [22.4, 22.9],
  [23.0, 24.4],
  [27.0, 28.75],
  [28.77, 29.27],
  [30.04, 30.64],
  [31.93, 33.27],
  [34.0, 34.7],
  [36.2, 36.97],
];
// ONLY=16,23 renders again just the windows that start in those seconds.
const only = process.env.ONLY?.split(",").map(Number);
const browser = process.env.CHROME
  ? [`--browser-executable=${process.env.CHROME}`]
  : [];
const remotion = (...args) =>
  execFileSync(
    "npx",
    [
      "remotion",
      "render",
      ...args,
      "--license-key=free-license",
      ...browser,
      "--log=error",
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
const ffmpeg = (...args) =>
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
const stills = [
  "--sequence",
  "--image-format=jpeg",
  "--jpeg-quality=96",
  "--muted",
];
const pad = (n) => String(n).padStart(4, "0");
const sorted = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".jpeg") || f.endsWith(".jpg"))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

const steps = new Set(process.argv.slice(2));
const run = (name) => steps.size === 0 || steps.has(name);

if (run("frames")) {
  rmSync(`${out}/base`, { recursive: true, force: true });
  remotion("BrotaReelPorta", `${out}/base`, ...stills);
}
if (run("blur")) {
  for (const [a, b] of fast) {
    if (only && !only.includes(Math.floor(a))) continue;
    const first = Math.round(a * fps);
    const last = Math.round(b * fps);
    const dir = `${out}/fast/${first}`;
    rmSync(dir, { recursive: true, force: true });
    remotion(
      "BrotaReelPorta240",
      dir,
      ...stills,
      `--frames=${first * 8}-${last * 8 + 7}`,
    );
    mkdirSync(`${dir}/seq`);
    sorted(dir).forEach((f, i) =>
      copyFileSync(join(dir, f), `${dir}/seq/${pad(i)}.jpg`),
    );
    mkdirSync(`${dir}/avg`);
    ffmpeg(
      "-framerate",
      "240",
      "-i",
      `${dir}/seq/%04d.jpg`,
      "-vf",
      "select='lt(mod(n,8),5)',format=gbrp16le,tmix=frames=5,select='eq(mod(n,5),4)'",
      "-fps_mode",
      "passthrough",
      "-pix_fmt",
      "yuvj444p",
      "-q:v",
      "1",
      "-start_number",
      String(first),
      `${dir}/avg/%04d.jpg`,
    );
    rmSync(`${dir}/seq`, { recursive: true });
  }
}
if (run("audio")) {
  remotion("BrotaReelPorta", `${out}/mix.wav`, "--codec=wav");
}
if (run("join")) {
  mkdirSync(`${out}/final`, { recursive: true });
  sorted(`${out}/base`).forEach((f, i) =>
    copyFileSync(join(`${out}/base`, f), `${out}/final/${pad(i)}.jpg`),
  );
  for (const [a] of fast) {
    const dir = `${out}/fast/${Math.round(a * fps)}/avg`;
    for (const f of readdirSync(dir))
      if (parseInt(f, 10) < total)
        copyFileSync(join(dir, f), `${out}/final/${f}`);
  }
  ffmpeg(
    "-framerate",
    String(fps),
    "-i",
    `${out}/final/%04d.jpg`,
    "-i",
    `${out}/mix.wav`,
    "-vf",
    "scale=in_range=pc:out_range=tv,format=yuv420p",
    "-c:v",
    "libx264",
    "-crf",
    "17",
    "-preset",
    "slow",
    "-color_range",
    "tv",
    "-af",
    "volume=-1.8dB,alimiter=limit=0.79:attack=4:release=60:level=false",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-movflags",
    "+faststart",
    "-frames:v",
    String(total),
    "../video-porta.mp4",
  );
}
