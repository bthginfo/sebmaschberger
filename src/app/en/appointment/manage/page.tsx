import type { Metadata } from "next";
import { ManageAppointment } from "@/components/site/appointment-booking";
import { DocumentLanguage } from "@/components/site/document-language";
import { preloadWorkspaceFont } from "@/lib/font-preload";
export const metadata: Metadata = {
  title: "Manage your appointment",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function Manage() {
  preloadWorkspaceFont();
  return (
    <>
      <DocumentLanguage lang="en" />
      <ManageAppointment language="en" />
    </>
  );
}
