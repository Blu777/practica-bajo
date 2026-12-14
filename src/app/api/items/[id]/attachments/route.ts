import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addAttachment, getItemByIdForUser, removeAttachment } from "@/lib/db";
import { deleteStoredFile, saveUploadedFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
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
    const item = Number.isInteger(numericId) ? getItemByIdForUser(numericId, user.id) : null;
    if (!item) {
      return NextResponse.json({ error: "Ítem no encontrado" }, { status: 404 });
    }

    const formData = await request.formData();
    const uploaded = [];
    for (const entry of formData.getAll("files")) {
      if (entry instanceof File && entry.size > 0) {
        const saved = await saveUploadedFile(item.slug, entry);
        const att = addAttachment(item.id, saved);
        uploaded.push(att);
      }
    }

    if (uploaded.length === 0) {
      return NextResponse.json({ error: "No se recibieron archivos" }, { status: 400 });
    }

    const updated = getItemByIdForUser(item.id, user.id);
    return NextResponse.json({ attachments: uploaded, item: updated }, { status: 201 });
  } catch (error) {
    console.error("POST /api/items/[id]/attachments error:", error);
    return NextResponse.json({ error: "Error al subir los archivos" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const numericId = Number(id);
  const item = Number.isInteger(numericId) ? getItemByIdForUser(numericId, user.id) : null;
  if (!item) {
    return NextResponse.json({ error: "Ítem no encontrado" }, { status: 404 });
  }

  const url = new URL(request.url);
  const attachmentId = Number(url.searchParams.get("attachmentId"));
  if (!Number.isInteger(attachmentId)) {
    return NextResponse.json({ error: "attachmentId inválido" }, { status: 400 });
  }

  const existsOnItem = item.attachments.some((a) => a.id === attachmentId);
  if (!existsOnItem) {
    return NextResponse.json({ error: "Archivo adjunto no encontrado" }, { status: 404 });
  }

  const removed = removeAttachment(attachmentId);
  if (!removed) {
    return NextResponse.json({ error: "Archivo adjunto no encontrado" }, { status: 404 });
  }

  deleteStoredFile(item.slug, removed.filename);
  const updated = getItemByIdForUser(item.id, user.id);
  return NextResponse.json({ deleted: true, item: updated });
}
