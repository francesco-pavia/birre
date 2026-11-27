/**
 * Generates the five short sound effects used by the centralized sound manager.
 * No dependencies and no external audio sources: the output is deterministic,
 * dependency-free PCM WAV that can be committed with the app.
 *
 * Run: node scripts/generate-sounds.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SAMPLE_RATE = 22_050;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sounds");

let seed = 0x5eed1234;
function noise() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 0xffffffff) * 2 - 1;
}

function lowPass(previous, input, cutoff) {
  const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / SAMPLE_RATE);
  return previous + alpha * (input - previous);
}

function highPass(previousInput, previousOutput, input, cutoff) {
  const alpha = 1 / (1 + (2 * Math.PI * cutoff) / SAMPLE_RATE);
  return alpha * (previousOutput + input - previousInput);
}

function tone(frequency, time) {
  return Math.sin(2 * Math.PI * frequency * time);
}

function normalize(samples, peak = 0.85) {
  let maximum = 0;
  for (const sample of samples) maximum = Math.max(maximum, Math.abs(sample));
  if (maximum === 0) return samples;
  const scale = peak / maximum;
  return samples.map((sample) => sample * scale);
}

function generate(duration, render) {
  const count = Math.ceil(duration * SAMPLE_RATE);
  const samples = new Array(count);
  for (let index = 0; index < count; index += 1) {
    samples[index] = render(index / SAMPLE_RATE);
  }
  return normalize(samples);
}

/** Short wooden tap: a low thump with a dry, filtered knock on top. */
function click() {
  let lp = 0;
  let hpInput = 0;
  let hpOutput = 0;
  return generate(0.09, (time) => {
    const attack = Math.min(1, time / 0.0015);
    const body = tone(185, time) * Math.exp(-time / 0.022) * 0.55;
    lp = lowPass(lp, noise(), 1900);
    hpOutput = highPass(hpInput, hpOutput, lp, 260);
    hpInput = lp;
    const knock = hpOutput * Math.exp(-time / 0.012) * 0.85;
    const tick = noise() * Math.exp(-time / 0.0035) * 0.12;
    return (body + knock + tick) * attack;
  });
}

/** Pleasant beer-glass clink: high, inharmonic partials with a fast decay. */
function confirm() {
  let hpInput = 0;
  let hpOutput = 0;
  const partials = [
    { frequency: 2280, amplitude: 0.55, decay: 0.17 },
    { frequency: 3460, amplitude: 0.3, decay: 0.12 },
    { frequency: 4710, amplitude: 0.16, decay: 0.085 },
  ];
  return generate(0.32, (time) => {
    let sample = 0;
    for (const partial of partials) {
      sample +=
        tone(partial.frequency, time) *
        Math.exp(-time / partial.decay) *
        partial.amplitude;
    }
    const transient = noise();
    hpOutput = highPass(hpInput, hpOutput, transient, 2400);
    hpInput = transient;
    sample += hpOutput * Math.exp(-time / 0.007) * 0.22;
    return sample * Math.min(1, time / 0.001);
  });
}

/** Subtle pour: soft filtered flow with a few rising bubbles. */
function navigate() {
  const duration = 0.36;
  const bubbles = [
    { at: 0.025, from: 480, to: 760 },
    { at: 0.085, from: 620, to: 940 },
    { at: 0.145, from: 520, to: 830 },
    { at: 0.22, from: 700, to: 1080 },
    { at: 0.29, from: 560, to: 880 },
  ];
  let lp = 0;
  let hpInput = 0;
  let hpOutput = 0;
  return generate(duration, (time) => {
    lp = lowPass(lp, noise(), 1150);
    hpOutput = highPass(hpInput, hpOutput, lp, 180);
    hpInput = lp;
    const envelope = Math.pow(Math.sin((Math.PI * time) / duration), 1.4);
    let sample = hpOutput * envelope * 1.5;
    for (const bubble of bubbles) {
      const local = time - bubble.at;
      if (local < 0 || local > 0.07) continue;
      const frequency = bubble.from + ((bubble.to - bubble.from) * local) / 0.07;
      sample += Math.sin(2 * Math.PI * frequency * local) * Math.exp(-local / 0.019) * 0.22;
    }
    return sample;
  });
}

/** Cheerful bell motif: three bright notes with a short decay. */
function achievement() {
  const notes = [
    { at: 0, frequency: 784 },
    { at: 0.14, frequency: 988 },
    { at: 0.28, frequency: 1175 },
  ];
  const partials = [
    { ratio: 1, amplitude: 0.55, decay: 0.24 },
    { ratio: 2.01, amplitude: 0.22, decay: 0.16 },
    { ratio: 3.03, amplitude: 0.1, decay: 0.1 },
  ];
  return generate(0.75, (time) => {
    let sample = 0;
    for (const note of notes) {
      const local = time - note.at;
      if (local < 0) continue;
      for (const partial of partials) {
        sample +=
          Math.sin(2 * Math.PI * note.frequency * partial.ratio * local) *
          Math.exp(-local / partial.decay) *
          partial.amplitude;
      }
    }
    return sample * Math.min(1, time / 0.002);
  });
}

/** Soft, low-pitched wooden knock for errors. */
function error() {
  let lp = 0;
  return generate(0.22, (time) => {
    const body = tone(132, time) * Math.exp(-time / 0.055) * 0.65;
    lp = lowPass(lp, noise(), 520);
    const thump = lp * Math.exp(-time / 0.028) * 0.5;
    const ring = tone(96, time) * Math.exp(-time / 0.09) * 0.18;
    return (body + thump + ring) * Math.min(1, time / 0.002);
  });
}

function writeWav(name, samples) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write("WAVE", 8);
  bytes.write("fmt ", 12);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); // PCM
  bytes.writeUInt16LE(1, 22); // mono
  bytes.writeUInt32LE(SAMPLE_RATE, 24);
  bytes.writeUInt32LE(SAMPLE_RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    bytes.writeInt16LE(Math.round(clamped * 32767), 44 + index * 2);
  });
  writeFileSync(join(OUT_DIR, `${name}.wav`), bytes);
  console.log(`${name}.wav: ${samples.length} samples`);
}

mkdirSync(OUT_DIR, { recursive: true });
writeWav("click", click());
writeWav("confirm", confirm());
writeWav("navigate", navigate());
writeWav("achievement", achievement());
writeWav("error", error());
