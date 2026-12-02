/**
 * Generates the six UI sound effects: a soft neutral tick, a cheerful bell,
 * a coin chime for Birre gains, a soft descending chime for losses, a
 * ratchet tick while the wheel spins and a paper rustle for the Cronache
 * journal. No dependencies and no external
 * audio sources: the output is deterministic, dependency-free PCM WAV that can
 * be committed with the app.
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

function highPass(previousInput, previousOutput, input, cutoff) {
  const alpha = 1 / (1 + (2 * Math.PI * cutoff) / SAMPLE_RATE);
  return alpha * (previousOutput + input - previousInput);
}

function generate(duration, render) {
  const count = Math.ceil(duration * SAMPLE_RATE);
  const samples = new Array(count);
  for (let index = 0; index < count; index += 1) {
    samples[index] = render(index / SAMPLE_RATE);
  }
  let maximum = 0;
  for (const sample of samples) maximum = Math.max(maximum, Math.abs(sample));
  const scale = maximum === 0 ? 1 : 0.85 / maximum;
  return samples.map((sample) => sample * scale);
}

/** Soft neutral UI tick: a brief high, quiet blip with a tiny noise transient. */
function click() {
  let hpInput = 0;
  let hpOutput = 0;
  return generate(0.06, (time) => {
    const body = Math.sin(2 * Math.PI * 880 * time) * Math.exp(-time / 0.012) * 0.4;
    const raw = noise();
    hpOutput = highPass(hpInput, hpOutput, raw, 3200);
    hpInput = raw;
    const tick = hpOutput * Math.exp(-time / 0.004) * 0.22;
    return (body + tick) * Math.min(1, time / 0.001);
  });
}

/** Cheerful bell motif for recaps and the season insignia. */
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

/** Bright two-note coin chime played when earned Birre appear. */
function coin() {
  const notes = [
    { at: 0, frequency: 1318 },
    { at: 0.08, frequency: 1760 },
  ];
  const partials = [
    { ratio: 1, amplitude: 0.7, decay: 0.19 },
    { ratio: 2.4, amplitude: 0.18, decay: 0.11 },
  ];
  return generate(0.42, (time) => {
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
    return sample * Math.min(1, time / 0.001);
  });
}

/** Softer falling chime for Birre losses: two low, gently decaying notes. */
function loss() {
  const notes = [
    { at: 0, frequency: 659 },
    { at: 0.1, frequency: 494 },
  ];
  return generate(0.36, (time) => {
    let sample = 0;
    for (const note of notes) {
      const local = time - note.at;
      if (local < 0) continue;
      sample +=
        Math.sin(2 * Math.PI * note.frequency * local) *
        Math.exp(-local / 0.14) *
        0.55 +
        Math.sin(2 * Math.PI * note.frequency * 2.01 * local) * Math.exp(-local / 0.08) * 0.12;
    }
    return sample * Math.min(1, time / 0.002);
  });
}

/** Short wooden ratchet tick, repeated with a slowing rhythm during a spin. */
function spin() {
  let hpInput = 0;
  let hpOutput = 0;
  return generate(0.09, (time) => {
    const raw = noise();
    hpOutput = highPass(hpInput, hpOutput, raw, 2400);
    hpInput = raw;
    const scratch = hpOutput * Math.exp(-time / 0.014) * 0.28;
    const body = Math.sin(2 * Math.PI * 520 * time) * Math.exp(-time / 0.02) * 0.18;
    return (body + scratch) * Math.min(1, time / 0.001);
  });
}

/** Short paper rustle with a soft book-close thud for the Cronache journal. */
function journal() {
  let hpInput = 0;
  let hpOutput = 0;
  return generate(0.34, (time) => {
    const raw = noise();
    hpOutput = highPass(hpInput, hpOutput, raw, 1800);
    hpInput = raw;
    const rustle = hpOutput * Math.exp(-time / 0.11) * 0.26;
    const thud =
      Math.sin(2 * Math.PI * 190 * time) * Math.exp(-time / 0.045) * 0.3 +
      Math.sin(2 * Math.PI * 130 * time) * Math.exp(-time / 0.07) * 0.16;
    const flutter = Math.sin(2 * Math.PI * 13 * time) * 0.55 + 0.45;
    return (rustle * flutter + thud) * Math.min(1, time / 0.002);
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
writeWav("achievement", achievement());
writeWav("coin", coin());
writeWav("loss", loss());
writeWav("spin", spin());
writeWav("journal", journal());
