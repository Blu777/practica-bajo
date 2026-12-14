"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Clock, Eye, Pencil, StickyNote } from "lucide-react";
import { formatTimecode, parseTimecode } from "@/lib/types";

interface NotesEditorProps {
  itemId: number;
  initialNotes: string;
  hasVideo: boolean;
  onGetCurrentTime?: () => number;
  onSeekTo?: (seconds: number) => void;
  onNotesSaved?: (notes: string) => void;
}

export function NotesEditor({
  itemId,
  initialNotes,
  hasVideo,
  onGetCurrentTime,
  onSeekTo,
  onNotesSaved,
}: NotesEditorProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [mode, setMode] = useState<"edit" | "preview">(
    initialNotes.trim().length > 0 ? "preview" : "edit"
  );
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">("saved");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSavedRef = useRef(initialNotes);

  // Sync if notes change externally (e.g. edited in modal)
  useEffect(() => {
    if (initialNotes !== lastSavedRef.current) {
      lastSavedRef.current = initialNotes;
      setNotes(initialNotes);
      setSaveState("saved");
    }
  }, [initialNotes]);

  // Debounced autosave
  useEffect(() => {
    if (notes === lastSavedRef.current) return;
    setSaveState("dirty");
    const timer = window.setTimeout(async () => {
      setSaveState("saving");
      try {
        const res = await fetch(`/api/items/${itemId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes }),
        });
        if (res.ok) {
          lastSavedRef.current = notes;
          setSaveState("saved");
          onNotesSaved?.(notes);
        }
      } catch {
        setSaveState("dirty");
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [notes, itemId, onNotesSaved]);

  const insertCurrentTimestamp = () => {
    if (!onGetCurrentTime) return;
    const sec = onGetCurrentTime();
    const token = `[${formatTimecode(sec)}]`;
    const el = textareaRef.current;

    if (mode !== "edit") {
      setMode("edit");
      setNotes((prev) => `${prev}${prev.endsWith("\n") || !prev ? "" : "\n"}${token} `);
      return;
    }

    if (el) {
      const start = el.selectionStart ?? notes.length;
      const end = el.selectionEnd ?? notes.length;
      const updated = `${notes.slice(0, start)}${token} ${notes.slice(end)}`;
      setNotes(updated);
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + token.length + 1;
        el.setSelectionRange(pos, pos);
      });
    } else {
      setNotes((prev) => `${prev} ${token} `);
    }
  };

  // Convert [MM:SS] or [HH:MM:SS] inside Markdown into clickable links (#ts-seconds)
  const markdownWithTimestampLinks = notes.replace(
    /\[(\d{1,2}:\d{2}(?::\d{2})?)\](?!\()/g,
    (_match, tc: string) => {
      const sec = parseTimecode(tc);
      if (sec === null) return `[${tc}]`;
      return `[⏱ ${tc}](#ts-${sec})`;
    }
  );

  return (
    <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-slate-200">Apuntes</h3>
          <span className="text-[11px] text-slate-500">
            {saveState === "saving" && "Guardando..."}
            {saveState === "dirty" && "Cambios sin guardar"}
            {saveState === "saved" && (
              <span className="inline-flex items-center gap-1 text-emerald-400/90">
                <Check className="h-3 w-3" />
                Guardado
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {hasVideo && onGetCurrentTime && (
            <button
              type="button"
              onClick={insertCurrentTimestamp}
              title="Insertar tiempo actual del video"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/20"
            >
              <Clock className="h-3 w-3" />
              Insertar tiempo
            </button>
          )}

          <div className="inline-flex rounded-lg border border-[#262e42] bg-[#0d1018] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                mode === "edit" ? "bg-[#222a3e] text-slate-100" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Pencil className="h-3 w-3" />
              Editar
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                mode === "preview"
                  ? "bg-[#222a3e] text-slate-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Eye className="h-3 w-3" />
              Vista
            </button>
          </div>
        </div>
      </div>

      {mode === "edit" ? (
        <textarea
          ref={textareaRef}
          rows={9}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Escribí tus apuntes en Markdown... Podés usar **negritas**, listas, bloques de código o [01:25] para marcar un momento del video."
          className="w-full resize-y rounded-xl border border-[#262e42] bg-[#0d1018] p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
        />
      ) : notes.trim().length === 0 ? (
        <div
          onClick={() => setMode("edit")}
          className="cursor-pointer rounded-xl border border-dashed border-[#262e42] bg-[#0d1018] px-4 py-8 text-center text-xs text-slate-500 hover:border-amber-500/40 hover:text-slate-300"
        >
          Sin apuntes todavía. Hacé clic para empezar a escribir en Markdown.
        </div>
      ) : (
        <div className="markdown-body rounded-xl border border-[#20273a] bg-[#0d1018] p-4 text-sm">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href, children }) => {
                if (href?.startsWith("#ts-")) {
                  const sec = Number(href.slice(4));
                  return (
                    <button
                      type="button"
                      onClick={() => onSeekTo?.(sec)}
                      className="mx-0.5 inline-flex items-center rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-300 transition hover:bg-amber-500/30"
                    >
                      {children}
                    </button>
                  );
                }
                return (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-400 underline hover:text-amber-300"
                  >
                    {children}
                  </a>
                );
              },
            }}
          >
            {markdownWithTimestampLinks}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}
