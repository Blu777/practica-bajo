"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import {
  ITEM_STATUS_LABELS,
  ITEM_TYPE_LABELS,
  extractYouTubeId,
  type ItemStatus,
  type StudyItem,
} from "@/lib/types";
import { VideoPlayer, type VideoPlayerHandle } from "./VideoPlayer";
import { MediaViewer } from "./MediaViewer";
import { PracticePanel } from "./PracticePanel";
import { NotesEditor } from "./NotesEditor";
import { ItemFormModal } from "./ItemFormModal";

interface StudyWorkspaceProps {
  initialItem: StudyItem;
}

export function StudyWorkspace({ initialItem }: StudyWorkspaceProps) {
  const router = useRouter();
  const [item, setItem] = useState<StudyItem>(initialItem);
  const [editOpen, setEditOpen] = useState(false);
  const [rightTab, setRightTab] = useState<"todo" | "material" | "practica" | "apuntes">("todo");
  const playerRef = useRef<VideoPlayerHandle>(null);

  const videoAttachments = item.attachments.filter((a) => a.kind === "video");
  const hasYouTube = Boolean(extractYouTubeId(item.youtube_url));
  const hasVideo = videoAttachments.length > 0 || hasYouTube;

  const handleStatusChange = async (nextStatus: ItemStatus) => {
    setItem((prev) => ({ ...prev, status: nextStatus }));
    await fetch(`/api/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
  };

  const handleDelete = async () => {
    const ok = window.confirm(
      `¿Eliminar "${item.title}" y todos sus archivos adjuntos? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    const res = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Study Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#232a3d] bg-[#131722] p-4 sm:flex-row sm:items-center sm:px-5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-[#262e42] bg-[#0d1018] px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Biblioteca
            </Link>
            <span className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
              {ITEM_TYPE_LABELS[item.type]}
            </span>
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-[#1d2436] px-2 py-0.5 text-[11px] text-slate-300"
              >
                #{tag}
              </span>
            ))}
          </div>

          <h1 className="truncate text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
            {item.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={item.status}
            onChange={(e) => void handleStatusChange(e.target.value as ItemStatus)}
            aria-label="Estado de estudio"
            className="rounded-xl border border-[#283148] bg-[#0d1018] px-3 py-2 text-xs font-medium text-slate-200 outline-none focus:border-amber-500"
          >
            {(Object.keys(ITEM_STATUS_LABELS) as ItemStatus[]).map((s) => (
              <option key={s} value={s}>
                Estado: {ITEM_STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#283148] bg-[#1a2030] px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/40 hover:text-amber-300"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </button>

          <button
            type="button"
            onClick={handleDelete}
            title="Eliminar ítem"
            className="rounded-xl border border-[#283148] bg-[#1a2030] p-2 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* ADAPTIVE WORKSPACE */}
      {hasVideo ? (
        /* WITH VIDEO: Split screen — Video left, Material + Practice + Notes right */
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <VideoPlayer
              ref={playerRef}
              itemId={item.id}
              slug={item.slug}
              videoAttachments={videoAttachments}
              youtubeUrl={item.youtube_url}
              timestamps={item.timestamps}
              onTimestampsChange={(timestamps) => setItem((prev) => ({ ...prev, timestamps }))}
            />
          </div>

          <div className="space-y-4 xl:col-span-5">
            {/* Compact tab filter for right pane */}
            <div className="inline-flex w-full rounded-xl border border-[#232a3d] bg-[#131722] p-1 text-xs">
              {(
                [
                  ["todo", "Todo"],
                  ["material", "Material"],
                  ["practica", "Práctica"],
                  ["apuntes", "Apuntes"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRightTab(key)}
                  className={`flex-1 rounded-lg px-2 py-1.5 font-medium transition ${
                    rightTab === key
                      ? "bg-[#222a3e] text-amber-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {(rightTab === "todo" || rightTab === "material") && (
              <MediaViewer
                itemId={item.id}
                slug={item.slug}
                attachments={item.attachments}
                largeMode={false}
                onAttachmentsChange={(attachments) => setItem((prev) => ({ ...prev, attachments }))}
              />
            )}

            {(rightTab === "todo" || rightTab === "apuntes") && (
              <NotesEditor
                itemId={item.id}
                initialNotes={item.notes}
                hasVideo={true}
                onGetCurrentTime={() => playerRef.current?.getCurrentTime() ?? 0}
                onSeekTo={(sec) => playerRef.current?.seekTo(sec)}
                onNotesSaved={(notes) => setItem((prev) => ({ ...prev, notes }))}
              />
            )}

            {(rightTab === "todo" || rightTab === "practica") && (
              <PracticePanel
                itemId={item.id}
                bpmCurrent={item.bpm_current}
                bpmTarget={item.bpm_target}
                onBpmSaved={(bpm_current, bpm_target) =>
                  setItem((prev) => ({ ...prev, bpm_current, bpm_target }))
                }
              />
            )}
          </div>
        </div>
      ) : (
        /* WITHOUT VIDEO: Large PDF / Image main area + Practice & Notes sidebar */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <MediaViewer
              itemId={item.id}
              slug={item.slug}
              attachments={item.attachments}
              largeMode={true}
              onAttachmentsChange={(attachments) => setItem((prev) => ({ ...prev, attachments }))}
            />
          </div>

          <div className="space-y-4 lg:col-span-4">
            <PracticePanel
              itemId={item.id}
              bpmCurrent={item.bpm_current}
              bpmTarget={item.bpm_target}
              onBpmSaved={(bpm_current, bpm_target) =>
                setItem((prev) => ({ ...prev, bpm_current, bpm_target }))
              }
            />

            <NotesEditor
              itemId={item.id}
              initialNotes={item.notes}
              hasVideo={false}
              onNotesSaved={(notes) => setItem((prev) => ({ ...prev, notes }))}
            />
          </div>
        </div>
      )}

      {editOpen && (
        <ItemFormModal
          key={`study-edit-${item.id}`}
          open={editOpen}
          editingItem={item}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setItem(updated);
            setEditOpen(false);
          }}
        />
      )}
    </div>
  );
}
