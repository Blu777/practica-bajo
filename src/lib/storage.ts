import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import type { AttachmentKind } from "./types";

export function getDataDir(): string {
  const envDir = process.env.DATA_DIR;
  if (envDir && envDir.trim().length > 0) {
    return path.resolve(envDir.trim());
  }
  return path.resolve(process.cwd(), "data");
}

export function getItemsRootDir(): string {
  return path.join(getDataDir(), "items");
}

export function getItemDir(slug: string): string {
  return path.join(getItemsRootDir(), slug);
}

export function ensureDataDirs(): void {
  fs.mkdirSync(getItemsRootDir(), { recursive: true });
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "item";
}

export function sanitizeFilename(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  const base = path.basename(originalName, path.extname(originalName));
  const safeBase =
    base
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "archivo";
  return `${safeBase}${ext}`;
}

export function getUniqueFilename(dir: string, originalName: string): string {
  const candidate = sanitizeFilename(originalName);
  if (!fs.existsSync(path.join(dir, candidate))) {
    return candidate;
  }
  const ext = path.extname(candidate);
  const base = path.basename(candidate, ext);
  let counter = 2;
  while (fs.existsSync(path.join(dir, `${base}-${counter}${ext}`))) {
    counter += 1;
  }
  return `${base}-${counter}${ext}`;
}

const MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".m4v": "video/x-m4v",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
  ".gp": "application/octet-stream",
  ".gp3": "application/octet-stream",
  ".gp4": "application/octet-stream",
  ".gp5": "application/octet-stream",
  ".gpx": "application/octet-stream",
  ".ptb": "application/octet-stream",
  ".tg": "application/octet-stream",
};

export function inferMimeType(filename: string, provided?: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  if (provided && provided !== "application/octet-stream") return provided;
  return "application/octet-stream";
}

export function classifyAttachment(filename: string, mimeType: string): AttachmentKind {
  const ext = path.extname(filename).toLowerCase();
  if ([".mp4", ".webm", ".mov", ".mkv", ".m4v"].includes(ext) || mimeType.startsWith("video/")) {
    return "video";
  }
  if (ext === ".pdf" || mimeType === "application/pdf") {
    return "pdf";
  }
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext) || mimeType.startsWith("image/")) {
    return "image";
  }
  if ([".mp3", ".wav", ".ogg", ".m4a", ".flac"].includes(ext) || mimeType.startsWith("audio/")) {
    return "audio";
  }
  if ([".gp", ".gp3", ".gp4", ".gp5", ".gpx", ".ptb", ".tg"].includes(ext)) {
    return "tab";
  }
  return "other";
}

export async function saveStreamToDisk(
  slug: string,
  originalName: string,
  providedMimeType: string | undefined,
  webStream: ReadableStream<Uint8Array>
): Promise<{
  filename: string;
  original_name: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
}> {
  const dir = getItemDir(slug);
  fs.mkdirSync(dir, { recursive: true });
  const filename = getUniqueFilename(dir, originalName);
  const fullPath = path.join(dir, filename);

  try {
    const nodeReadable = Readable.fromWeb(
      webStream as unknown as NodeWebReadableStream<Uint8Array>
    );
    const writeStream = fs.createWriteStream(fullPath);
    await pipeline(nodeReadable, writeStream);
  } catch (err) {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    throw err;
  }

  const stat = fs.statSync(fullPath);
  const mimeType = inferMimeType(filename, providedMimeType);
  const kind = classifyAttachment(filename, mimeType);
  return {
    filename,
    original_name: originalName,
    mime_type: mimeType,
    kind,
    size_bytes: stat.size,
  };
}

export async function saveUploadedFile(
  slug: string,
  file: File
): Promise<{
  filename: string;
  original_name: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
}> {
  return saveStreamToDisk(slug, file.name, file.type, file.stream());
}

export function deleteStoredFile(slug: string, filename: string): void {
  const fullPath = path.join(getItemDir(slug), path.basename(filename));
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

export function deleteItemDirectory(slug: string): void {
  const dir = getItemDir(slug);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function resolveSafeFilePath(slug: string, filename: string): string | null {
  const safeSlug = path.basename(slug);
  const safeFile = path.basename(filename);
  const root = path.resolve(getItemsRootDir());
  const target = path.resolve(root, safeSlug, safeFile);
  if (!target.startsWith(root + path.sep)) return null;
  return target;
}

/* ==================== STAGED INSTANT UPLOADS ==================== */

export function getStagedRootDir(): string {
  return path.join(getDataDir(), "tmp");
}

export function getUserStagedDir(userId: number): string {
  return path.join(getStagedRootDir(), `u-${userId}`);
}

export function cleanupOldStagedFiles(maxAgeMs = 24 * 60 * 60 * 1000): void {
  const root = getStagedRootDir();
  if (!fs.existsSync(root)) return;
  const cutoff = Date.now() - maxAgeMs;
  try {
    for (const userEntry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!userEntry.isDirectory()) continue;
      const userDir = path.join(root, userEntry.name);
      for (const fileEntry of fs.readdirSync(userDir, { withFileTypes: true })) {
        if (!fileEntry.isFile()) continue;
        const full = path.join(userDir, fileEntry.name);
        try {
          const stat = fs.statSync(full);
          if (stat.mtimeMs < cutoff) fs.unlinkSync(full);
        } catch {
          // ignore race
        }
      }
    }
  } catch {
    // ignore
  }
}

export async function saveStagedStream(
  userId: number,
  originalName: string,
  providedMimeType: string | undefined,
  webStream: ReadableStream<Uint8Array>
): Promise<{
  stagedId: string;
  original_name: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
}> {
  cleanupOldStagedFiles();
  const dir = getUserStagedDir(userId);
  fs.mkdirSync(dir, { recursive: true });

  const safeName = sanitizeFilename(originalName);
  const stagedId = `${crypto.randomUUID()}__${safeName}`;
  const fullPath = path.join(dir, stagedId);

  try {
    const nodeReadable = Readable.fromWeb(
      webStream as unknown as NodeWebReadableStream<Uint8Array>
    );
    const writeStream = fs.createWriteStream(fullPath);
    await pipeline(nodeReadable, writeStream);
  } catch (err) {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    throw err;
  }

  const stat = fs.statSync(fullPath);
  const mimeType = inferMimeType(safeName, providedMimeType);
  const kind = classifyAttachment(safeName, mimeType);
  return {
    stagedId,
    original_name: originalName,
    mime_type: mimeType,
    kind,
    size_bytes: stat.size,
  };
}

export function deleteStagedFile(userId: number, stagedId: string): boolean {
  const safeId = path.basename(stagedId);
  const dir = path.resolve(getUserStagedDir(userId));
  const fullPath = path.resolve(dir, safeId);
  if (!fullPath.startsWith(dir + path.sep)) return false;
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
    return true;
  }
  return false;
}

export function promoteStagedFileToItem(
  userId: number,
  stagedId: string,
  originalName: string,
  providedMimeType: string | undefined,
  slug: string
): {
  filename: string;
  original_name: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
} | null {
  const safeId = path.basename(stagedId);
  const userDir = path.resolve(getUserStagedDir(userId));
  const srcPath = path.resolve(userDir, safeId);
  if (!srcPath.startsWith(userDir + path.sep) || !fs.existsSync(srcPath)) {
    return null;
  }

  const destDir = getItemDir(slug);
  fs.mkdirSync(destDir, { recursive: true });
  const filename = getUniqueFilename(destDir, originalName);
  const destPath = path.join(destDir, filename);

  try {
    fs.renameSync(srcPath, destPath);
  } catch {
    fs.copyFileSync(srcPath, destPath);
    fs.unlinkSync(srcPath);
  }

  const stat = fs.statSync(destPath);
  const mimeType = inferMimeType(filename, providedMimeType);
  const kind = classifyAttachment(filename, mimeType);
  return {
    filename,
    original_name: originalName,
    mime_type: mimeType,
    kind,
    size_bytes: stat.size,
  };
}
