// Procedurally synthesised sound effects: no samples, no licensing, deterministic output.
export const sfxNames = ["whoosh", "hit", "pop"] as const;
export type SfxName = typeof sfxNames[number];
const RATE = 44100;

function noise(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; }

function render(name: SfxName): Float32Array {
  if (name === "whoosh") {
    // Band-limited noise whose filter sweeps up then down, with a swelling envelope.
    const n = Math.round(RATE * .5), out = new Float32Array(n), rnd = noise(11);
    let low = 0, band = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, cutoff = 300 + 5200 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 2;
      const f = 2 * Math.sin(Math.PI * cutoff / RATE);
      const x = rnd(); low += f * band; const high = x - low - .5 * band; band += f * high;
      out[i] = band * Math.sin(Math.PI * t) ** 1.6 * .9;
    }
    return out;
  }
  if (name === "hit") {
    // Sub-bass drop plus a short noise transient: a cinematic "boom".
    const n = Math.round(RATE * .8), out = new Float32Array(n), rnd = noise(7);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, freq = 42 + 70 * Math.exp(-t * 18);
      phase += 2 * Math.PI * freq / RATE;
      const body = Math.sin(phase) * Math.exp(-t * 4.2), click = rnd() * Math.exp(-t * 60) * .5;
      out[i] = Math.tanh((body + click) * 1.6) * .95;
    }
    return out;
  }
  // pop: bright pitched blip for UI-like accents.
  const n = Math.round(RATE * .14), out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE; phase += 2 * Math.PI * (700 + 900 * Math.min(1, t / .03)) / RATE;
    out[i] = Math.sin(phase) * Math.min(1, t / .004) * Math.exp(-t * 32) * .7;
  }
  return out;
}

export function sfxWav(name: SfxName): Buffer {
  const samples = render(name);
  // Peak-normalise so every effect sits at the same headroom regardless of synthesis gain.
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  for (let i = 0; i < samples.length; i++) samples[i] *= .85 / peak;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + data.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24); header.writeUInt32LE(RATE * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write("data", 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
