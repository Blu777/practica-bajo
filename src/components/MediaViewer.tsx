"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Headphones,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Music,
  Paperclip,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatBytes, type Attachment } from "@/lib/types";
import { uploadFileWithProgress } from "@/lib/uploadClient";

interface MediaViewerProps {
  itemId: number;
  slug: string;
  attachments: Attachment[];
  largeMode: boolean; // true when there is NO video so PDF/image gets big primary space
  onAttachmentsChange: (attachments: Attachment[]) => void;
}

export function MediaViewer({
  itemId,
  slug,
  attachments,
  largeMode,
  onAttachmentsChange,
}: MediaViewerProps) {
  const visualAttachments = attachments.filter((a) => a.kind === "pdf" || a.kind === "image");
  const audioAttachments = attachments.filter((a) => a.kind === "audio");
  const downloadableAttachments = attachments.filter(
    (a) => a.kind === "tab" || a.kind === "other"
  );

  const [selectedVisualId, setSelectedVisualId] = useState<number | null>(
    visualAttachments[0]?.id ?? null
  );
  const [imageZoom, setImageZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeVisual =
    visualAttachments.find((a) => a.id === selectedVisualId) ?? visualAttachments[0] ?? null;

  const fileUrl = (filename: string, download = false) =>
    `/api/files/${encodeURIComponent(slug)}/${encodeURIComponent(filename)}${
      download ? "?download=1" : ""
    }`;

  const toggleFullscreen = async () => {
    if (!viewerRef.current) return;
    if (!document.fullscreenElement) {
      await viewerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setUploadPercent(0);
    try {
      const arr = Array.from(fileList);
      let latestAttachments = attachments;
      let firstNewVisualId: number | null = null;

      for (let i = 0; i < arr.length; i += 1) {
        const f = arr[i];
        const res = await uploadFileWithProgress(itemId, f, (p) => {
          setUploadPercent(p.percent);
        });
        latestAttachments = res.item.attachments;
        if (
          firstNewVisualId === null &&
          (res.attachment.kind === "pdf" || res.attachment.kind === "image")
        ) {
          firstNewVisualId = res.attachment.id;
        }
      }

      onAttachmentsChange(latestAttachments);
      if (firstNewVisualId !== null) setSelectedVisualId(firstNewVisualId);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Error al subir el archivo");
    } finally {
      setUploading(false);
      setUploadPercent(null);
    }
  };

  const handleDeleteAttachment = async (att: Attachment) => {
    const ok = window.confirm(`¿Eliminar el archivo "${att.original_name}"?`);
    if (!ok) return;
    const res = await fetch(`/api/items/${itemId}/attachments?attachmentId=${att.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      onAttachmentsChange(data.item.attachments);
    }
  };

  return (
    <div className="space-y-4">
      {/* Visual viewer (PDF / Image) */}
      <div
        ref={viewerRef}
        className="overflow-hidden rounded-2xl border border-[#232a3d] bg-[#131722]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232a3d] bg-[#0f131d] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {visualAttachments.length > 0 ? (
              visualAttachments.map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => {
                    setSelectedVisualId(att.id);
                    setImageZoom(100);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    activeVisual?.id === att.id
                      ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                      : "bg-[#171d2c] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {att.kind === "pdf" ? (
                    <FileText className="h-3.5 w-3.5" />
                  ) : (
                    <ImageIcon className="h-3.5 w-3.5" />
                  )}
                  <span className="max-w-[180px] truncate">{att.original_name}</span>
                </button>
              ))
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <Paperclip className="h-3.5 w-3.5" />
                Material visual (PDF / Imágenes)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {activeVisual?.kind === "image" && (
              <>
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.max(50, z - 20))}
                  title="Alejar"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1e2638] hover:text-slate-100"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[40px] text-center font-mono text-[11px] text-slate-400">
                  {imageZoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.min(240, z + 20))}
                  title="Acercar"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1e2638] hover:text-slate-100"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </>
            )}

            {activeVisual && (
              <>
                <a
                  href={fileUrl(activeVisual.filename)}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir en nueva pestaña"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1e2638] hover:text-slate-100"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title="Pantalla completa"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1e2638] hover:text-slate-100"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAttachment(activeVisual)}
                  title="Eliminar este archivo"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1 rounded-lg border border-[#2d3752] bg-[#181f30] px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-amber-500/40 hover:text-amber-300"
            >
              <Plus className="h-3.5 w-3.5" />
              {uploading
                ? uploadPercent !== null
                  ? `Subiendo ${uploadPercent}%`
                  : "Subiendo..."
                : "Subir archivo"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleUploadFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {activeVisual ? (
          activeVisual.kind === "pdf" ? (
            <iframe
              key={activeVisual.id}
              src={`${fileUrl(activeVisual.filename)}#view=FitH`}
              title={activeVisual.original_name}
              className={`w-full bg-slate-950 ${
                largeMode ? "h-[74vh] min-h-[560px]" : "h-[520px]"
              }`}
            />
          ) : (
            <div
              className={`flex items-center justify-center overflow-auto bg-[#0b0e16] p-4 ${
                largeMode ? "min-h-[520px] max-h-[75vh]" : "min-h-[360px] max-h-[520px]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fileUrl(activeVisual.filename)}
                alt={activeVisual.original_name}
                style={{ width: `${imageZoom}%`, maxWidth: imageZoom > 100 ? "none" : "100%" }}
                className="rounded-lg object-contain transition-all"
              />
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <FileText className="mb-2 h-8 w-8 text-slate-600" />
            <p className="text-sm font-medium text-slate-300">
              Todavía no hay PDFs ni imágenes adjuntas
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Podés subir partituras, apuntes en PDF, fotos de ejercicios o diagramas.
            </p>
          </div>
        )}
      </div>

      {/* Audio tracks (backing tracks / drum loops) */}
      {audioAttachments.length > 0 && (
        <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Headphones className="h-4 w-4 text-emerald-400" />
            Audios y pistas de práctica
          </h3>
          <div className="space-y-3">
            {audioAttachments.map((audio) => (
              <AudioTrackRow
                key={audio.id}
                audio={audio}
                src={fileUrl(audio.filename)}
                downloadHref={fileUrl(audio.filename, true)}
                onDelete={() => handleDeleteAttachment(audio)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Tablatures (.gp, .gp5, .gpx) & other downloadable files */}
      {downloadableAttachments.length > 0 && (
        <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Music className="h-4 w-4 text-amber-400" />
            Tablaturas y archivos descargables
          </h3>
          <ul className="space-y-2">
            {downloadableAttachments.map((file) => (
              <li
                key={file.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#20273a] bg-[#0f131d] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-200">
                    {file.original_name}
                  </p>
                  <p className="text-[11px] text-slate-500">{formatBytes(file.size_bytes)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <a
                    href={fileUrl(file.filename, true)}
                    download={file.original_name}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(file)}
                    title="Eliminar archivo"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const AUDIO_SPEEDS = [0.5, 0.75, 0.85, 1, 1.15];

function AudioTrackRow({
  audio,
  src,
  downloadHref,
  onDelete,
}: {
  audio: Attachment;
  src: string;
  downloadHref: string;
  onDelete: () => void;
}) {
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const audioRef = useRef<HTMLAudioElement>(null);

  const changeSpeed = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  return (
    <div className="rounded-xl border border-[#20273a] bg-[#0f131d] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-200">{audio.original_name}</p>
          <p className="text-[11px] text-slate-500">{formatBytes(audio.size_bytes)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-0.5 rounded-md bg-[#161c2b] p-0.5">
            {AUDIO_SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => changeSpeed(s)}
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition ${
                  speed === s
                    ? "bg-amber-500/20 font-semibold text-amber-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setLoop((l) => !l)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
              loop
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-[#1a2133] text-slate-400 hover:text-slate-200"
            }`}
          >
            {loop ? "Bucle ON" : "Bucle OFF"}
          </button>
          <a
            href={downloadHref}
            download={audio.original_name}
            title="Descargar audio"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1e2638] hover:text-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onDelete}
            title="Eliminar audio"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <audio
        ref={audioRef}
        src={src}
        controls
        loop={loop}
        preload="metadata"
        onLoadedMetadata={() => {
          if (audioRef.current) audioRef.current.playbackRate = speed;
        }}
        className="h-9 w-full"
      />
    </div>
  );
}
