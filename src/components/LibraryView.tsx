"use client";

import { useMemo, useState } from "react";
import { LayoutGrid, List, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import {
  ITEM_STATUS_LABELS,
  ITEM_TYPE_LABELS,
  type ItemStatus,
  type ItemType,
  type StudyItem,
} from "@/lib/types";
import { ItemCard } from "./ItemCard";
import { ItemFormModal } from "./ItemFormModal";

interface LibraryViewProps {
  initialItems: StudyItem[];
}

export function LibraryView({ initialItems }: LibraryViewProps) {
  const [items, setItems] = useState<StudyItem[]>(initialItems);
  const [query, setQuery] = useState("");
  const [selectedType, setSelectedType] = useState<ItemType | "todos">("todos");
  const [selectedStatus, setSelectedStatus] = useState<ItemStatus | "todos">("todos");
  const [selectedTag, setSelectedTag] = useState<string>("todos");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StudyItem | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      for (const t of item.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedType !== "todos" && item.type !== selectedType) return false;
      if (selectedStatus !== "todos" && item.status !== selectedStatus) return false;
      if (selectedTag !== "todos" && !item.tags.includes(selectedTag)) return false;
      if (q) {
        const haystack = [item.title, item.notes, ...item.tags].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, selectedType, selectedStatus, selectedTag]);

  const stats = useMemo(() => {
    return {
      total: items.length,
      practicando: items.filter((i) => i.status === "practicando").length,
      dominado: items.filter((i) => i.status === "dominado").length,
    };
  }, [items]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedType !== "todos" ||
    selectedStatus !== "todos" ||
    selectedTag !== "todos";

  const clearFilters = () => {
    setQuery("");
    setSelectedType("todos");
    setSelectedStatus("todos");
    setSelectedTag("todos");
  };

  const handleOpenNew = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleEdit = (item: StudyItem) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleDelete = async (item: StudyItem) => {
    const ok = window.confirm(
      `¿Eliminar "${item.title}" y todos sus archivos adjuntos? Esta acción no se puede deshacer.`
    );
    if (!ok) return;

    const res = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    }
  };

  const handleSaved = (saved: StudyItem) => {
    setItems((prev) => {
      const exists = prev.some((i) => i.id === saved.id);
      if (exists) {
        return prev.map((i) => (i.id === saved.id ? saved : i));
      }
      return [saved, ...prev];
    });
    setModalOpen(false);
    setEditingItem(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
            Biblioteca de estudio
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {stats.total} materiales · {stats.practicando} practicando · {stats.dominado} dominados
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-[#232a3d] bg-[#131722] p-1">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              title="Vista en tarjetas"
              className={`rounded-lg p-1.5 transition ${
                viewMode === "grid"
                  ? "bg-[#222a3e] text-amber-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              title="Vista en lista"
              className={`rounded-lg p-1.5 transition ${
                viewMode === "list"
                  ? "bg-[#222a3e] text-amber-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/10 transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Nuevo material
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <section className="space-y-3 rounded-2xl border border-[#232a3d] bg-[#131722] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título, apuntes o etiqueta..."
              className="w-full rounded-xl border border-[#262e42] bg-[#0b0d12] py-2.5 pr-9 pl-10 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Filtros:</span>
            </div>

            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as ItemType | "todos")}
              aria-label="Filtrar por tipo"
              className="rounded-xl border border-[#262e42] bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none focus:border-amber-500"
            >
              <option value="todos">Todos los tipos</option>
              {(Object.keys(ITEM_TYPE_LABELS) as ItemType[]).map((t) => (
                <option key={t} value={t}>
                  {ITEM_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as ItemStatus | "todos")}
              aria-label="Filtrar por estado"
              className="rounded-xl border border-[#262e42] bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none focus:border-amber-500"
            >
              <option value="todos">Todos los estados</option>
              {(Object.keys(ITEM_STATUS_LABELS) as ItemStatus[]).map((s) => (
                <option key={s} value={s}>
                  {ITEM_STATUS_LABELS[s]}
                </option>
              ))}
            </select>

            <select
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              aria-label="Filtrar por etiqueta"
              className="rounded-xl border border-[#262e42] bg-[#0b0d12] px-3 py-2 text-xs text-slate-200 outline-none focus:border-amber-500"
            >
              <option value="todos">Todas las etiquetas</option>
              {allTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Results */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#283148] bg-[#131722]/60 px-6 py-16 text-center">
          <p className="text-base font-medium text-slate-200">
            No se encontraron materiales con esos criterios
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Probá limpiando los filtros o agregá un nuevo ejercicio, PDF o clase.
          </p>
          <div className="mt-5 flex gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-[#283148] px-4 py-2 text-sm text-slate-300 hover:bg-[#1b2234]"
              >
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenNew}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              + Nuevo material
            </button>
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              viewMode="grid"
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              viewMode="list"
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <ItemFormModal
          key={editingItem ? `edit-${editingItem.id}` : "create-new"}
          open={modalOpen}
          editingItem={editingItem}
          onClose={() => {
            setModalOpen(false);
            setEditingItem(null);
          }}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
