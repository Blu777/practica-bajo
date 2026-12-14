import { NextResponse } from "next/server";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { createSession, getUserWithHashByUsername } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Ingresá tu usuario y contraseña." },
        { status: 400 }
      );
    }

    const found = getUserWithHashByUsername(username);
    if (!found || !verifyPassword(password, found.password_hash)) {
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 }
      );
    }

    const session = createSession(found.id);
    const user = {
      id: found.id,
      username: found.username,
      role: found.role,
      created_at: found.created_at,
    };

    const res = NextResponse.json({ user }, { status: 200 });
    setSessionCookie(res, session.token, request);
    return res;
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json({ error: "Error al iniciar sesión." }, { status: 500 });
  }
}
