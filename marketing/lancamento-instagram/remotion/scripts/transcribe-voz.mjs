// Transcribes the owner's voice (public/audio/voz.m4a) with Whisper on the CPU and writes the
// raw word captions to scripts/voz-captions.raw.json. scripts/build-captions.mjs turns them
// into the captions of BrotaReelAcao. Run: node scripts/transcribe-voz.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  downloadWhisperModel,
  installWhisperCpp,
  toCaptions,
  transcribe,
} from "@remotion/install-whisper-cpp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const whisperDir = join(root, ".whisper");
const model = "medium";
const version = "1.5.5";


await installWhisperCpp({ to: whisperDir, version });
await downloadWhisperModel({ model, folder: whisperDir });

// Whisper reads 16 kHz mono WAV.
const wav = join(whisperDir, "voz-16k.wav");
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(root, "public/audio/voz.m4a"), "-ar", "16000", "-ac", "1", wav]);

const output = await transcribe({
  inputPath: wav,
  whisperPath: whisperDir,
  whisperCppVersion: version,
  model,
  language: "pt",
  tokenLevelTimestamps: true,
});
const { captions } = toCaptions({ whisperCppOutput: output });
writeFileSync(join(root, "scripts/voz-captions.raw.json"), JSON.stringify(captions, null, 2) + "\n");
console.log(captions.map((c) => c.text).join(""));
