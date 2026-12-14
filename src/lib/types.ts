export type ItemType = "ejercicio" | "teoria" | "clase" | "repertorio";

export type ItemStatus = "por_ver" | "practicando" | "dominado";

export type AttachmentKind = "video" | "pdf" | "image" | "audio" | "tab" | "other";

export type UserRole = "admin" | "user";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  created_at: string;
}

export interface Attachment {
  id: number;
  item_id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
  created_at: string;
}

export interface TimestampMarker {
  id: number;
  item_id: number;
  seconds: number;
  label: string;
  created_at: string;
}

export interface StudyItem {
  id: number;
  slug: string;
  title: string;
  type: ItemType;
  status: ItemStatus;
  tags: string[];
  bpm_current: number | null;
  bpm_target: number | null;
  notes: string;
  youtube_url: string | null;
  created_at: string;
  updated_at: string;
  attachments: Attachment[];
  timestamps: TimestampMarker[];
}

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  ejercicio: "Ejercicio",
  teoria: "Teoría",
  clase: "Clase",
  repertorio: "Repertorio",
};

export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {
  por_ver: "Por ver",
  practicando: "Practicando",
  dominado: "Dominado",
};

export const SUGGESTED_TAGS = [
  "Escalas",
  "Slap",
  "Mano derecha",
  "Mano izquierda",
  "Armonía",
  "Lectura",
  "Groove",
  "Funk",
  "Jazz",
  "Técnica",
  "Walking Bass",
  "Ritmo",
];

export function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function parseTimecode(input: string): number | null {
  const parts = input.trim().split(":").map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return null;
}

export function extractYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const v = parsed.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
      if (match?.[1]) return match[1];
    }
  } catch {
    // Fallback regex for partial URLs
  }
  const fallback = trimmed.match(
    /(?:youtube\.com\/watch\?[^#]*v=|youtu\.be\/|youtube\.com\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/
  );
  return fallback?.[1] ?? null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
