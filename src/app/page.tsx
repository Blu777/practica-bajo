import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { countUsers, listItemsForUser } from "@/lib/db";
import { LibraryView } from "@/components/LibraryView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(countUsers() === 0 ? "/registro" : "/login");
  }
  const items = listItemsForUser(user.id);
  return <LibraryView initialItems={items} />;
}
