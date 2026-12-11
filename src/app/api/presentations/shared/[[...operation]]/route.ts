import { z } from "zod";
import { AppError, rateLimit } from "@/lib/db";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import { guestActor, guestCookie } from "@/lib/presentations/guest";
import {
  MAX_ASSET_BYTES,
  MAX_SCRIPT_BYTES,
  assetUploadSchema,
  presenceSchema,
  saveSchema,
} from "@/lib/presentations/model";
import {
  getPresentation,
  guestPersonId,
  guestView,
  linkGrant,
  presentationAssets,
  reportPresence,
  requirePresentationStudio,
  savePresentation,
  uploadPresentationAsset,
} from "@/lib/presentations/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Share links of the Presentation Studio: guests without a CMS account. `access` exchanges the secret from the link's
// address fragment (never sent in a URL) for an httpOnly cookie of this presentation; everything else needs that cookie
// and the link still active (expiry and revocation are checked on every request). Edit links may save, view links not.
const route = handler(async (request: Request) => {
  const read = request.method === "GET" || request.method === "HEAD";
  if (!read) sameOrigin(request);
  await requirePresentationStudio();
  const url = new URL(request.url);
  const operation = url.pathname.replace(/^\/api\/presentations\/shared\/?/, "").replace(/\/$/, "");
  if (request.method === "POST" && operation === "access") {
    await rateLimit(ipKey(request, "presentation-link"), 30, 600);
    const { token } = z
      .object({ token: z.string().min(40).max(100) })
      .strict()
      .parse(await readJson(request, 1000));
    const [id, secret, extra] = token.split(".");
    const grant = !extra && id && secret ? await linkGrant(id, secret) : null;
    if (!grant) throw new AppError("Dieser Link ist abgelaufen, wurde widerrufen oder ist unvollständig.", 404);
    const response = json({ path: `/praesentation/${id}` });
    response.cookies.set(guestCookie(id), secret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: grant.seconds,
    });
    return response;
  }
  if (read) {
    const id = url.searchParams.get("id") ?? "";
    const actor = await guestActor(id);
    if (!actor) throw new AppError("Dieser Link ist abgelaufen oder wurde widerrufen.", 404);
    if (operation === "item")
      return json({
        presentation: guestView(await getPresentation(id, actor)),
        me: { id: guestPersonId(id, actor.person.id), name: actor.person.name },
      });
    if (operation === "assets")
      return json(
        await presentationAssets(id, (url.searchParams.get("names") ?? "").split(",").filter(Boolean), actor),
      );
    throw new AppError("Diese Funktion wurde nicht gefunden.", 404);
  }
  const limit =
    operation === "asset"
      ? Math.ceil(MAX_ASSET_BYTES * 1.37) + 2000
      : operation === "item"
        ? MAX_SCRIPT_BYTES * 1.2 + 8000
        : 2000;
  await rateLimit(
    ipKey(request, operation === "presence" ? "presentation-presence" : "presentation-guest"),
    operation === "presence" ? 240 : 120,
    60,
  );
  const body = (await readJson(request, limit)) as { id?: unknown };
  const actor = await guestActor(typeof body?.id === "string" ? body.id : "");
  if (!actor) throw new AppError("Dieser Link ist abgelaufen oder wurde widerrufen.", 404);
  if (operation === "presence") return json(await reportPresence(presenceSchema.parse(body), actor));
  if (request.method === "PUT" && operation === "item") {
    const result = await savePresentation(saveSchema.parse(body), actor);
    return json(result, result.ok ? 200 : 409);
  }
  if (request.method === "POST" && operation === "asset") {
    // Files cost storage: fewer per address and per link than other writes (the quota per presentation still applies).
    await rateLimit(ipKey(request, "presentation-guest-asset"), 40, 600);
    await rateLimit(`presentation-link-asset:${actor.linkId}`, 120, 3600);
    return json({ asset: await uploadPresentationAsset(assetUploadSchema.parse(body), actor) }, 201);
  }
  throw new AppError("Diese Funktion wurde nicht gefunden.", 404);
});

export { route as GET, route as HEAD, route as POST, route as PUT };
