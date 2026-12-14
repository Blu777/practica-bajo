"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Music2, Sliders, User, X } from "lucide-react";
import type { AuthUser } from "@/lib/types";
import { PracticeTools, type ToolTab } from "./PracticeTools";

interface AppHeaderProps {
  user: AuthUser | null;
}

export function AppHeader({ user }: AppHeaderProps) {
  const router = useRouter();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsTab, setToolsTab] = useState<ToolTab>("afinador");
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const openTools = (tab: ToolTab = "afinador") => {
    setToolsTab(tab);
    setToolsOpen(true);
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#232a3d] bg-[#0b0d12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-slate-100 transition hover:text-amber-400"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <Music2 className="h-4 w-4" />
            </span>
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-bold tracking-tight">Práctica Bajo</span>
              <span className="text-[11px] text-slate-400">Estudio personal</span>
            </div>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => openTools("afinador")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Herramientas</span>
              <span className="hidden text-[10px] text-amber-200/70 md:inline">
                (Afinador · Batería · Metrónomo)
              </span>
            </button>

            {user ? (
              <>
                <Link
                  href="/"
                  className="hidden text-xs text-slate-400 transition hover:text-slate-100 sm:inline-block"
                >
                  Biblioteca
                </Link>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#262e42] bg-[#131722] px-2.5 py-1.5 text-xs text-slate-300">
                  <User className="h-3.5 w-3.5 text-amber-400" />
                  <span className="max-w-[110px] truncate font-medium">{user.username}</span>
                  {user.role === "admin" && (
                    <span className="hidden rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 sm:inline">
                      admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  title="Cerrar sesión"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#262e42] bg-[#131722] px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Salir</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <Link
                  href="/login"
                  className="rounded-xl border border-[#262e42] bg-[#131722] px-3 py-1.5 text-slate-200 transition hover:border-amber-500/40"
                >
                  Iniciar sesión
                </Link>
                <Link
                  href="/registro"
                  className="rounded-xl bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 transition hover:bg-amber-400"
                >
                  Registrarse
                </Link>
              </div>
            )}
          </nav>
        </div>
      </header>

      {/* Global Practice Tools Modal (accessible from any screen) */}
      {toolsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#283148] bg-[#0f131d] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#232a3d] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Herramientas de práctica</h2>
                <p className="text-[11px] text-slate-400">
                  Metrónomo, batería y afinador para bajo (100% Web Audio API)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setToolsOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#1e2638] hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <PracticeTools initialTab={toolsTab} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
