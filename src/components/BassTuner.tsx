"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Mic, MicOff, Volume2 } from "lucide-react";
import {
  TUNING_PRESETS,
  detectPitchYIN,
  findClosestPresetString,
  frequencyToNote,
  type TuningPresetId,
  type TuningString,
} from "@/lib/pitchDetection";

interface TunerReading {
  note: string;
  freq: number;
  cents: number;
  targetLabel?: string;
}

export function BassTuner() {
  const [presetId, setPresetId] = useState<TuningPresetId>("4-std");
  const [listening, setListening] = useState(false);
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playingTone, setPlayingTone] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const bufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const smoothedFreqRef = useRef<number | null>(null);
  const silenceFramesRef = useRef(0);
  const presetIdRef = useRef<TuningPresetId>(presetId);

  // Reference tone audio refs
  const refCtxRef = useRef<AudioContext | null>(null);
  const refStopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    presetIdRef.current = presetId;
  }, [presetId]);

  const stopListening = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    smoothedFreqRef.current = null;
    setListening(false);
    setReading(null);
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
      if (refStopTimerRef.current !== null) window.clearTimeout(refStopTimerRef.current);
      if (refCtxRef.current) void refCtxRef.current.close();
    };
  }, [stopListening]);

  const startListening = async () => {
    setError(null);

    if (
      typeof window !== "undefined" &&
      !window.isSecureContext &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
    ) {
      setError(
        "El navegador requiere HTTPS (o localhost) para usar el micrófono. Abrí la app por HTTPS (por ej. https://bajo.tiagonatale.com)."
      );
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Tu navegador no soporta captura de audio desde el micrófono.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") await ctx.resume();

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 8192; // Large buffer for accurate B0 (30.87 Hz) and E1 (41.2 Hz)
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      bufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      smoothedFreqRef.current = null;
      silenceFramesRef.current = 0;
      setListening(true);

      const analyze = () => {
        if (!analyserRef.current || !audioCtxRef.current || !bufferRef.current) return;
        analyserRef.current.getFloatTimeDomainData(bufferRef.current);

        const detected = detectPitchYIN(bufferRef.current, audioCtxRef.current.sampleRate, {
          minFreq: 25,
          maxFreq: 450,
          threshold: 0.16,
          rmsThreshold: 0.008,
        });

        if (detected && detected.probability > 0.72) {
          silenceFramesRef.current = 0;
          const prev = smoothedFreqRef.current;
          // Smooth jitter when close; jump immediately on new note
          const nextFreq =
            prev !== null && Math.abs(detected.frequency - prev) / prev < 0.06
              ? prev * 0.7 + detected.frequency * 0.3
              : detected.frequency;
          smoothedFreqRef.current = nextFreq;

          const activePreset =
            TUNING_PRESETS.find((p) => p.id === presetIdRef.current) ?? TUNING_PRESETS[0];

          if (activePreset.id === "chromatic") {
            const info = frequencyToNote(nextFreq);
            setReading({
              note: info.fullName,
              freq: nextFreq,
              cents: info.cents,
            });
          } else {
            const match = findClosestPresetString(nextFreq, activePreset.strings);
            const info = frequencyToNote(nextFreq);
            setReading({
              note: info.fullName,
              freq: nextFreq,
              cents: match.cents,
              targetLabel: `${match.string.label} (${match.string.freq.toFixed(1)} Hz)`,
            });
          }
        } else {
          silenceFramesRef.current += 1;
          if (silenceFramesRef.current > 28) {
            smoothedFreqRef.current = null;
            setReading(null);
          }
        }

        rafRef.current = window.requestAnimationFrame(analyze);
      };

      rafRef.current = window.requestAnimationFrame(analyze);
    } catch (err) {
      const domErr = err as DOMException | undefined;
      if (domErr?.name === "NotAllowedError" || domErr?.name === "PermissionDeniedError") {
        setError(
          "Permiso de micrófono denegado. Habilitá el acceso al micrófono en la barra de direcciones del navegador y volvé a intentar."
        );
      } else if (domErr?.name === "NotFoundError") {
        setError("No se encontró ningún micrófono o interfaz de audio conectada.");
      } else {
        setError("No se pudo iniciar el micrófono. Verificá los permisos de audio.");
      }
      stopListening();
    }
  };

  /**
   * Plays a warm synthesized bass reference tone (fundamental + gentle 2nd & 3rd harmonics
   * so low B0/E1 remain audible even on small laptop/phone speakers).
   */
  const playReferenceTone = (str: TuningString) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!refCtxRef.current) {
      refCtxRef.current = new AudioCtx();
    }
    const ctx = refCtxRef.current;
    if (ctx.state === "suspended") void ctx.resume();

    if (refStopTimerRef.current !== null) {
      window.clearTimeout(refStopTimerRef.current);
    }

    const now = ctx.currentTime;
    const duration = 2.0;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(900, str.freq * 6), now);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Fundamental + 2nd + 3rd harmonic for clarity on small speakers
    const harmonics: Array<[number, number]> = [
      [1, 0.7],
      [2, 0.45],
      [3, 0.2],
    ];
    for (const [mult, vol] of harmonics) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = mult === 1 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(str.freq * mult, now);
      g.gain.setValueAtTime(vol, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }

    setPlayingTone(str.note);
    refStopTimerRef.current = window.setTimeout(() => {
      setPlayingTone(null);
    }, duration * 1000);
  };

  const activePreset = TUNING_PRESETS.find((p) => p.id === presetId) ?? TUNING_PRESETS[0];
  const isInTune = reading !== null && Math.abs(reading.cents) <= 4;
  const needlePercent = reading !== null ? ((reading.cents + 50) / 100) * 100 : 50;

  return (
    <div className="space-y-3.5">
      {/* Preset selector */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {TUNING_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => setPresetId(preset.id)}
            className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
              presetId === preset.id
                ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                : "border border-[#262e42] bg-[#0d1018] text-slate-400 hover:text-slate-200"
            }`}
          >
            {preset.shortName}
          </button>
        ))}
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Tuner Display */}
      <div
        className={`rounded-2xl border p-4 text-center transition-colors ${
          isInTune
            ? "border-emerald-500/50 bg-emerald-500/10"
            : "border-[#232a3d] bg-[#0d1018]"
        }`}
      >
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
          <span>{activePreset.name}</span>
          <span className="font-mono">
            {reading ? `${reading.freq.toFixed(1)} Hz` : "— Hz"}
          </span>
        </div>

        <div
          className={`my-1 font-mono text-5xl font-extrabold tracking-tight transition-colors ${
            isInTune
              ? "text-emerald-400"
              : reading
                ? "text-amber-300"
                : "text-slate-600"
          }`}
        >
          {reading ? reading.note : "--"}
        </div>

        <div className="mb-3 min-h-[18px] text-xs font-medium">
          {reading ? (
            isInTune ? (
              <span className="text-emerald-400">Afinado ✓ ({reading.cents > 0 ? `+${reading.cents}` : reading.cents} cents)</span>
            ) : reading.cents < 0 ? (
              <span className="text-amber-300">
                Grave ♭ ({reading.cents} cents) · Subir tensión
              </span>
            ) : (
              <span className="text-rose-300">
                Agudo ♯ (+{reading.cents} cents) · Aflojar tensión
              </span>
            )
          ) : (
            <span className="text-slate-500">
              {listening
                ? "Tocá una cuerda al aire..."
                : "Activá el micrófono o tocá un tono de referencia"}
            </span>
          )}
        </div>

        {reading?.targetLabel && (
          <p className="mb-2 text-[11px] text-slate-400">Objetivo: {reading.targetLabel}</p>
        )}

        {/* Cents Gauge (-50 to +50) */}
        <div className="relative mx-auto mb-1.5 h-3 w-full overflow-hidden rounded-full bg-[#1a2235]">
          {/* Center green sweet spot (±4 cents) */}
          <div
            className="absolute top-0 bottom-0 bg-emerald-500/35"
            style={{ left: "46%", width: "8%" }}
          />
          {/* Center tick */}
          <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-slate-400/70" />
          {/* Moving needle */}
          {reading && (
            <div
              className={`absolute top-0 bottom-0 w-2 -translate-x-1/2 rounded-full transition-all duration-75 ${
                isInTune
                  ? "bg-emerald-400 shadow-lg shadow-emerald-400/60"
                  : "bg-amber-400 shadow-md shadow-amber-400/50"
              }`}
              style={{ left: `${needlePercent}%` }}
            />
          )}
        </div>
        <div className="flex justify-between font-mono text-[10px] text-slate-500">
          <span>-50 ♭</span>
          <span>0</span>
          <span>+50 ♯</span>
        </div>
      </div>

      {/* Start/Stop Mic Button */}
      <button
        type="button"
        onClick={listening ? stopListening : () => void startListening()}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
          listening
            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
            : "bg-amber-500 text-slate-950 hover:bg-amber-400"
        }`}
      >
        {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        {listening ? "Detener micrófono" : "Activar micrófono (YIN 8192)"}
      </button>

      {/* Reference Tone Buttons per String */}
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <Volume2 className="h-3.5 w-3.5 text-sky-400" />
          Tonos de referencia (afinar de oído)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {activePreset.strings.map((str) => (
            <button
              key={`${activePreset.id}-${str.note}`}
              type="button"
              onClick={() => playReferenceTone(str)}
              className={`flex-1 min-w-[64px] rounded-xl border px-2 py-2 text-center transition ${
                playingTone === str.note
                  ? "border-sky-400 bg-sky-500/20 text-sky-200"
                  : "border-[#262e42] bg-[#0d1018] text-slate-200 hover:border-amber-500/40 hover:text-amber-300"
              }`}
            >
              <div className="font-mono text-xs font-bold">{str.note}</div>
              <div className="text-[10px] text-slate-500">{str.freq.toFixed(1)} Hz</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
