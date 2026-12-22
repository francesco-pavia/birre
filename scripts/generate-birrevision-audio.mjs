// Generates the Birrevision development catalogue: twelve short, original,
// public-domain-dedicated WAV clips. No licensed music is involved. Replace
// these files with provider clips when a licensed source is configured.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(process.cwd(), "public", "birrevision", "audio");
const SAMPLE_RATE = 22050;
const SECONDS = 12;
const LEAD_IN = 0.25;
const NOTES = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25];

function envelope(t, total) {
  const attack = Math.min(t / 0.05, 1);
  const release = Math.min((total - t) / 0.4, 1);
  return Math.max(0, Math.min(attack, release));
}

function writeWav(path, samples) {
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);
  samples.forEach((sample, index) => {
    buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + index * 2);
  });
  writeFileSync(path, buffer);
}

mkdirSync(OUT, { recursive: true });

for (let song = 1; song <= 12; song += 1) {
  const count = SAMPLE_RATE * SECONDS;
  const samples = new Float32Array(count);
  const pattern = Array.from({ length: 8 }, (_, step) => (song + step * 3) % NOTES.length);
  for (let index = 0; index < count; index += 1) {
    const t = index / SAMPLE_RATE;
    if (t < LEAD_IN) {
      samples[index] = 0.28 * Math.sin(2 * Math.PI * 880 * t) * envelope(t, LEAD_IN);
      continue;
    }
    const beat = (t - LEAD_IN) / 0.5;
    const step = Math.floor(beat) % pattern.length;
    const local = beat - Math.floor(beat);
    const freq = NOTES[pattern[step]] * (song % 3 === 0 ? 1.5 : 1);
    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.6 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.18 +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.08;
    samples[index] = wave * envelope(local, 1) * 0.32;
  }
  writeWav(join(OUT, `brv-${String(song).padStart(2, "0")}.wav`), samples);
}

writeFileSync(
  join(OUT, "LICENSE.txt"),
  [
    "Birrevision development audio",
    "",
    "The twelve WAV files in this folder are original, algorithmically generated",
    "test tones created by scripts/generate-birrevision-audio.mjs and dedicated",
    "to the public domain (CC0 1.0). They are not recordings of real songs and",
    "are used only to exercise synchronized playback in development.",
    "",
    "Replace them with legally licensed clips before playing real Italian songs.",
    "",
  ].join("\n"),
);

console.log(`Generated 12 public-domain Birrevision clips in ${OUT}`);
