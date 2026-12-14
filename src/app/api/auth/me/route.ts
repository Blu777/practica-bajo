import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { countUsers } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user, hasUsers: countUsers() > 0 });
}
