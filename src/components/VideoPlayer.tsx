"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  BookmarkPlus,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import {
  extractYouTubeId,
  formatTimecode,
  type Attachment,
  type TimestampMarker,
} from "@/lib/types";

const SPEEDS = [0.5, 0.65, 0.75, 0.85, 1, 1.25];

export interface VideoPlayerHandle {
  seekTo: (seconds: number) => void;
  getCurrentTime: () => number;
}

interface VideoPlayerProps {
  itemId: number;
  slug: string;
  videoAttachments: Attachment[];
  youtubeUrl: string | null;
  timestamps: TimestampMarker[];
  onTimestampsChange: (timestamps: TimestampMarker[]) => void;
}

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  function VideoPlayer(
    { itemId, slug, videoAttachments, youtubeUrl, timestamps, onTimestampsChange },
    ref
  ) {
    const youtubeId = extractYouTubeId(youtubeUrl);
    const hasLocal = videoAttachments.length > 0;
    const [sourceMode, setSourceMode] = useState<"local" | "youtube">(
      hasLocal ? "local" : "youtube"
    );
    const [selectedVideoIndex, setSelectedVideoIndex] = useState(0);

    const videoRef = useRef<HTMLVideoElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [playbackRate, setPlaybackRate] = useState(1);

    // Loop A-B state
    const [loopA, setLoopA] = useState<number | null>(null);
    const [loopB, setLoopB] = useState<number | null>(null);
    const [loopActive, setLoopActive] = useState(false);

    // YouTube seek start time
    const [ytStart, setYtStart] = useState<number>(0);

    // New timestamp form
    const [tsLabel, setTsLabel] = useState("");
    const [savingTs, setSavingTs] = useState(false);

    const activeLocalVideo = videoAttachments[selectedVideoIndex] ?? videoAttachments[0] ?? null;
    const localSrc = activeLocalVideo
      ? `/api/files/${encodeURIComponent(slug)}/${encodeURIComponent(activeLocalVideo.filename)}`
      : null;

    // Keep sourceMode & selectedVideoIndex in sync when attachments/YouTube change
    useEffect(() => {
      if (sourceMode === "local" && !hasLocal && youtubeId) {
        setSourceMode("youtube");
      } else if (sourceMode === "youtube" && !youtubeId && hasLocal) {
        setSourceMode("local");
      }
    }, [sourceMode, hasLocal, youtubeId]);

    useEffect(() => {
      if (selectedVideoIndex >= videoAttachments.length && videoAttachments.length > 0) {
        setSelectedVideoIndex(0);
      }
    }, [selectedVideoIndex, videoAttachments.length]);

    const seekTo = useCallback(
      (seconds: number) => {
        const safe = Math.max(0, seconds);
        if (sourceMode === "local" && videoRef.current) {
          const maxT = videoRef.current.duration || safe;
          videoRef.current.currentTime = Math.min(safe, maxT);
          setCurrentTime(videoRef.current.currentTime);
        } else if (sourceMode === "youtube") {
          setYtStart(Math.floor(safe));
        }
      },
      [sourceMode]
    );

    const getCurrentTime = useCallback(() => {
      if (sourceMode === "local" && videoRef.current) {
        return videoRef.current.currentTime || 0;
      }
      return currentTime;
    }, [sourceMode, currentTime]);

    useImperativeHandle(
      ref,
      () => ({
        seekTo,
        getCurrentTime,
      }),
      [seekTo, getCurrentTime]
    );

    const togglePlay = useCallback(() => {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        void v.play();
      } else {
        v.pause();
      }
    }, []);

    const jumpBy = useCallback(
      (delta: number) => {
        const v = videoRef.current;
        if (!v) return;
        const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
        v.currentTime = next;
        setCurrentTime(next);
      },
      []
    );

    const markA = useCallback(() => {
      const t = videoRef.current?.currentTime ?? 0;
      setLoopA(t);
      if (loopB !== null && t >= loopB) {
        setLoopB(null);
        setLoopActive(false);
      }
    }, [loopB]);

    const markB = useCallback(() => {
      const t = videoRef.current?.currentTime ?? 0;
      if (loopA === null) {
        setLoopA(0);
        setLoopB(t);
        setLoopActive(t > 0.2);
      } else if (t > loopA + 0.2) {
        setLoopB(t);
        setLoopActive(true);
      } else if (loopA - t > 0.2) {
        // If user marked B earlier than A, swap them cleanly
        setLoopB(loopA);
        setLoopA(t);
        setLoopActive(true);
      }
    }, [loopA]);

    const toggleLoop = useCallback(() => {
      if (loopA !== null && loopB !== null && loopB > loopA) {
        setLoopActive((prev) => !prev);
      }
    }, [loopA, loopB]);

    const clearLoop = () => {
      setLoopA(null);
      setLoopB(null);
      setLoopActive(false);
    };

    const handleSpeedChange = (speed: number) => {
      setPlaybackRate(speed);
      if (videoRef.current) {
        videoRef.current.playbackRate = speed;
      }
    };

    // Frame-accurate Loop A-B check while playing
    useEffect(() => {
      if (!loopActive || loopA === null || loopB === null || !isPlaying) return;
      let rafId = 0;
      const tick = () => {
        const v = videoRef.current;
        if (v && v.currentTime >= loopB) {
          v.currentTime = loopA;
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    }, [loopActive, loopA, loopB, isPlaying]);

    // Sync metadata, time display, and fallback Loop A-B check
    useEffect(() => {
      const v = videoRef.current;
      if (!v) return;
      const onTimeUpdate = () => {
        setCurrentTime(v.currentTime);
        if (loopActive && loopA !== null && loopB !== null && v.currentTime >= loopB) {
          v.currentTime = loopA;
        }
      };
      const onLoadedMeta = () => {
        setDuration(v.duration || 0);
        v.playbackRate = playbackRate;
      };
      const onPlay = () => setIsPlaying(true);
      const onPause = () => setIsPlaying(false);

      v.addEventListener("timeupdate", onTimeUpdate);
      v.addEventListener("loadedmetadata", onLoadedMeta);
      v.addEventListener("play", onPlay);
      v.addEventListener("pause", onPause);
      return () => {
        v.removeEventListener("timeupdate", onTimeUpdate);
        v.removeEventListener("loadedmetadata", onLoadedMeta);
        v.removeEventListener("play", onPlay);
        v.removeEventListener("pause", onPause);
      };
    }, [loopActive, loopA, loopB, playbackRate, localSrc]);

    // Global keyboard shortcuts (outside inputs)
    useEffect(() => {
      if (sourceMode !== "local") return;
      const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;

        if (e.code === "Space") {
          e.preventDefault();
          togglePlay();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          jumpBy(-5);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          jumpBy(5);
        } else if (e.key === "a" || e.key === "A") {
          e.preventDefault();
          markA();
        } else if (e.key === "b" || e.key === "B") {
          e.preventDefault();
          markB();
        } else if (e.key === "l" || e.key === "L") {
          e.preventDefault();
          toggleLoop();
        }
      };

      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [sourceMode, togglePlay, jumpBy, markA, markB, toggleLoop]);

    const handleAddTimestamp = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!tsLabel.trim()) return;
      setSavingTs(true);
      try {
        const seconds = Math.floor(getCurrentTime());
        const res = await fetch(`/api/items/${itemId}/timestamps`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ seconds, label: tsLabel.trim() }),
        });
        if (res.ok) {
          const data = await res.json();
          onTimestampsChange(data.item.timestamps);
          setTsLabel("");
        }
      } finally {
        setSavingTs(false);
      }
    };

    const handleDeleteTimestamp = async (timestampId: number) => {
      const res = await fetch(
        `/api/items/${itemId}/timestamps?timestampId=${timestampId}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = await res.json();
        onTimestampsChange(data.item.timestamps);
      }
    };

    return (
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-[#232a3d] bg-[#131722]">
          {/* Source switcher when both local video and YouTube exist */}
          {hasLocal && youtubeId && (
            <div className="flex items-center gap-2 border-b border-[#232a3d] bg-[#0f131d] px-4 py-2 text-xs">
              <button
                type="button"
                onClick={() => setSourceMode("local")}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  sourceMode === "local"
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Video local
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("youtube")}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  sourceMode === "youtube"
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                YouTube
              </button>
            </div>
          )}

          {sourceMode === "local" && localSrc ? (
            <>
              {videoAttachments.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-[#232a3d] bg-[#0f131d] px-4 py-2">
                  {videoAttachments.map((att, idx) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setSelectedVideoIndex(idx)}
                      className={`rounded-lg px-2.5 py-1 text-xs transition ${
                        idx === selectedVideoIndex
                          ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                          : "bg-[#171d2c] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {att.original_name}
                    </button>
                  ))}
                </div>
              )}

              <div className="relative bg-black">
                <video
                  ref={videoRef}
                  src={localSrc}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full bg-black"
                />
              </div>

              {/* Study controls bar */}
              <div className="space-y-3 border-t border-[#232a3d] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Playback & ±5s */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => jumpBy(-5)}
                      title="Retroceder 5 segundos (←)"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#283148] bg-[#181e2d] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/40 hover:text-amber-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      -5s
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      title="Reproducir / Pausar (Espacio)"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {isPlaying ? "Pausar" : "Reproducir"}
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpBy(5)}
                      title="Adelantar 5 segundos (→)"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#283148] bg-[#181e2d] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/40 hover:text-amber-300"
                    >
                      +5s
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Speed selector */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-1 text-[11px] text-slate-500">Velocidad:</span>
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleSpeedChange(s)}
                        className={`rounded-md px-2 py-1 font-mono text-[11px] transition ${
                          playbackRate === s
                            ? "bg-amber-500/20 font-semibold text-amber-300 ring-1 ring-amber-500/40"
                            : "bg-[#181e2d] text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Loop A-B controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#232a3d] bg-[#0f131d] px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-300">Loop A–B:</span>
                    <button
                      type="button"
                      onClick={markA}
                      title="Marcar inicio A (tecla A)"
                      className="rounded-lg border border-[#2d3752] bg-[#181f30] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-300"
                    >
                      A: {loopA !== null ? formatTimecode(loopA) : "Marcar"}
                    </button>
                    <button
                      type="button"
                      onClick={markB}
                      title="Marcar fin B (tecla B)"
                      className="rounded-lg border border-[#2d3752] bg-[#181f30] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-500/50 hover:text-amber-300"
                    >
                      B: {loopB !== null ? formatTimecode(loopB) : "Marcar"}
                    </button>
                    <button
                      type="button"
                      onClick={toggleLoop}
                      disabled={loopA === null || loopB === null}
                      title="Activar / desactivar bucle (tecla L)"
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                        loopActive
                          ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                          : "border border-[#2d3752] bg-[#181f30] text-slate-300 hover:text-slate-100"
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" />
                      {loopActive ? "Loop activo" : "Activar loop"}
                    </button>
                    {(loopA !== null || loopB !== null) && (
                      <button
                        type="button"
                        onClick={clearLoop}
                        title="Limpiar loop"
                        className="rounded-lg p-1 text-slate-400 hover:bg-[#1e2638] hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <span className="font-mono text-[11px] text-slate-500">
                    {formatTimecode(currentTime)} / {formatTimecode(duration)}
                  </span>
                </div>

                {/* Keyboard shortcuts hint */}
                <p className="text-[11px] text-slate-500">
                  Atajos: <kbd className="rounded bg-[#1d2436] px-1.5 py-0.5 text-slate-300">Espacio</kbd>{" "}
                  Play/Pausa · <kbd className="rounded bg-[#1d2436] px-1.5 py-0.5 text-slate-300">←/→</kbd>{" "}
                  ±5s · <kbd className="rounded bg-[#1d2436] px-1.5 py-0.5 text-slate-300">A</kbd> /{" "}
                  <kbd className="rounded bg-[#1d2436] px-1.5 py-0.5 text-slate-300">B</kbd> Loop ·{" "}
                  <kbd className="rounded bg-[#1d2436] px-1.5 py-0.5 text-slate-300">L</kbd> Toggle loop
                </p>
              </div>
            </>
          ) : youtubeId ? (
            <div className="bg-black">
              <iframe
                key={`${youtubeId}-${ytStart}`}
                src={`https://www.youtube.com/embed/${youtubeId}?start=${ytStart}&rel=0`}
                title="Video de YouTube"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full"
              />
            </div>
          ) : null}
        </div>

        {/* Clickable Timestamps Section */}
        <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">
              Marcadores de tiempo (Timestamps)
            </h3>
            <span className="text-xs text-slate-500">{timestamps.length} guardados</span>
          </div>

          <form onSubmit={handleAddTimestamp} className="mb-3 flex flex-col gap-2 sm:flex-row">
            <div className="flex items-center gap-2 rounded-xl border border-[#262e42] bg-[#0d1018] px-3 py-2 font-mono text-xs text-amber-300">
              {formatTimecode(currentTime)}
            </div>
            <input
              type="text"
              value={tsLabel}
              onChange={(e) => setTsLabel(e.target.value)}
              placeholder="Ej: Variación rítmica en el compás 4..."
              className="flex-1 rounded-xl border border-[#262e42] bg-[#0d1018] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={savingTs || !tsLabel.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Guardar
            </button>
          </form>

          {timestamps.length === 0 ? (
            <p className="text-xs text-slate-500">
              Pausá o reproducí el video y guardá los momentos clave para saltar al instante.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {timestamps.map((ts) => (
                <li
                  key={ts.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#20273a] bg-[#0f131d] px-3 py-2 transition hover:border-amber-500/35"
                >
                  <button
                    type="button"
                    onClick={() => seekTo(ts.seconds)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="shrink-0 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                      {formatTimecode(ts.seconds)}
                    </span>
                    <span className="truncate text-xs text-slate-200">{ts.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTimestamp(ts.id)}
                    title="Eliminar marcador"
                    className="rounded p-1 text-slate-500 transition hover:bg-[#1e2638] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }
);
