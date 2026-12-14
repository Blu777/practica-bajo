import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { countUsers } from "@/lib/db";
import { AuthForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }
  return <AuthForm mode="register" isFirstUser={countUsers() === 0} />;
}
