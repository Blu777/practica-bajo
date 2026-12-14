import crypto from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ensureDataDirs, getDataDir, slugify } from "./storage";
import type {
  Attachment,
  AuthUser,
  ItemStatus,
  ItemType,
  StudyItem,
  TimestampMarker,
  UserRole,
} from "./types";
import { seedInitialDataIfEmpty } from "./seed";

const globalForDb = globalThis as unknown as {
  __practicaBajoDb?: DatabaseSync;
  __practicaBajoSeeded?: boolean;
};

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'ejercicio',
      status TEXT NOT NULL DEFAULT 'por_ver',
      tags TEXT NOT NULL DEFAULT '[]',
      bpm_current INTEGER,
      bpm_target INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      youtube_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      kind TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS timestamps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      seconds REAL NOT NULL,
      label TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_item_id ON attachments(item_id);
    CREATE INDEX IF NOT EXISTS idx_timestamps_item_id ON timestamps(item_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  `);

  // Safe non-destructive migration for existing databases without items.user_id
  const columns = db.prepare(`PRAGMA table_info(items)`).all() as Array<{ name: string }>;
  const hasUserId = columns.some((c) => c.name === "user_id");
  if (!hasUserId) {
    db.exec(`ALTER TABLE items ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_items_user_id ON items(user_id);`);
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__practicaBajoDb) {
    ensureDataDirs();
    const dbPath = path.join(getDataDir(), "db.sqlite");
    const db = new DatabaseSync(dbPath);
    initSchema(db);
    globalForDb.__practicaBajoDb = db;
  }
  if (!globalForDb.__practicaBajoSeeded) {
    globalForDb.__practicaBajoSeeded = true;
    const userCount = (
      globalForDb.__practicaBajoDb.prepare(`SELECT COUNT(*) as count FROM users`).get() as {
        count: number;
      }
    ).count;
    if (userCount === 0) {
      seedInitialDataIfEmpty(globalForDb.__practicaBajoDb);
    }
  }
  return globalForDb.__practicaBajoDb;
}

/* ==================== USERS & SESSIONS ==================== */

interface RawUserRow {
  id: number;
  username: string;
  password_hash: string;
  role: string;
  created_at: string;
}

export function countUsers(): number {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as count FROM users`).get() as { count: number };
  return row.count;
}

export function getUserWithHashByUsername(
  username: string
): (AuthUser & { password_hash: string }) | null {
  const db = getDb();
  const normalized = username.trim().toLowerCase();
  const row = db
    .prepare(`SELECT id, username, password_hash, role, created_at FROM users WHERE username = ?`)
    .get(normalized) as unknown as RawUserRow | undefined;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    password_hash: row.password_hash,
    role: (row.role === "admin" ? "admin" : "user") as UserRole,
    created_at: row.created_at,
  };
}

export function getUserById(id: number): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT id, username, role, created_at FROM users WHERE id = ?`)
    .get(id) as unknown as Omit<RawUserRow, "password_hash"> | undefined;
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    role: (row.role === "admin" ? "admin" : "user") as UserRole,
    created_at: row.created_at,
  };
}

export function createUser(username: string, passwordHash: string): AuthUser {
  const db = getDb();
  const normalized = username.trim().toLowerCase();
  const isFirstUser = countUsers() === 0;
  const role: UserRole = isFirstUser ? "admin" : "user";
  const now = new Date().toISOString();

  const res = db
    .prepare(
      `INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)`
    )
    .run(normalized, passwordHash, role, now);
  const userId = Number(res.lastInsertRowid);

  // Assign any pre-existing legacy items (user_id IS NULL) to the first registered user
  if (isFirstUser) {
    db.prepare(`UPDATE items SET user_id = ? WHERE user_id IS NULL`).run(userId);
  }

  return {
    id: userId,
    username: normalized,
    role,
    created_at: now,
  };
}

const SESSION_DAYS = 30;

export function createSession(userId: number): { token: string; expires_at: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86400_000).toISOString();

  // Opportunistic cleanup of expired sessions
  db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).run(now.toISOString());

  db.prepare(
    `INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`
  ).run(token, userId, expiresAt, now.toISOString());

  return { token, expires_at: expiresAt };
}

export function getSessionUser(token: string): AuthUser | null {
  if (!token || token.length < 16) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.role, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as unknown as
    | { id: number; username: string; role: string; created_at: string; expires_at: string }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    role: (row.role === "admin" ? "admin" : "user") as UserRole,
    created_at: row.created_at,
  };
}

export function deleteSession(token: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}

/* ==================== STUDY ITEMS ==================== */

interface RawItemRow {
  id: number;
  user_id: number | null;
  slug: string;
  title: string;
  type: string;
  status: string;
  tags: string;
  bpm_current: number | null;
  bpm_target: number | null;
  notes: string;
  youtube_url: string | null;
  created_at: string;
  updated_at: string;
}

function hydrateItem(db: DatabaseSync, row: RawItemRow): StudyItem {
  const rawAttachments = db
    .prepare(
      `SELECT id, item_id, filename, original_name, mime_type, kind, size_bytes, created_at
       FROM attachments WHERE item_id = ? ORDER BY id ASC`
    )
    .all(row.id) as unknown as Attachment[];
  const attachments: Attachment[] = rawAttachments.map((a) => ({ ...a }));

  const rawTimestamps = db
    .prepare(
      `SELECT id, item_id, seconds, label, created_at
       FROM timestamps WHERE item_id = ? ORDER BY seconds ASC, id ASC`
    )
    .all(row.id) as unknown as TimestampMarker[];
  const timestamps: TimestampMarker[] = rawTimestamps.map((t) => ({ ...t }));

  let parsedTags: string[] = [];
  try {
    const raw = JSON.parse(row.tags);
    if (Array.isArray(raw)) {
      parsedTags = raw.map((t) => String(t).trim()).filter(Boolean);
    }
  } catch {
    parsedTags = [];
  }

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    type: row.type as ItemType,
    status: row.status as ItemStatus,
    tags: parsedTags,
    bpm_current: row.bpm_current,
    bpm_target: row.bpm_target,
    notes: row.notes || "",
    youtube_url: row.youtube_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
    attachments,
    timestamps,
  };
}

export function listItemsForUser(userId: number): StudyItem[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM items WHERE user_id = ? ORDER BY updated_at DESC, id DESC`)
    .all(userId) as unknown as RawItemRow[];

  if (rows.length === 0) return [];

  const allAttachments = (
    db
      .prepare(
        `SELECT a.id, a.item_id, a.filename, a.original_name, a.mime_type, a.kind, a.size_bytes, a.created_at
         FROM attachments a
         JOIN items i ON i.id = a.item_id
         WHERE i.user_id = ?
         ORDER BY a.id ASC`
      )
      .all(userId) as unknown as Attachment[]
  ).map((a) => ({ ...a }));

  const allTimestamps = (
    db
      .prepare(
        `SELECT t.id, t.item_id, t.seconds, t.label, t.created_at
         FROM timestamps t
         JOIN items i ON i.id = t.item_id
         WHERE i.user_id = ?
         ORDER BY t.seconds ASC, t.id ASC`
      )
      .all(userId) as unknown as TimestampMarker[]
  ).map((t) => ({ ...t }));

  const attByItem = new Map<number, Attachment[]>();
  for (const att of allAttachments) {
    const list = attByItem.get(att.item_id) ?? [];
    list.push(att);
    attByItem.set(att.item_id, list);
  }

  const tsByItem = new Map<number, TimestampMarker[]>();
  for (const ts of allTimestamps) {
    const list = tsByItem.get(ts.item_id) ?? [];
    list.push(ts);
    tsByItem.set(ts.item_id, list);
  }

  return rows.map((row) => {
    let parsedTags: string[] = [];
    try {
      const raw = JSON.parse(row.tags);
      if (Array.isArray(raw)) {
        parsedTags = raw.map((t) => String(t).trim()).filter(Boolean);
      }
    } catch {
      parsedTags = [];
    }
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      type: row.type as ItemType,
      status: row.status as ItemStatus,
      tags: parsedTags,
      bpm_current: row.bpm_current,
      bpm_target: row.bpm_target,
      notes: row.notes || "",
      youtube_url: row.youtube_url,
      created_at: row.created_at,
      updated_at: row.updated_at,
      attachments: attByItem.get(row.id) ?? [],
      timestamps: tsByItem.get(row.id) ?? [],
    };
  });
}

export function getItemByIdForUser(id: number, userId: number): StudyItem | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM items WHERE id = ? AND user_id = ?`)
    .get(id, userId) as unknown as RawItemRow | undefined;
  return row ? hydrateItem(db, row) : null;
}

export function getItemBySlugForUser(slug: string, userId: number): StudyItem | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM items WHERE slug = ? AND user_id = ?`)
    .get(slug, userId) as unknown as RawItemRow | undefined;
  return row ? hydrateItem(db, row) : null;
}

export function userOwnsSlug(slug: string, userId: number): boolean {
  const db = getDb();
  const row = db
    .prepare(`SELECT id FROM items WHERE slug = ? AND user_id = ?`)
    .get(slug, userId) as { id: number } | undefined;
  return Boolean(row);
}

export function generateUniqueSlug(title: string): string {
  const db = getDb();
  const base = slugify(title);
  let candidate = base;
  let counter = 2;
  const check = db.prepare(`SELECT id FROM items WHERE slug = ?`);
  while (check.get(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export interface CreateItemInput {
  title: string;
  type: ItemType;
  status: ItemStatus;
  tags: string[];
  bpm_current?: number | null;
  bpm_target?: number | null;
  notes?: string;
  youtube_url?: string | null;
}

export function createItem(input: CreateItemInput, userId: number): StudyItem {
  const db = getDb();
  const slug = generateUniqueSlug(input.title);
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO items (user_id, slug, title, type, status, tags, bpm_current, bpm_target, notes, youtube_url, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    userId,
    slug,
    input.title.trim(),
    input.type,
    input.status,
    JSON.stringify(input.tags),
    input.bpm_current ?? null,
    input.bpm_target ?? null,
    input.notes ?? "",
    input.youtube_url?.trim() || null,
    now,
    now
  );
  return getItemByIdForUser(Number(result.lastInsertRowid), userId)!;
}

export interface UpdateItemInput {
  title?: string;
  type?: ItemType;
  status?: ItemStatus;
  tags?: string[];
  bpm_current?: number | null;
  bpm_target?: number | null;
  notes?: string;
  youtube_url?: string | null;
}

export function updateItemForUser(
  id: number,
  userId: number,
  input: UpdateItemInput
): StudyItem | null {
  const db = getDb();
  const existing = getItemByIdForUser(id, userId);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE items
    SET title = ?,
        type = ?,
        status = ?,
        tags = ?,
        bpm_current = ?,
        bpm_target = ?,
        notes = ?,
        youtube_url = ?,
        updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    input.title !== undefined ? input.title.trim() : existing.title,
    input.type ?? existing.type,
    input.status ?? existing.status,
    JSON.stringify(input.tags ?? existing.tags),
    input.bpm_current !== undefined ? input.bpm_current : existing.bpm_current,
    input.bpm_target !== undefined ? input.bpm_target : existing.bpm_target,
    input.notes !== undefined ? input.notes : existing.notes,
    input.youtube_url !== undefined ? input.youtube_url?.trim() || null : existing.youtube_url,
    now,
    id,
    userId
  );

  return getItemByIdForUser(id, userId);
}

export function deleteItemForUser(id: number, userId: number): StudyItem | null {
  const db = getDb();
  const existing = getItemByIdForUser(id, userId);
  if (!existing) return null;
  db.prepare(`DELETE FROM items WHERE id = ? AND user_id = ?`).run(id, userId);
  return existing;
}

export function addAttachment(
  itemId: number,
  data: {
    filename: string;
    original_name: string;
    mime_type: string;
    kind: string;
    size_bytes: number;
  }
): Attachment {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      itemId,
      data.filename,
      data.original_name,
      data.mime_type,
      data.kind,
      data.size_bytes,
      now
    );
  db.prepare(`UPDATE items SET updated_at = ? WHERE id = ?`).run(now, itemId);
  const row = db
    .prepare(`SELECT * FROM attachments WHERE id = ?`)
    .get(Number(res.lastInsertRowid)) as unknown as Attachment;
  return { ...row };
}

export function removeAttachment(attachmentId: number): Attachment | null {
  const db = getDb();
  const att = db
    .prepare(`SELECT * FROM attachments WHERE id = ?`)
    .get(attachmentId) as unknown as Attachment | undefined;
  if (!att) return null;
  db.prepare(`DELETE FROM attachments WHERE id = ?`).run(attachmentId);
  db.prepare(`UPDATE items SET updated_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    att.item_id
  );
  return { ...att };
}

export function addTimestamp(itemId: number, seconds: number, label: string): TimestampMarker {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(`INSERT INTO timestamps (item_id, seconds, label, created_at) VALUES (?, ?, ?, ?)`)
    .run(itemId, Math.max(0, seconds), label.trim(), now);
  const row = db
    .prepare(`SELECT * FROM timestamps WHERE id = ?`)
    .get(Number(res.lastInsertRowid)) as unknown as TimestampMarker;
  return { ...row };
}

export function removeTimestampForItem(timestampId: number, itemId: number): boolean {
  const db = getDb();
  const res = db
    .prepare(`DELETE FROM timestamps WHERE id = ? AND item_id = ?`)
    .run(timestampId, itemId);
  return Number(res.changes) > 0;
}
