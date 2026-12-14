"use client";

import Link from "next/link";
import {
  FileText,
  Film,
  Gauge,
  Headphones,
  Image as ImageIcon,
  Music,
  Pencil,
  StickyNote,
  Trash2,
} from "lucide-react";
import {
  ITEM_STATUS_LABELS,
  ITEM_TYPE_LABELS,
  extractYouTubeId,
  type ItemStatus,
  type ItemType,
  type StudyItem,
} from "@/lib/types";

const TYPE_STYLES: Record<ItemType, string> = {
  ejercicio: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  teoria: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  clase: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  repertorio: "bg-teal-500/15 text-teal-300 border-teal-500/30",
};

const STATUS_STYLES: Record<ItemStatus, string> = {
  por_ver: "bg-slate-700/40 text-slate-300 border-slate-600/50",
  practicando: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  dominado: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

function formatDateEs(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

interface ItemCardProps {
  item: StudyItem;
  viewMode: "grid" | "list";
  onEdit: (item: StudyItem) => void;
  onDelete: (item: StudyItem) => void;
}

export function ItemCard({ item, viewMode, onEdit, onDelete }: ItemCardProps) {
  const hasVideo =
    item.attachments.some((a) => a.kind === "video") || Boolean(extractYouTubeId(item.youtube_url));
  const hasPdf = item.attachments.some((a) => a.kind === "pdf");
  const hasImage = item.attachments.some((a) => a.kind === "image");
  const hasAudio = item.attachments.some((a) => a.kind === "audio");
  const hasTab = item.attachments.some((a) => a.kind === "tab");
  const hasNotes = item.notes.trim().length > 0;

  const bpmProgress =
    item.bpm_current && item.bpm_target
      ? Math.min(100, Math.round((item.bpm_current / item.bpm_target) * 100))
      : null;

  const materialBadges = (
    <div className="flex flex-wrap items-center gap-1.5 text-slate-400">
      {hasVideo && (
        <span
          title="Incluye video"
          className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-1.5 py-0.5 text-[11px] text-rose-300"
        >
          <Film className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Video</span>
        </span>
      )}
      {hasPdf && (
        <span
          title="Incluye PDF"
          className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[11px] text-indigo-300"
        >
          <FileText className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">PDF</span>
        </span>
      )}
      {hasImage && (
        <span
          title="Incluye imagen/diagrama"
          className="inline-flex items-center gap-1 rounded-md bg-cyan-500/10 px-1.5 py-0.5 text-[11px] text-cyan-300"
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Imagen</span>
        </span>
      )}
      {hasAudio && (
        <span
          title="Incluye audio / backing track"
          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] text-emerald-300"
        >
          <Headphones className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Audio</span>
        </span>
      )}
      {hasTab && (
        <span
          title="Incluye tablatura (.gp)"
          className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-300"
        >
          <Music className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Tab</span>
        </span>
      )}
      {hasNotes && (
        <span
          title="Tiene apuntes"
          className="inline-flex items-center gap-1 rounded-md bg-slate-700/50 px-1.5 py-0.5 text-[11px] text-slate-300"
        >
          <StickyNote className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Notas</span>
        </span>
      )}
    </div>
  );

  if (viewMode === "list") {
    return (
      <div className="group flex flex-col justify-between gap-3 rounded-xl border border-[#232a3d] bg-[#131722] p-4 transition hover:border-amber-500/40 hover:bg-[#171c29] sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${TYPE_STYLES[item.type]}`}
            >
              {ITEM_TYPE_LABELS[item.type]}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[item.status]}`}
            >
              {ITEM_STATUS_LABELS[item.status]}
            </span>
            <span className="text-xs text-slate-500">{formatDateEs(item.updated_at)}</span>
          </div>

          <Link
            href={`/estudio/${item.slug}`}
            className="block truncate text-base font-semibold text-slate-100 transition group-hover:text-amber-300"
          >
            {item.title}
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-[#1d2436] px-2 py-0.5 text-[11px] text-slate-300"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:justify-end">
          {(item.bpm_current || item.bpm_target) && (
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <Gauge className="h-4 w-4" />
              <span className="font-mono font-medium">
                {item.bpm_current ?? "—"} / {item.bpm_target ?? "—"} BPM
              </span>
            </div>
          )}

          {materialBadges}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(item)}
              title="Editar ítem"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#232b40] hover:text-slate-100"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              title="Eliminar ítem"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-[#232a3d] bg-[#131722] p-5 transition hover:border-amber-500/40 hover:bg-[#161b28]">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${TYPE_STYLES[item.type]}`}
            >
              {ITEM_TYPE_LABELS[item.type]}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[item.status]}`}
            >
              {ITEM_STATUS_LABELS[item.status]}
            </span>
          </div>

          <div className="flex items-center gap-1 opacity-75 transition group-hover:opacity-100">
            <button
              type="button"
              onClick={() => onEdit(item)}
              title="Editar ítem"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#232b40] hover:text-slate-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              title="Eliminar ítem"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <Link
          href={`/estudio/${item.slug}`}
          className="mb-2 block text-lg font-semibold leading-snug text-slate-100 transition group-hover:text-amber-300"
        >
          {item.title}
        </Link>

        <p className="mb-3 text-xs text-slate-500">Actualizado el {formatDateEs(item.updated_at)}</p>

        {item.tags.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-[#1c2334] px-2.5 py-0.5 text-[11px] text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {(item.bpm_current || item.bpm_target) && (
          <div className="mb-4 rounded-xl border border-[#232a3d] bg-[#0f131d] p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Gauge className="h-3.5 w-3.5 text-amber-400" />
                Progreso BPM
              </span>
              <span className="font-mono font-semibold text-amber-300">
                {item.bpm_current ?? "—"} / {item.bpm_target ?? "—"} BPM
              </span>
            </div>
            {bpmProgress !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1e2638]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                  style={{ width: `${bpmProgress}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#1f2638] pt-3">
        {materialBadges}
        <Link
          href={`/estudio/${item.slug}`}
          className="shrink-0 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25"
        >
          Estudiar →
        </Link>
      </div>
    </article>
  );
}
