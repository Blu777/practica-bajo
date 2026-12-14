"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Music,
  RotateCw,
  Upload,
  X,
} from "lucide-react";
import {
  ITEM_STATUS_LABELS,
  ITEM_TYPE_LABELS,
  SUGGESTED_TAGS,
  formatBytes,
  type ItemStatus,
  type ItemType,
  type StudyItem,
} from "@/lib/types";
import { startStagedFileUpload, type StagedUploadResult } from "@/lib/uploadClient";

interface UploadEntry {
  localId: string;
  file: File;
  status: "uploading" | "done" | "error";
  percent: number;
  loaded: number;
  total: number;
  staged?: StagedUploadResult;
  error?: string;
}

interface ItemFormModalProps {
  open: boolean;
  editingItem: StudyItem | null;
  onClose: () => void;
  onSaved: (item: StudyItem) => void;
}

function titleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  return withoutExt.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

export function ItemFormModal({ open, editingItem, onClose, onSaved }: ItemFormModalProps) {
  const [title, setTitle] = useState(editingItem?.title ?? "");
  const [type, setType] = useState<ItemType>(editingItem?.type ?? "ejercicio");
  const [status, setStatus] = useState<ItemStatus>(editingItem?.status ?? "por_ver");
  const [tags, setTags] = useState<string[]>(editingItem?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [bpmCurrent, setBpmCurrent] = useState(
    editingItem?.bpm_current ? String(editingItem.bpm_current) : ""
  );
  const [bpmTarget, setBpmTarget] = useState(
    editingItem?.bpm_target ? String(editingItem.bpm_target) : ""
  );
  const [youtubeUrl, setYoutubeUrl] = useState(editingItem?.youtube_url ?? "");
  const [notes, setNotes] = useState(editingItem?.notes ?? "");
  const [uploads, setUploads] = useState<UploadEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortersRef = useRef<Map<string, () => void>>(new Map());
  const promisesRef = useRef<Map<string, Promise<StagedUploadResult | null>>>(new Map());
  const savedSuccessfullyRef = useRef(false);
  const uploadsRef = useRef<UploadEntry[]>([]);

  useEffect(() => {
    uploadsRef.current = uploads;
  }, [uploads]);

  // Cleanup staged files if modal unmounts without saving
  useEffect(() => {
    const aborters = abortersRef.current;
    return () => {
      if (savedSuccessfullyRef.current) return;
      for (const abortFn of aborters.values()) {
        abortFn();
      }
      aborters.clear();
      for (const u of uploadsRef.current) {
        if (u.staged?.stagedId) {
          void fetch(
            `/api/uploads/staged?stagedId=${encodeURIComponent(u.staged.stagedId)}`,
            { method: "DELETE", keepalive: true }
          );
        }
      }
    };
  }, []);

  if (!open) return null;

  const beginUploadForEntry = (localId: string, file: File) => {
    const { promise, abort } = startStagedFileUpload(file, (prog) => {
      setUploads((prev) =>
        prev.map((u) =>
          u.localId === localId
            ? { ...u, percent: prog.percent, loaded: prog.loaded, total: prog.total }
            : u
        )
      );
    });

    abortersRef.current.set(localId, abort);

    const tracked = promise
      .then((staged) => {
        abortersRef.current.delete(localId);
        setUploads((prev) =>
          prev.map((u) =>
            u.localId === localId
              ? { ...u, status: "done", percent: 100, loaded: file.size, staged, error: undefined }
              : u
          )
        );
        return staged;
      })
      .catch((err) => {
        abortersRef.current.delete(localId);
        if (err instanceof Error && err.message === "ABORTED") {
          return null;
        }
        const msg = err instanceof Error ? err.message : "Error al subir el archivo";
        setUploads((prev) =>
          prev.map((u) =>
            u.localId === localId ? { ...u, status: "error", error: msg } : u
          )
        );
        return null;
      });

    promisesRef.current.set(localId, tracked);
  };

  const appendAndStartUploads = (incoming: FileList | File[]) => {
    const list = Array.from(incoming).filter((f) => f.size > 0);
    if (list.length === 0) return;

    // Auto-fill title from first dropped file if empty
    if (!title.trim()) {
      setTitle(titleFromFilename(list[0].name));
    }

    const newEntries: UploadEntry[] = list.map((file) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      status: "uploading",
      percent: 0,
      loaded: 0,
      total: file.size,
    }));

    setUploads((prev) => [...prev, ...newEntries]);

    for (const entry of newEntries) {
      beginUploadForEntry(entry.localId, entry.file);
    }
  };

  const retryUpload = (entry: UploadEntry) => {
    setUploads((prev) =>
      prev.map((u) =>
        u.localId === entry.localId
          ? { ...u, status: "uploading", percent: 0, loaded: 0, error: undefined }
          : u
      )
    );
    beginUploadForEntry(entry.localId, entry.file);
  };

  const removeUpload = (entry: UploadEntry) => {
    const abortFn = abortersRef.current.get(entry.localId);
    if (abortFn) {
      abortFn();
      abortersRef.current.delete(entry.localId);
    }
    promisesRef.current.delete(entry.localId);

    if (entry.staged?.stagedId) {
      void fetch(
        `/api/uploads/staged?stagedId=${encodeURIComponent(entry.staged.stagedId)}`,
        { method: "DELETE" }
      );
    }
    setUploads((prev) => prev.filter((u) => u.localId !== entry.localId));
  };

  const addTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Ingresá un título para este material.");
      return;
    }

    if (uploads.some((u) => u.status === "error")) {
      setError("Hay archivos con error de subida. Reintentalos o eliminalos antes de guardar.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      // If any uploads are still running in the background, wait for them seamlessly
      const pendingPromises = uploads
        .filter((u) => u.status === "uploading")
        .map((u) => promisesRef.current.get(u.localId))
        .filter((p): p is Promise<StagedUploadResult | null> => Boolean(p));

      const awaitedResults =
        pendingPromises.length > 0 ? await Promise.all(pendingPromises) : [];

      const stagedUploads: Array<{
        stagedId: string;
        original_name: string;
        mime_type: string;
      }> = [];

      const seenIds = new Set<string>();
      for (const u of uploadsRef.current) {
        if (u.staged && !seenIds.has(u.staged.stagedId)) {
          seenIds.add(u.staged.stagedId);
          stagedUploads.push({
            stagedId: u.staged.stagedId,
            original_name: u.staged.original_name,
            mime_type: u.staged.mime_type,
          });
        }
      }
      for (const res of awaitedResults) {
        if (res && !seenIds.has(res.stagedId)) {
          seenIds.add(res.stagedId);
          stagedUploads.push({
            stagedId: res.stagedId,
            original_name: res.original_name,
            mime_type: res.mime_type,
          });
        }
      }

      // Check if any upload failed while waiting
      if (uploadsRef.current.some((u) => u.status === "error")) {
        throw new Error("Uno de los archivos falló al subir. Reintentalo o eliminalo.");
      }

      const payload = {
        title: title.trim(),
        type,
        status,
        tags,
        bpm_current: bpmCurrent ? Number(bpmCurrent) : null,
        bpm_target: bpmTarget ? Number(bpmTarget) : null,
        youtube_url: youtubeUrl.trim() || null,
        notes,
        staged_uploads: stagedUploads,
      };

      const res = await fetch(editingItem ? `/api/items/${editingItem.id}` : "/api/items", {
        method: editingItem ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo guardar el ítem");
      }

      savedSuccessfullyRef.current = true;
      onSaved(data.item);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado al guardar");
    } finally {
      setSaving(false);
    }
  };

  const renderFileIcon = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.endsWith(".pdf")) return <FileText className="h-4 w-4 text-indigo-400" />;
    if (/\.(mp4|webm|mov|mkv|m4v)$/.test(lower)) return <Film className="h-4 w-4 text-rose-400" />;
    if (/\.(mp3|wav|ogg|m4a|flac)$/.test(lower))
      return <Headphones className="h-4 w-4 text-emerald-400" />;
    if (/\.(png|jpg|jpeg|webp|gif|svg)$/.test(lower))
      return <ImageIcon className="h-4 w-4 text-cyan-400" />;
    return <Music className="h-4 w-4 text-amber-400" />;
  };

  const activeUploads = uploads.filter((u) => u.status === "uploading");
  const avgActivePercent =
    activeUploads.length > 0
      ? Math.round(
          activeUploads.reduce((acc, u) => acc + u.percent, 0) / activeUploads.length
        )
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#283148] bg-[#131722] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232a3d] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              {editingItem ? "Editar material" : "Nuevo material de estudio"}
            </h2>
            <p className="text-xs text-slate-400">
              Al arrastrar videos o archivos empiezan a subirse al instante mientras completás los datos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#222a3e] hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {/* Dropzone FIRST so users can drop a video immediately and fill metadata while it uploads */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              {editingItem
                ? "Agregar archivos (subida inmediata al arrastrar)"
                : "Archivos adjuntos — opcional (subida inmediata al arrastrar)"}
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                appendAndStartUploads(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition ${
                isDragging
                  ? "border-amber-400 bg-amber-500/10"
                  : "border-[#2a334a] bg-[#0d1018] hover:border-amber-500/50"
              }`}
            >
              <Upload className="mb-1.5 h-6 w-6 text-amber-400" />
              <p className="text-sm font-medium text-slate-200">
                Arrastrá y soltá tus archivos acá — se suben al instante
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Videos (MP4/WebM/MOV), PDFs, imágenes, audios o tablaturas (.gp, .gp5, .gpx)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) appendAndStartUploads(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {uploads.length > 0 && (
              <ul className="mt-3 space-y-2">
                {uploads.map((entry) => (
                  <li
                    key={entry.localId}
                    className="rounded-xl border border-[#232a3d] bg-[#0f131d] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {renderFileIcon(entry.file.name)}
                        <span className="truncate font-medium text-slate-200">
                          {entry.file.name}
                        </span>
                        <span className="shrink-0 text-slate-500">
                          {formatBytes(entry.file.size)}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {entry.status === "uploading" && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-300">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {entry.percent}%
                          </span>
                        )}
                        {entry.status === "done" && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Subido
                          </span>
                        )}
                        {entry.status === "error" && (
                          <button
                            type="button"
                            onClick={() => retryUpload(entry)}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/25"
                          >
                            <RotateCw className="h-3 w-3" />
                            Reintentar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeUpload(entry)}
                          title="Quitar archivo"
                          className="rounded p-1 text-slate-400 hover:bg-[#1e2638] hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {entry.status === "uploading" && (
                      <div className="mt-2">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2235]">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all duration-150"
                            style={{ width: `${entry.percent}%` }}
                          />
                        </div>
                        <p className="mt-1 text-right font-mono text-[10px] text-slate-500">
                          {formatBytes(entry.loaded)} / {formatBytes(entry.total)}
                        </p>
                      </div>
                    )}

                    {entry.status === "error" && entry.error && (
                      <p className="mt-1 text-[11px] text-rose-400">{entry.error}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Título *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Escala Pentatónica Menor en 5 posiciones"
              className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ItemType)}
                className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-amber-500"
              >
                {(Object.keys(ITEM_TYPE_LABELS) as ItemType[]).map((key) => (
                  <option key={key} value={key}>
                    {ITEM_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ItemStatus)}
                className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-amber-500"
              >
                {(Object.keys(ITEM_STATUS_LABELS) as ItemStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {ITEM_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                BPM actual (opcional)
              </label>
              <input
                type="number"
                min={20}
                max={300}
                value={bpmCurrent}
                onChange={(e) => setBpmCurrent(e.target.value)}
                placeholder="Ej: 80"
                className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                BPM objetivo (opcional)
              </label>
              <input
                type="number"
                min={20}
                max={300}
                value={bpmTarget}
                onChange={(e) => setBpmTarget(e.target.value)}
                placeholder="Ej: 120"
                className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Etiquetas / temas
            </label>
            <div className="mb-2 flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="Escribí una etiqueta y presioná Enter..."
                className="flex-1 rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="rounded-xl border border-[#2d3752] bg-[#1a2030] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-[#242d42]"
              >
                Agregar
              </button>
            </div>

            {tags.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => removeTag(t)}
                      className="rounded-full p-0.5 hover:bg-amber-500/25"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_TAGS.filter((s) => !tags.includes(s)).map((suggested) => (
                <button
                  key={suggested}
                  type="button"
                  onClick={() => addTag(suggested)}
                  className="rounded-full border border-[#262e42] bg-[#0f131d] px-2.5 py-0.5 text-[11px] text-slate-400 transition hover:border-amber-500/40 hover:text-amber-300"
                >
                  + {suggested}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Link de YouTube (opcional)
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Apuntes iniciales en Markdown (opcional)
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Practicar con metrónomo en negras, cuidar el muteo de la cuerda Mi..."
              className="w-full rounded-xl border border-[#283148] bg-[#0d1018] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#232a3d] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-[#283148] bg-transparent px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-[#1b2234] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              {saving
                ? avgActivePercent !== null
                  ? `Esperando subida (${avgActivePercent}%)...`
                  : "Guardando..."
                : activeUploads.length > 0
                  ? `Guardar al terminar (${avgActivePercent}%)`
                  : editingItem
                    ? "Guardar cambios"
                    : "Crear material"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
