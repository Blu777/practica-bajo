"use client";

import { useEffect, useRef, useState } from "react";
import { Drum, Mic, Play, Square, Volume2 } from "lucide-react";
import { BassTuner } from "./BassTuner";
import { DrumMachine } from "./DrumMachine";

type TimeSignature = "4/4" | "3/4" | "6/8";
export type ToolTab = "metronomo" | "bateria" | "afinador";

const BEATS_PER_BAR: Record<TimeSignature, number> = {
  "4/4": 4,
  "3/4": 3,
  "6/8": 6,
};

interface PracticeToolsProps {
  initialTab?: ToolTab;
  exerciseBpm?: number | null;
}

export function PracticeTools({ initialTab = "metronomo", exerciseBpm }: PracticeToolsProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>(initialTab);
  const [sharedBpm, setSharedBpm] = useState<number>(
    exerciseBpm ? Math.max(40, Math.min(220, exerciseBpm)) : 80
  );

  // Metronome state
  const [timeSig, setTimeSig] = useState<TimeSignature>("4/4");
  const [running, setRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState<number>(-1);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const visualTimeoutsRef = useRef<number[]>([]);
  const tapTimesRef = useRef<number[]>([]);
  const nextNoteTimeRef = useRef(0);
  const currentBeatRef = useRef(0);
  const bpmRef = useRef(sharedBpm);
  const timeSigRef = useRef(timeSig);

  useEffect(() => {
    bpmRef.current = sharedBpm;
  }, [sharedBpm]);

  useEffect(() => {
    timeSigRef.current = timeSig;
    currentBeatRef.current = 0;
  }, [timeSig]);

  const clearVisualTimeouts = () => {
    for (const id of visualTimeoutsRef.current) window.clearTimeout(id);
    visualTimeoutsRef.current = [];
  };

  const stopMetronome = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    clearVisualTimeouts();
    setRunning(false);
    setActiveBeat(-1);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      clearVisualTimeouts();
      if (audioCtxRef.current) void audioCtxRef.current.close();
    };
  }, []);

  // Stop metronome if user switches to drum machine or tuner to avoid overlapping audio
  const switchTab = (next: ToolTab) => {
    if (next !== "metronomo" && running) {
      stopMetronome();
    }
    setActiveTab(next);
  };

  const scheduleClick = (ctx: AudioContext, time: number, beatIndex: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const isAccent = beatIndex === 0;
    const isSecondaryAccent = timeSigRef.current === "6/8" && beatIndex === 3;

    osc.type = "triangle";
    osc.frequency.setValueAtTime(isAccent ? 1200 : isSecondaryAccent ? 920 : 740, time);

    gain.gain.setValueAtTime(isAccent ? 0.55 : isSecondaryAccent ? 0.35 : 0.24, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.05);

    const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
    const tid = window.setTimeout(() => {
      setActiveBeat(beatIndex);
      visualTimeoutsRef.current = visualTimeoutsRef.current.filter((id) => id !== tid);
    }, delayMs);
    visualTimeoutsRef.current.push(tid);
  };

  const startMetronome = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") void ctx.resume();

    currentBeatRef.current = 0;
    nextNoteTimeRef.current = ctx.currentTime + 0.04;
    setRunning(true);

    timerRef.current = window.setInterval(() => {
      if (!audioCtxRef.current) return;
      const now = audioCtxRef.current.currentTime;
      const beatsTotal = BEATS_PER_BAR[timeSigRef.current];
      const secondsPerBeat =
        timeSigRef.current === "6/8" ? 60 / bpmRef.current / 2 : 60 / bpmRef.current;

      while (nextNoteTimeRef.current < now + 0.12) {
        scheduleClick(audioCtxRef.current, nextNoteTimeRef.current, currentBeatRef.current);
        nextNoteTimeRef.current += secondsPerBeat;
        currentBeatRef.current = (currentBeatRef.current + 1) % beatsTotal;
      }
    }, 25);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent.slice(-5);
    if (recent.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < recent.length; i += 1) {
        diffs.push(recent[i] - recent[i - 1]);
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const detected = Math.round(60000 / avgMs);
      setSharedBpm(Math.max(40, Math.min(220, detected)));
    }
  };

  const totalDots = BEATS_PER_BAR[timeSig];

  return (
    <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
      {/* Unified Tabs */}
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-[#232a3d] bg-[#0d1018] p-1 text-xs">
        <button
          type="button"
          onClick={() => switchTab("metronomo")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-medium transition ${
            activeTab === "metronomo"
              ? "bg-[#222a3e] text-amber-300"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Volume2 className="h-3.5 w-3.5" />
          Metrónomo
        </button>
        <button
          type="button"
          onClick={() => switchTab("bateria")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-medium transition ${
            activeTab === "bateria"
              ? "bg-[#222a3e] text-amber-300"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Drum className="h-3.5 w-3.5" />
          Batería
        </button>
        <button
          type="button"
          onClick={() => switchTab("afinador")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-medium transition ${
            activeTab === "afinador"
              ? "bg-[#222a3e] text-amber-300"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Mic className="h-3.5 w-3.5" />
          Afinador
        </button>
      </div>

      {/* Tab 1: Metronome */}
      {activeTab === "metronomo" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Pulso compartido</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTapTempo}
                title="Tocá varias veces al pulso para detectar el BPM"
                className="rounded-lg border border-[#262e42] bg-[#0d1018] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-sky-500/40 hover:text-sky-300"
              >
                Tap
              </button>
              {exerciseBpm && (
                <button
                  type="button"
                  onClick={() => setSharedBpm(Math.max(40, Math.min(220, exerciseBpm)))}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/20"
                >
                  Usar {exerciseBpm} BPM
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-2.5 rounded-xl bg-[#0d1018] py-3">
            {Array.from({ length: totalDots }).map((_, idx) => {
              const isLit = running && activeBeat === idx;
              const isFirst = idx === 0;
              return (
                <span
                  key={idx}
                  className={`h-3.5 w-3.5 rounded-full transition-all duration-75 ${
                    isLit
                      ? isFirst
                        ? "scale-125 bg-amber-400 shadow-lg shadow-amber-400/50"
                        : "scale-110 bg-sky-400 shadow-md shadow-sky-400/40"
                      : isFirst
                        ? "bg-amber-500/25 ring-1 ring-amber-500/40"
                        : "bg-[#232b40]"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSharedBpm((b) => Math.max(40, b - 5))}
              className="rounded-lg border border-[#262e42] bg-[#0d1018] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-500/40"
            >
              -5
            </button>
            <div className="flex items-baseline gap-1">
              <span className="font-mono text-2xl font-bold text-slate-100">{sharedBpm}</span>
              <span className="text-xs text-slate-500">BPM</span>
            </div>
            <button
              type="button"
              onClick={() => setSharedBpm((b) => Math.min(220, b + 5))}
              className="rounded-lg border border-[#262e42] bg-[#0d1018] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-500/40"
            >
              +5
            </button>
          </div>

          <input
            type="range"
            min={40}
            max={220}
            value={sharedBpm}
            onChange={(e) => setSharedBpm(Number(e.target.value))}
            className="w-full accent-amber-500"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-[#262e42] bg-[#0d1018] p-1">
              {(["4/4", "3/4", "6/8"] as TimeSignature[]).map((sig) => (
                <button
                  key={sig}
                  type="button"
                  onClick={() => setTimeSig(sig)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-xs font-medium transition ${
                    timeSig === sig
                      ? "bg-[#222a3e] text-amber-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sig}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={running ? stopMetronome : startMetronome}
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
        </div>
      )}

      {/* Tab 2: Drum Machine */}
      {activeTab === "bateria" && (
        <DrumMachine
          bpm={sharedBpm}
          onBpmChange={setSharedBpm}
          exerciseBpm={exerciseBpm}
        />
      )}

      {/* Tab 3: Bass Tuner */}
      {activeTab === "afinador" && <BassTuner />}
    </div>
  );
}
