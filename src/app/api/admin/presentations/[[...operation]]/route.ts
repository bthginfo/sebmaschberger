import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { AppError, rateLimit } from "@/lib/db";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import {
  MAX_ASSET_BYTES,
  MAX_SCRIPT_BYTES,
  accessInputSchema,
  assetUploadSchema,
  commentInputSchema,
  createSchema,
  linkInputSchema,
  personIdFor,
  presenceSchema,
  presentationIdSchema,
  saveSchema,
  titleSchema,
} from "@/lib/presentations/model";
import { studioLanguage } from "@/lib/site-languages";
import { pickedMedia } from "@/lib/presentations/media";
import { aiPromptParts } from "@/lib/presentations/agent";
import { aiConnection } from "@/lib/presentations/connection";
import { offlineStudio } from "@/lib/presentations/offline";
import {
  addComment,
  changeComment,
  createLink,
  createPresentation,
  deletePresentation,
  duplicatePresentation,
  getPresentation,
  getVersion,
  listComments,
  listLinks,
  listPresentations,
  listVersions,
  peopleOf,
  presentationAssets,
  presentationThumbnail,
  reportPresence,
  requirePresentationStudio,
  restoreVersion,
  revokeLink,
  savePresentation,
  saveVersion,
  scriptExport,
  setAccess,
  updatePresentation,
  uploadPresentationAsset,
  type Actor,
} from "@/lib/presentations/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Presentation Studio API for signed-in CMS users (owner and editorial team; per presentation: manage, edit or view).
// With the module switched off every address answers 404. Writes check origin, size, rate and, for saves, the revision
// the browser started from (merged slide by slide, see src/lib/presentations/merge.ts).
const roles = ["owner", "editor"] as const;
const id = presentationIdSchema;

async function actor(): Promise<Actor & { kind: "admin" }> {
  const session = await requireAdmin(roles);
  return {
    kind: "admin",
    person: { id: personIdFor(session), name: session.name || (session.accountId ? session.accountId : "Inhaber") },
    siteRole: session.role ?? "owner",
  };
}

function download(file: { name: string; type: string; body: string }) {
  return new Response(file.body, {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition": `attachment; filename="${file.name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const route = handler(async (request: Request) => {
  const read = request.method === "GET" || request.method === "HEAD";
  if (!read) sameOrigin(request);
  const config = await requirePresentationStudio();
  const who = await actor();
  const url = new URL(request.url);
  const operation = url.pathname.replace(/^\/api\/admin\/presentations\/?/, "").replace(/\/$/, "");
  const param = (name: string) => url.searchParams.get(name) ?? "";
  if (read) {
    if (!operation)
      return json({
        presentations: await listPresentations(who),
        people: await peopleOf(),
        me: who.person,
        siteRole: who.siteRole,
        ai: await aiConnection(who.siteRole),
        // What a new presentation starts in: the website's language, not the order of two languages.
        language: studioLanguage(config),
      });
    if (operation === "item")
      return json({
        presentation: await getPresentation(param("id"), who),
        ...(param("people") ? { people: await peopleOf(), me: who.person } : {}),
      });
    if (operation === "assets")
      return json(
        await presentationAssets(
          param("id"),
          param("names").split(",").filter(Boolean),
          who,
          param("version") || undefined,
        ),
      );
    if (operation === "thumbnail") {
      const picture = await presentationThumbnail(param("id"), who);
      if (!picture) throw new AppError("Diese Präsentation hat noch kein Vorschaubild.", 404);
      // The address carries the picture's revision (v=…), so the browser may keep it.
      return new Response(new Uint8Array(picture.bytes), {
        headers: {
          "Content-Type": picture.type,
          "Cache-Control": "private, max-age=86400",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (operation === "versions") return json({ versions: await listVersions(param("id"), who) });
    if (operation === "version") {
      const version = await getVersion(param("id"), param("version"), who);
      return json({ version: { ...version, assets: Object.keys(version.assets) } });
    }
    if (operation === "comments") return json({ comments: await listComments(param("id"), who) });
    if (operation === "links") return json({ links: await listLinks(param("id"), who) });
    if (operation === "export")
      return download(await scriptExport(param("id"), param("format") === "md" ? "md" : "txt", who));
    if (operation === "guide") return json(await aiPromptParts(param("lang") === "en" ? "en" : "de"));
    if (operation === "offline") {
      // The offline studio in the website's brand with the start deck or a blank title slide: brand and deck only, no
      // presentations, people or settings, and no host connection (opens by double-click, works without internet).
      await rateLimit(ipKey(request, "presentation-offline"), 30, 60);
      const response = download(await offlineStudio(param("deck") === "blank" ? "blank" : "start"));
      response.headers.set("Content-Security-Policy", "sandbox; default-src 'none'");
      return response;
    }
    throw new AppError("Diese Funktion wurde nicht gefunden.", 404);
  }
  if (operation === "presence") {
    await rateLimit(ipKey(request, "presentation-presence"), 240, 60);
    return json(await reportPresence(presenceSchema.parse(await readJson(request, 2000)), who));
  }
  await rateLimit(ipKey(request, "presentation-studio"), 180, 60);
  if (request.method === "POST" && !operation) {
    const input = createSchema.parse(await readJson(request, MAX_SCRIPT_BYTES + 4000));
    return json({ presentation: await createPresentation(input, who) }, 201);
  }
  if (request.method === "PUT" && operation === "item") {
    const input = saveSchema.parse(await readJson(request, MAX_SCRIPT_BYTES * 1.2 + 8000));
    const result = await savePresentation(input, who);
    return json(result, result.ok ? 200 : 409);
  }
  if (request.method === "POST" && operation === "asset") {
    await rateLimit(ipKey(request, "presentation-asset"), 120, 60);
    return json(
      {
        asset: await uploadPresentationAsset(
          assetUploadSchema.parse(await readJson(request, Math.ceil(MAX_ASSET_BYTES * 1.37) + 2000)),
          who,
        ),
      },
      201,
    );
  }
  if (request.method === "POST" && operation === "media") {
    const input = z
      .object({ id, src: z.string().min(1).max(2000) })
      .strict()
      .parse(await readJson(request, 4000));
    await getPresentation(input.id, who);
    return json(await pickedMedia(input.src));
  }
  if (request.method === "PATCH" && !operation) {
    const input = z
      .object({
        id,
        title: titleSchema.optional(),
        archived: z.boolean().optional(),
        brand: z.enum(["live", "pinned"]).optional(),
        thumbnail: z
          .object({ data: z.string().max(90_000), revision: z.number().int().min(0) })
          .strict()
          .optional(),
      })
      .strict()
      .parse(await readJson(request, 100_000));
    return json({ presentation: await updatePresentation(input, who) });
  }
  if (request.method === "POST" && operation === "duplicate") {
    const input = z
      .object({ id, label: z.string().trim().min(1).max(20).optional() })
      .strict()
      .parse(await readJson(request, 2000));
    return json({ presentation: await duplicatePresentation(input.id, input.label ?? "Kopie", who) }, 201);
  }
  if (request.method === "DELETE" && !operation) {
    const input = z
      .object({ id, confirm: z.string().max(200) })
      .strict()
      .parse(await readJson(request, 2000));
    await deletePresentation(input.id, input.confirm, who);
    return json({ ok: true });
  }
  if (request.method === "POST" && operation === "versions") {
    const input = z
      .object({ id, label: z.string().trim().max(80) })
      .strict()
      .parse(await readJson(request, 2000));
    return json({ version: await saveVersion(input.id, input.label, who) }, 201);
  }
  if (request.method === "POST" && operation === "restore") {
    const input = z
      .object({ id, version: z.string().max(60), base: z.number().int().min(1) })
      .strict()
      .parse(await readJson(request, 2000));
    return json(await restoreVersion(input.id, input.version, input.base, who));
  }
  if (operation === "comments") {
    if (request.method === "POST")
      return json({ comment: await addComment(commentInputSchema.parse(await readJson(request, 6000)), who) }, 201);
    if (request.method === "PATCH") {
      const input = z
        .object({ id, comment: z.uuid(), resolved: z.boolean() })
        .strict()
        .parse(await readJson(request, 2000));
      return json({ comments: await changeComment(input, who) });
    }
    if (request.method === "DELETE") {
      const input = z
        .object({ id, comment: z.uuid() })
        .strict()
        .parse(await readJson(request, 2000));
      return json({ comments: await changeComment({ ...input, remove: true }, who) });
    }
  }
  if (operation === "links") {
    if (request.method === "POST")
      return json(await createLink(linkInputSchema.parse(await readJson(request, 2000)), who), 201);
    if (request.method === "DELETE") {
      const input = z
        .object({ id, link: z.uuid() })
        .strict()
        .parse(await readJson(request, 2000));
      await revokeLink(input.id, input.link, who);
      return json({ ok: true });
    }
  }
  if (request.method === "PATCH" && operation === "access")
    return json({ access: await setAccess(accessInputSchema.parse(await readJson(request, 8000)), who) });
  throw new AppError("Diese Funktion wurde nicht gefunden.", 404);
});

export { route as GET, route as HEAD, route as POST, route as PUT, route as PATCH, route as DELETE };
