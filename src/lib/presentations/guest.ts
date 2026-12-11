import "server-only";
import { cookies } from "next/headers";
import { getSession } from "../auth";
import { AppError } from "../db";
import { personIdFor } from "./model";
import { guestPerson, linkGrant, type Actor } from "./store";

// Who is asking for a presentation: a signed-in CMS person (owner, editorial team) or a guest with a share link. The
// link's secret lives in an httpOnly cookie for this presentation only (set by /api/presentations/shared/access).

export const guestCookie = (id: string) => `ws_presentation_${id.replace(/-/g, "")}`;

export async function cmsActor(): Promise<(Actor & { kind: "admin" }) | null> {
  const session = await getSession();
  if (!session?.role || (session.role !== "owner" && session.role !== "editor")) return null;
  return {
    kind: "admin",
    person: { id: personIdFor(session), name: session.name || session.accountId || "Inhaber" },
    siteRole: session.role,
  };
}

export async function guestActor(id: string): Promise<(Actor & { kind: "guest" }) | null> {
  if (!/^[a-f0-9-]{36}$/.test(id)) return null;
  const secret = (await cookies()).get(guestCookie(id))?.value ?? "";
  const grant = secret ? await linkGrant(id, secret) : null;
  return grant
    ? { kind: "guest", person: guestPerson(grant.link), linkId: grant.link.id, role: grant.link.role }
    : null;
}

/** CMS session first, else the share link of this presentation. */
export async function anyActor(id: string): Promise<Actor> {
  const actor = (await cmsActor()) ?? (await guestActor(id));
  if (!actor) throw new AppError("Diese Präsentation ist nicht mehr vorhanden oder nicht freigegeben.", 404);
  return actor;
}
