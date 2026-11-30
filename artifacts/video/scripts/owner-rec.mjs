// Owner session recorder: full-desktop video (ffmpeg gdigrab) plus system audio (WASAPI loopback), started together.
// Stops when artifacts/video/raw/<name>.stop exists. Usage: node artifacts/video/scripts/owner-rec.mjs <name>
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { RAW, sleep, startCapture } from "./rec.mjs";

const name = process.argv[2];
const PY = process.env.LOOPBACK_PY;
const stopFile = `${RAW}/${name}.stop`;
const audio = spawn(PY, ["-I", "artifacts/video/scripts/loopback.py", `${RAW}/${name}.wav`, "900"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => audio.stdout.once("data", r));
const cap = startCapture(name);
cap.mark("audio_and_video_started");
console.log("RECORDING");
while (!existsSync(stopFile)) await sleep(250);
writeFileSync(`${RAW}/${name}.wav.stop`, "");
await new Promise((r) => audio.on("close", r));
await cap.stop();
console.log("SAVED", name);
