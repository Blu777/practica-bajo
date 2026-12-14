import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentSessionToken } from "@/lib/auth";
import { deleteSession } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = await getCurrentSessionToken();
  if (token) {
    deleteSession(token);
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res, request);
  return res;
}
