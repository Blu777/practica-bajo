import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addAttachment, createItem, getItemByIdForUser, listItemsForUser } from "@/lib/db";
import { promoteStagedFileToItem, saveUploadedFile } from "@/lib/storage";
import type { ItemStatus, ItemType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_TYPES = new Set<ItemType>(["ejercicio", "teoria", "clase", "repertorio"]);
const VALID_STATUS = new Set<ItemStatus>(["por_ver", "practicando", "dominado"]);

function parseOptionalInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((t) => String(t).trim()).filter(Boolean)));
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) {
          return Array.from(new Set(arr.map((t) => String(t).trim()).filter(Boolean)));
        }
      } catch {
        // fallback to comma split
      }
    }
    return Array.from(new Set(trimmed.split(",").map((t) => t.trim()).filter(Boolean)));
  }
  return [];
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  try {
    const items = listItemsForUser(user.id);
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/items error:", error);
    return NextResponse.json({ error: "Error al listar los materiales" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";

    let title = "";
    let type: ItemType = "ejercicio";
    let status: ItemStatus = "por_ver";
    let tags: string[] = [];
    let bpmCurrent: number | null = null;
    let bpmTarget: number | null = null;
    let notes = "";
    let youtubeUrl: string | null = null;
    const files: File[] = [];
    let stagedUploads: Array<{ stagedId: string; original_name: string; mime_type?: string }> = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      title = String(formData.get("title") || "").trim();
      const rawType = String(formData.get("type") || "ejercicio") as ItemType;
      type = VALID_TYPES.has(rawType) ? rawType : "ejercicio";
      const rawStatus = String(formData.get("status") || "por_ver") as ItemStatus;
      status = VALID_STATUS.has(rawStatus) ? rawStatus : "por_ver";
      tags = parseTags(formData.get("tags"));
      bpmCurrent = parseOptionalInt(formData.get("bpm_current"));
      bpmTarget = parseOptionalInt(formData.get("bpm_target"));
      notes = String(formData.get("notes") || "");
      youtubeUrl = String(formData.get("youtube_url") || "").trim() || null;

      for (const entry of formData.getAll("files")) {
        if (entry instanceof File && entry.size > 0) {
          files.push(entry);
        }
      }
    } else {
      const body = await request.json();
      title = String(body.title || "").trim();
      const rawType = String(body.type || "ejercicio") as ItemType;
      type = VALID_TYPES.has(rawType) ? rawType : "ejercicio";
      const rawStatus = String(body.status || "por_ver") as ItemStatus;
      status = VALID_STATUS.has(rawStatus) ? rawStatus : "por_ver";
      tags = parseTags(body.tags);
      bpmCurrent = parseOptionalInt(body.bpm_current);
      bpmTarget = parseOptionalInt(body.bpm_target);
      notes = String(body.notes || "");
      youtubeUrl =
        typeof body.youtube_url === "string" && body.youtube_url.trim()
          ? body.youtube_url.trim()
          : null;
      if (Array.isArray(body.staged_uploads)) {
        stagedUploads = body.staged_uploads
          .filter(
            (s: unknown): s is { stagedId: string; original_name: string; mime_type?: string } =>
              Boolean(
                s &&
                  typeof s === "object" &&
                  typeof (s as { stagedId?: unknown }).stagedId === "string" &&
                  typeof (s as { original_name?: unknown }).original_name === "string"
              )
          );
      }
    }

    if (!title) {
      return NextResponse.json({ error: "El título es obligatorio" }, { status: 400 });
    }

    const created = createItem(
      {
        title,
        type,
        status,
        tags,
        bpm_current: bpmCurrent,
        bpm_target: bpmTarget,
        notes,
        youtube_url: youtubeUrl,
      },
      user.id
    );

    for (const file of files) {
      const saved = await saveUploadedFile(created.slug, file);
      addAttachment(created.id, saved);
    }

    for (const staged of stagedUploads) {
      const promoted = promoteStagedFileToItem(
        user.id,
        staged.stagedId,
        staged.original_name,
        staged.mime_type,
        created.slug
      );
      if (promoted) {
        addAttachment(created.id, promoted);
      }
    }

    const hydrated = getItemByIdForUser(created.id, user.id);
    return NextResponse.json({ item: hydrated }, { status: 201 });
  } catch (error) {
    console.error("POST /api/items error:", error);
    return NextResponse.json({ error: "No se pudo crear el ítem" }, { status: 500 });
  }
}
