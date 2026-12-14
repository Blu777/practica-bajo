import { NextResponse } from "next/server";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { createSession, createUser, getUserWithHashByUsername } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawUsername = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!USERNAME_RE.test(rawUsername)) {
      return NextResponse.json(
        {
          error:
            "El usuario debe tener entre 3 y 32 caracteres (solo letras, números, punto, guion o guion bajo).",
        },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 6 caracteres." },
        { status: 400 }
      );
    }

    const existing = getUserWithHashByUsername(rawUsername);
    if (existing) {
      return NextResponse.json(
        { error: "Ese nombre de usuario ya está en uso." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const user = createUser(rawUsername, passwordHash);
    const session = createSession(user.id);

    const res = NextResponse.json({ user }, { status: 201 });
    setSessionCookie(res, session.token, request);
    return res;
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json({ error: "No se pudo completar el registro." }, { status: 500 });
  }
}
