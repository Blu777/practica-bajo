import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addTimestamp, getItemByIdForUser, removeTimestampForItem } from "@/lib/db";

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

    const body = await request.json();
    const seconds = Number(body.seconds);
    const label = String(body.label || "").trim();

    if (!Number.isFinite(seconds) || seconds < 0) {
      return NextResponse.json({ error: "Tiempo inválido" }, { status: 400 });
    }
    if (!label) {
      return NextResponse.json(
        { error: "La descripción del marcador es obligatoria" },
        { status: 400 }
      );
    }

    const created = addTimestamp(item.id, seconds, label);
    const updated = getItemByIdForUser(item.id, user.id);
    return NextResponse.json({ timestamp: created, item: updated }, { status: 201 });
  } catch (error) {
    console.error("POST /api/items/[id]/timestamps error:", error);
    return NextResponse.json({ error: "No se pudo guardar el timestamp" }, { status: 500 });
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
  const timestampId = Number(url.searchParams.get("timestampId"));
  if (!Number.isInteger(timestampId)) {
    return NextResponse.json({ error: "timestampId inválido" }, { status: 400 });
  }

  const ok = removeTimestampForItem(timestampId, item.id);
  if (!ok) {
    return NextResponse.json({ error: "Marcador no encontrado" }, { status: 404 });
  }

  const updated = getItemByIdForUser(item.id, user.id);
  return NextResponse.json({ deleted: true, item: updated });
}
