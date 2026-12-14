import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { AppHeader } from "@/components/AppHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Práctica Bajo — Biblioteca y Estudio Personal",
  description:
    "Organizá tus ejercicios, PDFs de teoría, clases en video, tablaturas, metrónomo, batería y afinador de bajo eléctrico.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-[#0b0d12] text-slate-100 antialiased selection:bg-amber-500/30 selection:text-amber-200">
        <AppHeader user={user} />
        <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
