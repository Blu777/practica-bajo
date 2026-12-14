import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  addAttachment,
  deleteItemForUser,
  getItemByIdForUser,
  updateItemForUser,
} from "@/lib/db";
import { deleteItemDirectory, promoteStagedFileToItem } from "@/lib/storage";
import type { ItemStatus, ItemType } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_TYPES = new Set<ItemType>(["ejercicio", "teoria", "clase", "repertorio"]);
const VALID_STATUS = new Set<ItemStatus>(["por_ver", "practicando", "dominado"]);

function parseOptionalInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }
  const item = getItemByIdForUser(numericId, user.id);
  if (!item) {
    return NextResponse.json({ error: "Ítem no encontrado" }, { status: 404 });
  }
  return NextResponse.json({ item });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId)) {
      return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    }

    const body = await request.json();
    const patch: Parameters<typeof updateItemForUser>[2] = {};

    if (typeof body.title === "string") {
      if (!body.title.trim()) {
        return NextResponse.json({ error: "El título no puede estar vacío" }, { status: 400 });
      }
      patch.title = body.title.trim();
    }
    if (typeof body.type === "string" && VALID_TYPES.has(body.type as ItemType)) {
      patch.type = body.type as ItemType;
    }
    if (typeof body.status === "string" && VALID_STATUS.has(body.status as ItemStatus)) {
      patch.status = body.status as ItemStatus;
    }
    if (Array.isArray(body.tags)) {
      patch.tags = Array.from(
        new Set(body.tags.map((t: unknown) => String(t).trim()).filter(Boolean))
      );
    }
    const bpmCur = parseOptionalInt(body.bpm_current);
    if (bpmCur !== undefined) patch.bpm_current = bpmCur;

    const bpmTar = parseOptionalInt(body.bpm_target);
    if (bpmTar !== undefined) patch.bpm_target = bpmTar;

    if (typeof body.notes === "string") {
      patch.notes = body.notes;
    }
    if (body.youtube_url !== undefined) {
      patch.youtube_url =
        typeof body.youtube_url === "string" ? body.youtube_url.trim() || null : null;
    }

    let updated = updateItemForUser(numericId, user.id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Ítem no encontrado" }, { status: 404 });
    }

    if (Array.isArray(body.staged_uploads) && body.staged_uploads.length > 0) {
      for (const s of body.staged_uploads) {
        if (
          s &&
          typeof s === "object" &&
          typeof s.stagedId === "string" &&
          typeof s.original_name === "string"
        ) {
          const promoted = promoteStagedFileToItem(
            user.id,
            s.stagedId,
            s.original_name,
            typeof s.mime_type === "string" ? s.mime_type : undefined,
            updated.slug
          );
          if (promoted) {
            addAttachment(updated.id, promoted);
          }
        }
      }
      updated = getItemByIdForUser(numericId, user.id) ?? updated;
    }

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error("PATCH /api/items/[id] error:", error);
    return NextResponse.json({ error: "No se pudo actualizar el ítem" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return NextResponse.json({ error: "ID inválido" }, { status: 400 });
  }
  const removed = deleteItemForUser(numericId, user.id);
  if (!removed) {
    return NextResponse.json({ error: "Ítem no encontrado" }, { status: 404 });
  }
  deleteItemDirectory(removed.slug);
  return NextResponse.json({ deleted: true, id: numericId });
}
