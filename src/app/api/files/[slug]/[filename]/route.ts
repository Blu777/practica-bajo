import fs from "node:fs";
import { Readable } from "node:stream";
import { getCurrentUser } from "@/lib/auth";
import { userOwnsSlug } from "@/lib/db";
import { inferMimeType, resolveSafeFilePath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildContentDisposition(disposition: "inline" | "attachment", rawName: string): string {
  const asciiFallback = rawName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "'");
  const encoded = encodeURIComponent(rawName);
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

function createAbortSafeWebStream(
  nodeStream: fs.ReadStream,
  signal: AbortSignal
): ReadableStream {
  const onAbort = () => {
    if (!nodeStream.destroyed) {
      nodeStream.destroy();
    }
  };
  if (signal.aborted) {
    onAbort();
  } else {
    signal.addEventListener("abort", onAbort, { once: true });
    nodeStream.once("close", () => signal.removeEventListener("abort", onAbort));
  }
  return Readable.toWeb(nodeStream) as ReadableStream;
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ slug: string; filename: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response(null, { status: 401 });
  }

  const { slug, filename } = await context.params;
  const decodedSlug = decodeURIComponent(slug);
  if (!userOwnsSlug(decodedSlug, user.id)) {
    return new Response(null, { status: 403 });
  }

  const decodedName = decodeURIComponent(filename);
  const filePath = resolveSafeFilePath(decodedSlug, decodedName);

  if (!filePath || !fs.existsSync(filePath)) {
    return new Response(null, { status: 404 });
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    return new Response(null, { status: 400 });
  }

  const url = new URL(request.url);
  const forceDownload = url.searchParams.get("download") === "1";

  return new Response(null, {
    status: 200,
    headers: {
      "Content-Type": inferMimeType(filePath),
      "Content-Length": String(stat.size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=3600",
      "Content-Disposition": buildContentDisposition(
        forceDownload ? "attachment" : "inline",
        decodedName
      ),
    },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string; filename: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("No autenticado", { status: 401 });
  }

  const { slug, filename } = await context.params;
  const decodedSlug = decodeURIComponent(slug);
  if (!userOwnsSlug(decodedSlug, user.id)) {
    return new Response("Sin permiso para acceder a este archivo", { status: 403 });
  }

  const decodedName = decodeURIComponent(filename);
  const filePath = resolveSafeFilePath(decodedSlug, decodedName);

  if (!filePath || !fs.existsSync(filePath)) {
    return new Response("Archivo no encontrado", { status: 404 });
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    return new Response("No es un archivo válido", { status: 400 });
  }

  const fileSize = stat.size;
  const mimeType = inferMimeType(filePath);
  const url = new URL(request.url);
  const forceDownload = url.searchParams.get("download") === "1";

  const baseHeaders: Record<string, string> = {
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
    "Content-Disposition": buildContentDisposition(
      forceDownload ? "attachment" : "inline",
      decodedName
    ),
  };

  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
    if (!match) {
      return new Response("Rango inválido", {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    let start = match[1] ? parseInt(match[1], 10) : 0;
    let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

    if (!match[1] && match[2]) {
      const suffix = parseInt(match[2], 10);
      start = Math.max(0, fileSize - suffix);
      end = fileSize - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      return new Response("Rango fuera de límites", {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    end = Math.min(end, fileSize - 1);
    const chunkSize = end - start + 1;
    const nodeStream = fs.createReadStream(filePath, { start, end });
    const webStream = createAbortSafeWebStream(nodeStream, request.signal);

    return new Response(webStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Content-Length": String(chunkSize),
      },
    });
  }

  const nodeStream = fs.createReadStream(filePath);
  const webStream = createAbortSafeWebStream(nodeStream, request.signal);

  return new Response(webStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(fileSize),
    },
  });
}
