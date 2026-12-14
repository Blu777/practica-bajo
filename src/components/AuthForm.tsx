"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Music2, ShieldCheck, User } from "lucide-react";

interface AuthFormProps {
  mode: "login" | "register";
  isFirstUser?: boolean;
}

export function AuthForm({ mode, isFirstUser = false }: AuthFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isRegister && password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isRegister ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo completar la operación.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[72vh] max-w-md flex-col justify-center">
      <div className="rounded-2xl border border-[#232a3d] bg-[#131722] p-6 shadow-2xl sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Music2 className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-100">
            {isRegister ? "Crear cuenta" : "Iniciar sesión"}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {isRegister
              ? "Cada usuario tiene su propia biblioteca, apuntes y progreso de BPM."
              : "Ingresá a tu biblioteca personal de estudio de bajo."}
          </p>
        </div>

        {isRegister && isFirstUser && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Sos el primer usuario: esta cuenta recibirá rol de <strong>administrador</strong> y
              heredará automáticamente los materiales que ya estaban guardados.
            </span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Usuario</label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej: tiago"
                required
                minLength={3}
                maxLength={32}
                className="w-full rounded-xl border border-[#283148] bg-[#0b0d12] py-2.5 pr-3.5 pl-10 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Contraseña</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                required
                minLength={6}
                className="w-full rounded-xl border border-[#283148] bg-[#0b0d12] py-2.5 pr-3.5 pl-10 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500"
              />
            </div>
          </div>

          {isRegister && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Repetir contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repetí tu contraseña"
                  required
                  minLength={6}
                  className="w-full rounded-xl border border-[#283148] bg-[#0b0d12] py-2.5 pr-3.5 pl-10 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-amber-500"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {submitting
              ? isRegister
                ? "Creando cuenta..."
                : "Ingresando..."
              : isRegister
                ? "Crear cuenta"
                : "Iniciar sesión"}
          </button>
        </form>

        <div className="mt-5 border-t border-[#232a3d] pt-4 text-center text-xs text-slate-400">
          {isRegister ? (
            <>
              ¿Ya tenés cuenta?{" "}
              <Link href="/login" className="font-semibold text-amber-400 hover:text-amber-300">
                Iniciar sesión
              </Link>
            </>
          ) : (
            <>
              ¿Todavía no tenés cuenta?{" "}
              <Link href="/registro" className="font-semibold text-amber-400 hover:text-amber-300">
                Registrate acá
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
