import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const row = db.prepare(`SELECT COUNT(*) as count FROM items`).get() as { count: number };
    return NextResponse.json({ ok: true, items: row.count });
  } catch (error) {
    console.error("Healthcheck error:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
