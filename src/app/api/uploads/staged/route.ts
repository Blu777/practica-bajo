import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteStagedFile, saveStagedStream } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  try {
    if (!request.body) {
      return NextResponse.json({ error: "Archivo vacío" }, { status: 400 });
    }

    const url = new URL(request.url);
    const rawNameHeader = request.headers.get("x-file-name") || url.searchParams.get("filename");
    const originalName = rawNameHeader ? decodeURIComponent(rawNameHeader) : "archivo.bin";
    const mimeHeader = request.headers.get("content-type") || undefined;

    const staged = await saveStagedStream(user.id, originalName, mimeHeader, request.body);
    if (staged.size_bytes === 0) {
      deleteStagedFile(user.id, staged.stagedId);
      return NextResponse.json({ error: "El archivo está vacío" }, { status: 400 });
    }

    return NextResponse.json({ staged }, { status: 201 });
  } catch (error) {
    console.error("POST /api/uploads/staged error:", error);
    return NextResponse.json(
      { error: "Error al subir el archivo temporal" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const url = new URL(request.url);
  const stagedId = url.searchParams.get("stagedId");
  if (!stagedId) {
    return NextResponse.json({ error: "stagedId requerido" }, { status: 400 });
  }

  deleteStagedFile(user.id, stagedId);
  return NextResponse.json({ deleted: true });
}
