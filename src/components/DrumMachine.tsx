"use client";

import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Square, Trash2, Volume2 } from "lucide-react";

type TrackKey = "kick" | "snare" | "hihatClosed" | "hihatOpen";

interface DrumPattern {
  id: string;
  name: string;
  steps: number; // 16 for 4/4, 12 for 3/4 waltz
  swing: number; // 0 = straight, 0.16..0.28 = shuffle/swing
  tracks: Record<TrackKey, number[]>;
}

const DRUM_PATTERNS: DrumPattern[] = [
  {
    id: "rock",
    name: "Rock básico",
    steps: 16,
    swing: 0,
    tracks: {
      kick:        [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
      snare:       [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hihatClosed: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0],
      hihatOpen:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    },
  },
  {
    id: "funk",
    name: "Funk / Groove",
    steps: 16,
    swing: 0.05,
    tracks: {
      kick:        [1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      snare:       [0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0],
      hihatClosed: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
      hihatOpen:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    },
  },
  {
    id: "pop",
    name: "Pop",
    steps: 16,
    swing: 0,
    tracks: {
      kick:        [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
      snare:       [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hihatClosed: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      hihatOpen:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
  },
  {
    id: "blues",
    name: "Blues / Shuffle",
    steps: 16,
    swing: 0.24,
    tracks: {
      kick:        [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      snare:       [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hihatClosed: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      hihatOpen:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
  },
  {
    id: "jazz",
    name: "Jazz / Swing",
    steps: 16,
    swing: 0.26,
    tracks: {
      kick:        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
      snare:       [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      hihatClosed: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hihatOpen:   [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    },
  },
  {
    id: "reggae",
    name: "Reggae (One Drop)",
    steps: 16,
    swing: 0.14,
    tracks: {
      kick:        [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      snare:       [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      hihatClosed: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      hihatOpen:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
  },
  {
    id: "waltz",
    name: "Vals (3/4)",
    steps: 12,
    swing: 0,
    tracks: {
      kick:        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      snare:       [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      hihatClosed: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      hihatOpen:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
  },
];

const TRACK_META: Array<{ key: TrackKey; label: string; activeClass: string }> = [
  { key: "hihatOpen", label: "HH Abierto", activeClass: "bg-sky-400 text-slate-950" },
  { key: "hihatClosed", label: "HH Cerrado", activeClass: "bg-cyan-400 text-slate-950" },
  { key: "snare", label: "Redoblante", activeClass: "bg-rose-400 text-slate-950" },
  { key: "kick", label: "Bombo", activeClass: "bg-amber-400 text-slate-950" },
];

function cloneTracks(tracks: Record<TrackKey, number[]>): Record<TrackKey, number[]> {
  return {
    kick: [...tracks.kick],
    snare: [...tracks.snare],
    hihatClosed: [...tracks.hihatClosed],
    hihatOpen: [...tracks.hihatOpen],
  };
}

interface DrumMachineProps {
  bpm: number;
  onBpmChange: (bpm: number) => void;
  exerciseBpm?: number | null;
}

export function DrumMachine({ bpm, onBpmChange, exerciseBpm }: DrumMachineProps) {
  const [patternId, setPatternId] = useState<string>("rock");
  const [grid, setGrid] = useState<Record<TrackKey, number[]>>(() =>
    cloneTracks(DRUM_PATTERNS[0].tracks)
  );
  const [volume, setVolume] = useState<number>(0.8);
  const [running, setRunning] = useState(false);
  const [activeStep, setActiveStep] = useState<number>(-1);

  const activePattern = DRUM_PATTERNS.find((p) => p.id === patternId) ?? DRUM_PATTERNS[0];

  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);
  const timerRef = useRef<number | null>(null);
  const visualTimeoutsRef = useRef<number[]>([]);
  const nextNoteTimeRef = useRef(0);
  const stepIndexRef = useRef(0);

  // Refs synced with live state for scheduler
  const bpmRef = useRef(bpm);
  const volumeRef = useRef(volume);
  const gridRef = useRef(grid);
  const patternRef = useRef(activePattern);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    patternRef.current = activePattern;
    if (stepIndexRef.current >= activePattern.steps) {
      stepIndexRef.current = 0;
    }
  }, [activePattern]);

  const clearVisualTimeouts = () => {
    for (const id of visualTimeoutsRef.current) window.clearTimeout(id);
    visualTimeoutsRef.current = [];
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      clearVisualTimeouts();
      if (audioCtxRef.current) void audioCtxRef.current.close();
    };
  }, []);

  const ensureNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
    if (noiseBufferRef.current && noiseBufferRef.current.sampleRate === ctx.sampleRate) {
      return noiseBufferRef.current;
    }
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBufferRef.current = buffer;
    return buffer;
  };

  const triggerKick = (ctx: AudioContext, time: number, vol: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.11);

    gain.gain.setValueAtTime(Math.max(0.001, 0.9 * vol), time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.25);
  };

  const triggerSnare = (ctx: AudioContext, time: number, vol: number) => {
    // Filtered noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1800, time);
    filter.Q.setValueAtTime(0.7, time);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(Math.max(0.001, 0.55 * vol), time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(time);
    noise.stop(time + 0.17);

    // Tonal body
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, time);
    osc.frequency.exponentialRampToValueAtTime(110, time + 0.08);
    oGain.gain.setValueAtTime(Math.max(0.001, 0.4 * vol), time);
    oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.12);
  };

  const triggerHiHat = (ctx: AudioContext, time: number, vol: number, open: boolean) => {
    const noise = ctx.createBufferSource();
    noise.buffer = ensureNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(open ? 6500 : 7500, time);

    const gain = ctx.createGain();
    const decay = open ? 0.28 : 0.045;
    gain.gain.setValueAtTime(Math.max(0.001, (open ? 0.34 : 0.26) * vol), time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(time);
    noise.stop(time + decay + 0.02);
  };

  const scheduleStep = (ctx: AudioContext, step: number, time: number) => {
    const g = gridRef.current;
    const vol = volumeRef.current;
    const swing = patternRef.current.swing;
    const sixteenth = 60 / bpmRef.current / 4;

    // Apply swing to off-beat eighth/sixteenth positions (odd eighth = step % 4 === 2)
    const swingOffset = swing > 0 && step % 4 === 2 ? sixteenth * swing * 2 : 0;
    const hitTime = time + swingOffset;

    if (g.kick[step]) triggerKick(ctx, hitTime, vol);
    if (g.snare[step]) triggerSnare(ctx, hitTime, vol);
    if (g.hihatClosed[step]) triggerHiHat(ctx, hitTime, vol, false);
    if (g.hihatOpen[step]) triggerHiHat(ctx, hitTime, vol, true);

    const delayMs = Math.max(0, (hitTime - ctx.currentTime) * 1000);
    const tid = window.setTimeout(() => {
      setActiveStep(step);
      visualTimeoutsRef.current = visualTimeoutsRef.current.filter((id) => id !== tid);
    }, delayMs);
    visualTimeoutsRef.current.push(tid);
  };

  const start = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") void ctx.resume();

    stepIndexRef.current = 0;
    nextNoteTimeRef.current = ctx.currentTime + 0.04;
    setRunning(true);

    timerRef.current = window.setInterval(() => {
      if (!audioCtxRef.current) return;
      const now = audioCtxRef.current.currentTime;
      const totalSteps = patternRef.current.steps;
      const stepDuration = 60 / bpmRef.current / 4;

      while (nextNoteTimeRef.current < now + 0.12) {
        scheduleStep(audioCtxRef.current, stepIndexRef.current, nextNoteTimeRef.current);
        nextNoteTimeRef.current += stepDuration;
        stepIndexRef.current = (stepIndexRef.current + 1) % totalSteps;
      }
    }, 25);
  };

  const stop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    clearVisualTimeouts();
    setRunning(false);
    setActiveStep(-1);
  };

  const handleSelectPattern = (id: string) => {
    const found = DRUM_PATTERNS.find((p) => p.id === id);
    if (!found) return;
    setPatternId(found.id);
    setGrid(cloneTracks(found.tracks));
  };

  const toggleCell = (track: TrackKey, step: number) => {
    setGrid((prev) => {
      const next = cloneTracks(prev);
      next[track][step] = next[track][step] ? 0 : 1;
      return next;
    });
  };

  const clearGrid = () => {
    const zeros = () => Array(activePattern.steps).fill(0);
    setGrid({
      kick: zeros(),
      snare: zeros(),
      hihatClosed: zeros(),
      hihatOpen: zeros(),
    });
  };

  return (
    <div className="space-y-3.5">
      {/* Pattern selector + Play/Stop */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={patternId}
          onChange={(e) => handleSelectPattern(e.target.value)}
          aria-label="Seleccionar ritmo de batería"
          className="min-w-0 flex-1 rounded-xl border border-[#262e42] bg-[#0d1018] px-3 py-2 text-xs font-medium text-slate-200 outline-none focus:border-amber-500"
        >
          {DRUM_PATTERNS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={running ? stop : start}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            running
              ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
              : "bg-amber-500 text-slate-950 hover:bg-amber-400"
          }`}
        >
          {running ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? "Detener" : "Iniciar"}
        </button>
      </div>

      {/* BPM & Volume controls */}
      <div className="space-y-2.5 rounded-xl border border-[#20273a] bg-[#0d1018] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onBpmChange(Math.max(40, bpm - 5))}
              className="rounded-lg border border-[#262e42] bg-[#131722] px-2 py-1 text-xs text-slate-300 hover:border-amber-500/40"
            >
              -5
            </button>
            <span className="min-w-[68px] text-center font-mono text-base font-bold text-slate-100">
              {bpm} <span className="text-[11px] font-normal text-slate-500">BPM</span>
            </span>
            <button
              type="button"
              onClick={() => onBpmChange(Math.min(220, bpm + 5))}
              className="rounded-lg border border-[#262e42] bg-[#131722] px-2 py-1 text-xs text-slate-300 hover:border-amber-500/40"
            >
              +5
            </button>
          </div>

          {exerciseBpm && (
            <button
              type="button"
              onClick={() => onBpmChange(Math.max(40, Math.min(220, exerciseBpm)))}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20"
            >
              Usar {exerciseBpm} BPM
            </button>
          )}
        </div>

        <input
          type="range"
          min={40}
          max={220}
          value={Math.max(40, Math.min(220, bpm))}
          onChange={(e) => onBpmChange(Number(e.target.value))}
          className="w-full accent-amber-500"
        />

        <div className="flex items-center gap-2 pt-0.5">
          <Volume2 className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
            aria-label="Volumen de batería"
            className="flex-1 accent-sky-400"
          />
          <span className="w-8 text-right font-mono text-[11px] text-slate-400">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>

      {/* Editable Step Sequencer */}
      <div className="space-y-2 rounded-xl border border-[#20273a] bg-[#0d1018] p-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-400">
            Secuenciador ({activePattern.steps} pasos{activePattern.swing > 0 ? " · Swing" : ""})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setGrid(cloneTracks(activePattern.tracks))}
              title="Restaurar patrón original"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 hover:bg-[#1a2235] hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              Restaurar
            </button>
            <button
              type="button"
              onClick={clearGrid}
              title="Vaciar secuenciador"
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
            >
              <Trash2 className="h-3 w-3" />
              Limpiar
            </button>
          </div>
        </div>

        {/* Beat numbers row */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[300px] space-y-1.5">
            <div className="grid grid-cols-[68px_1fr] items-center gap-1.5">
              <span />
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${activePattern.steps}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: activePattern.steps }).map((_, step) => (
                  <div
                    key={step}
                    className={`text-center font-mono text-[9px] ${
                      running && activeStep === step
                        ? "font-bold text-amber-400"
                        : step % 4 === 0
                          ? "text-slate-400"
                          : "text-slate-600"
                    }`}
                  >
                    {step % 4 === 0 ? step / 4 + 1 : "·"}
                  </div>
                ))}
              </div>
            </div>

            {TRACK_META.map((track) => (
              <div key={track.key} className="grid grid-cols-[68px_1fr] items-center gap-1.5">
                <span className="truncate text-[10px] font-medium text-slate-400">
                  {track.label}
                </span>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${activePattern.steps}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: activePattern.steps }).map((_, step) => {
                    const isOn = Boolean(grid[track.key]?.[step]);
                    const isNow = running && activeStep === step;
                    const isBeatStart = step % 4 === 0;
                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => toggleCell(track.key, step)}
                        aria-label={`${track.label} paso ${step + 1}`}
                        className={`h-6 rounded transition ${
                          isOn
                            ? `${track.activeClass} ${isNow ? "scale-105 ring-2 ring-white/80" : ""}`
                            : isNow
                              ? "bg-amber-500/30 ring-1 ring-amber-400/60"
                              : isBeatStart
                                ? "bg-[#1d2538] hover:bg-[#29344d]"
                                : "bg-[#141926] hover:bg-[#222b40]"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
