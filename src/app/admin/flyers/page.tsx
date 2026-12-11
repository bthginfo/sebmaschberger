import { notFound, redirect } from "next/navigation";
import { adminMetadata } from "@/lib/admin-i18n/server";
import { getSession } from "@/lib/auth";
import { getDraftConfig } from "@/lib/db";
import { flyerStudioEnabledIn } from "@/lib/flyers/enabled";
import { AdminApp } from "@/components/admin/admin-app";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return adminMetadata("/admin/flyers");
}

/** The Flyer Studio exists only while the saved draft switches the module on; otherwise this address is a 404. */
export default async function FlyerStudioPage() {
  if (!flyerStudioEnabledIn(await getDraftConfig())) notFound();
  const session = await getSession();
  if (!session?.role) redirect("/admin/login");
  if (session.role !== "owner" && session.role !== "editor") redirect("/admin");
  return <AdminApp initialView="flyers" role={session.role} />;
}
