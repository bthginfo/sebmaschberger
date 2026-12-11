import { notFound } from "next/navigation";
import { getDraftConfig } from "@/lib/db";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
import { guestActor } from "@/lib/presentations/guest";
import { getPresentation, guestPersonId, guestView } from "@/lib/presentations/store";
import { SharedPresentation } from "@/components/presentations/shared-presentation";

/** A presentation opened through a share link (the cookie of /praesentation/zugang): view and present, or edit along. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const config = await getDraftConfig();
  if (!presentationStudioEnabledIn(config)) notFound();
  const { id } = await params;
  const actor = await guestActor(id);
  if (!actor) notFound();
  const presentation = await getPresentation(id, actor).catch(() => notFound());
  return (
    <SharedPresentation
      presentation={guestView(presentation)}
      me={{ id: guestPersonId(id, actor.person.id), name: actor.person.name }}
      brand={config.name || "Website"}
    />
  );
}
