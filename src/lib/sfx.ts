// Procedurally synthesised sound effects: no samples, no licensing, deterministic output.
export const sfxNames = ["whoosh", "hit", "pop", "pop2", "pop3", "glitch", "shimmer", "thud", "ding"] as const;
export type SfxName = typeof sfxNames[number];
export const SFX_VERSION = 4;
export const sfxPreviewUrl = (name: SfxName) => `/api/sfx/${name}?v=${SFX_VERSION}`;
/** Effects a user can replace with their own file; pop2/pop3 are pitch variants that follow the "pop" slot. */
export const sfxSlots = ["whoosh", "hit", "thud", "glitch", "shimmer", "pop", "ding"] as const;
export type SfxSlot = typeof sfxSlots[number];
export type SfxEnabled = Record<SfxSlot, boolean>;
export const sfxSlotDescriptions: Record<SfxSlot, string> = {
  whoosh: "画面硬切、淡入淡出、甩镜或缩放时播放。",
  hit: "开场标题出现时播放；关闭开场标题后不播放。",
  thud: "画面使用冲击推进运镜时播放。",
  glitch: "画面使用故障转场时播放。",
  shimmer: "画面使用闪白转场时播放。",
  pop: "画面中的金句大字出现时播放，不跟随底部字幕关键词。",
  ding: "片尾卡出现时播放；关闭片尾卡后不播放。",
};
/** Migrate old category switches; a saved per-sound choice always wins. */
export function resolveSfxEnabled(value: { sfxEnabled?: Partial<SfxEnabled>; sfxTransition?: boolean; sfxOpening?: boolean; sfxEnding?: boolean }) : SfxEnabled {
  const transition = typeof value.sfxTransition === "boolean" ? value.sfxTransition : true;
  const defaults: SfxEnabled = { whoosh: transition, thud: transition, glitch: transition, shimmer: transition, hit: typeof value.sfxOpening === "boolean" ? value.sfxOpening : true, pop: true, ding: typeof value.sfxEnding === "boolean" ? value.sfxEnding : true };
  return Object.fromEntries(sfxSlots.map(slot => [slot, typeof value.sfxEnabled?.[slot] === "boolean" ? value.sfxEnabled[slot] : defaults[slot]])) as SfxEnabled;
}
export const sfxSlotLabels: Record<SfxSlot, string> = { whoosh: "画面切换 / 甩镜 / 缩放", hit: "开场冲击", thud: "冲击运镜", glitch: "故障转场", shimmer: "闪白转场", pop: "大字出场", ding: "片尾" };
export const slotOf = (name: SfxName): SfxSlot => name.startsWith("pop") ? "pop" : name as SfxSlot;
/** Relative loudness so effects sit together after peak normalisation: big impacts loud, accents soft. */
export const sfxBaseGain: Record<SfxName, number> = { whoosh: .8, hit: 1, pop: 1, pop2: 1, pop3: 1, glitch: .6, shimmer: .55, thud: .85, ding: .6 };
const RATE = 44100;

function noise(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; }

function render(name: SfxName): Float32Array {
  if (name === "hit") {
    // Short airy sweep with a soft midrange landing; no sustained sub-bass boom.
    const n = Math.round(RATE * .42), out = new Float32Array(n), rnd = noise(37);
    let low = 0, band = 0, phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, p = Math.min(1, t / .18);
      const cutoff = 700 + 2300 * p;
      const f = 2 * Math.sin(Math.PI * cutoff / RATE);
      low += f * band;
      band += f * (rnd() - low - .8 * band);
      const sweep = t < .18 ? Math.sin(Math.PI * p) ** 1.5 : 0;
      const landing = t - .12;
      phase += 2 * Math.PI * (360 + 260 * Math.exp(-Math.max(0, landing) * 30)) / RATE;
      const tap = landing >= 0 ? Math.sin(phase) * Math.min(1, landing / .003) * Math.exp(-landing * 36) : 0;
      const fade = Math.min(1, Math.max(0, (.42 - t) / .025));
      out[i] = (band * sweep * .5 + tap * .42) * fade;
    }
    return out;
  }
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
  if (name === "glitch") {
    // Sample-and-hold noise bursts with a buzzy square undertone, gated on and off like a broken signal.
    const n = Math.round(RATE * .32), out = new Float32Array(n), rnd = noise(23);
    let hold = 0, left = 0, gate = 1, gateLeft = 0;
    for (let i = 0; i < n; i++) {
      if (left-- <= 0) { hold = Math.round(rnd() * 4) / 4; left = 20 + Math.floor((rnd() + 1) * 60); }
      if (gateLeft-- <= 0) { gate = rnd() > -.25 ? 1 : 0; gateLeft = 300 + Math.floor((rnd() + 1) * 500); }
      const t = i / RATE, buzz = Math.sign(Math.sin(2 * Math.PI * 140 * t)) * .35;
      out[i] = (hold * .8 + buzz) * gate * Math.exp(-t * 7);
    }
    return out;
  }
  if (name === "shimmer") {
    // Rising bright partials with a quick bloom: the "flash" of a white-out cut.
    const n = Math.round(RATE * .55), out = new Float32Array(n), partials = [1200, 1800, 2400, 3200], phases = partials.map(() => 0);
    for (let i = 0; i < n; i++) {
      const t = i / RATE, env = Math.min(1, t / .02) * Math.exp(-t * 5), trem = .8 + .2 * Math.sin(2 * Math.PI * 14 * t);
      let v = 0;
      partials.forEach((p, k) => { phases[k] += 2 * Math.PI * p * (1 + t * .6) / RATE; v += Math.sin(phases[k]) / (k + 1.5); });
      out[i] = v * env * trem * .5;
    }
    return out;
  }
  if (name === "thud") {
    // Shorter, tighter cousin of "hit" for impact camera moves.
    const n = Math.round(RATE * .35), out = new Float32Array(n), rnd = noise(5);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE; phase += 2 * Math.PI * (38 + 40 * Math.exp(-t * 30)) / RATE;
      out[i] = Math.tanh((Math.sin(phase) * Math.exp(-t * 9) + rnd() * Math.exp(-t * 90) * .3) * 1.8) * .95;
    }
    return out;
  }
  if (name === "ding") {
    // Inharmonic bell partials for a friendly end-card chime.
    const n = Math.round(RATE * 1.2), out = new Float32Array(n), partials: [number, number, number][] = [[880, 1, 3], [880 * 2.76, .45, 5], [880 * 5.4, .2, 9]];
    for (let i = 0; i < n; i++) {
      const t = i / RATE; let v = 0;
      for (const [freq, amp, decay] of partials) v += Math.sin(2 * Math.PI * freq * t) * amp * Math.exp(-t * decay);
      out[i] = v * Math.min(1, t / .003) * .6;
    }
    return out;
  }
  // pop family: bright pitched blips for UI-like accents; variants differ in pitch so repeats do not sound identical.
  const pitch = name === "pop2" ? 1.25 : name === "pop3" ? .8 : 1;
  const n = Math.round(RATE * .14), out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE; phase += 2 * Math.PI * pitch * (700 + 900 * Math.min(1, t / .03)) / RATE;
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
