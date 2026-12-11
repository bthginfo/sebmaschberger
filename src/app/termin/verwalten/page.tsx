import type { Metadata } from "next";
import { ManageAppointment } from "@/components/site/appointment-booking";
import { preloadWorkspaceFont } from "@/lib/font-preload";
export const metadata: Metadata = {
  title: "Termin verwalten",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function Manage() {
  preloadWorkspaceFont();
  return <ManageAppointment language="de" />;
}
