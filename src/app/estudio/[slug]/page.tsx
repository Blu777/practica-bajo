import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { countUsers, getItemBySlugForUser } from "@/lib/db";
import { StudyWorkspace } from "@/components/StudyWorkspace";

export const dynamic = "force-dynamic";

export default async function StudyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(countUsers() === 0 ? "/registro" : "/login");
  }
  const { slug } = await params;
  const item = getItemBySlugForUser(decodeURIComponent(slug), user.id);
  if (!item) {
    notFound();
  }
  return <StudyWorkspace initialItem={item} />;
}
