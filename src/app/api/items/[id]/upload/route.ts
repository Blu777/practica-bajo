import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addAttachment, getItemByIdForUser } from "@/lib/db";
import { saveStreamToDisk } from "@/lib/storage";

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

    if (!request.body) {
      return NextResponse.json({ error: "Cuerpo de archivo vacío" }, { status: 400 });
    }

    const url = new URL(request.url);
    const rawNameHeader = request.headers.get("x-file-name") || url.searchParams.get("filename");
    const originalName = rawNameHeader ? decodeURIComponent(rawNameHeader) : "archivo.bin";
    const mimeHeader = request.headers.get("content-type") || undefined;

    const saved = await saveStreamToDisk(item.slug, originalName, mimeHeader, request.body);
    if (saved.size_bytes === 0) {
      return NextResponse.json({ error: "El archivo está vacío" }, { status: 400 });
    }

    const attachment = addAttachment(item.id, saved);
    const updated = getItemByIdForUser(item.id, user.id);

    return NextResponse.json({ attachment, item: updated }, { status: 201 });
  } catch (error) {
    console.error("POST /api/items/[id]/upload error:", error);
    return NextResponse.json(
      { error: "Error al guardar el archivo en disco" },
      { status: 500 }
    );
  }
}
