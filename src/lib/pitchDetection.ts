export interface TuningString {
  label: string;
  note: string;
  freq: number;
}

export type TuningPresetId = "4-std" | "5-std" | "drop-d" | "chromatic";

export interface TuningPreset {
  id: TuningPresetId;
  name: string;
  shortName: string;
  strings: TuningString[];
}

export const TUNING_PRESETS: TuningPreset[] = [
  {
    id: "4-std",
    name: "Estándar 4 cuerdas (E-A-D-G)",
    shortName: "4 cuerdas",
    strings: [
      { label: "4ª (E)", note: "E1", freq: 41.2 },
      { label: "3ª (A)", note: "A1", freq: 55.0 },
      { label: "2ª (D)", note: "D2", freq: 73.42 },
      { label: "1ª (G)", note: "G2", freq: 98.0 },
    ],
  },
  {
    id: "5-std",
    name: "Estándar 5 cuerdas (B-E-A-D-G)",
    shortName: "5 cuerdas",
    strings: [
      { label: "5ª (B)", note: "B0", freq: 30.87 },
      { label: "4ª (E)", note: "E1", freq: 41.2 },
      { label: "3ª (A)", note: "A1", freq: 55.0 },
      { label: "2ª (D)", note: "D2", freq: 73.42 },
      { label: "1ª (G)", note: "G2", freq: 98.0 },
    ],
  },
  {
    id: "drop-d",
    name: "Drop D (D-A-D-G)",
    shortName: "Drop D",
    strings: [
      { label: "4ª (D)", note: "D1", freq: 36.71 },
      { label: "3ª (A)", note: "A1", freq: 55.0 },
      { label: "2ª (D)", note: "D2", freq: 73.42 },
      { label: "1ª (G)", note: "G2", freq: 98.0 },
    ],
  },
  {
    id: "chromatic",
    name: "Cromático libre",
    shortName: "Cromático",
    strings: [
      { label: "B0", note: "B0", freq: 30.87 },
      { label: "E1", note: "E1", freq: 41.2 },
      { label: "A1", note: "A1", freq: 55.0 },
      { label: "D2", note: "D2", freq: 73.42 },
      { label: "G2", note: "G2", freq: 98.0 },
    ],
  },
];

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export interface DetectedNote {
  noteName: string;
  octave: number;
  fullName: string;
  midi: number;
  targetFreq: number;
  cents: number;
}

export function frequencyToNote(freq: number): DetectedNote {
  const midiFloat = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(midiFloat);
  const targetFreq = 440 * Math.pow(2, (midi - 69) / 12);
  const cents = Math.round(1200 * Math.log2(freq / targetFreq));
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const noteName = NOTE_NAMES[noteIndex];

  return {
    noteName,
    octave,
    fullName: `${noteName}${octave}`,
    midi,
    targetFreq,
    cents: Math.max(-50, Math.min(50, cents)),
  };
}

export function findClosestPresetString(
  freq: number,
  strings: TuningString[]
): { string: TuningString; cents: number } {
  let best = strings[0];
  let bestAbsCents = Infinity;
  let bestCents = 0;

  for (const s of strings) {
    const cents = Math.round(1200 * Math.log2(freq / s.freq));
    const abs = Math.abs(cents);
    if (abs < bestAbsCents) {
      bestAbsCents = abs;
      bestCents = cents;
      best = s;
    }
  }

  return {
    string: best,
    cents: Math.max(-50, Math.min(50, bestCents)),
  };
}

/**
 * YIN pitch detection tuned for electric bass (25 Hz – 450 Hz).
 * Requires an 8192-sample buffer at 44.1/48 kHz for rock-solid B0 (30.87 Hz) and E1 (41.2 Hz).
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  options?: { minFreq?: number; maxFreq?: number; threshold?: number; rmsThreshold?: number }
): { frequency: number; probability: number; rms: number } | null {
  const minFreq = options?.minFreq ?? 25;
  const maxFreq = options?.maxFreq ?? 450;
  const threshold = options?.threshold ?? 0.16;
  const rmsThreshold = options?.rmsThreshold ?? 0.008;

  // 1. RMS gate
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < rmsThreshold) return null;

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau) return null;

  // 2. Difference function d(tau)
  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau += 1) {
    let sum = 0;
    for (let j = 0; j < halfLen; j += 1) {
      const delta = buffer[j] - buffer[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 3. Cumulative mean normalized difference function d'(tau)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau += 1) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // 4. Absolute threshold search within [minTau, maxTau]
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau += 1) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau += 1;
      }
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate === -1) return null;

  // 5. Parabolic interpolation for sub-sample accuracy
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  if (frequency < minFreq || frequency > maxFreq) return null;

  const probability = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  return { frequency, probability, rms };
}
