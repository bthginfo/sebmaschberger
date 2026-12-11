import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { AppError, rateLimit } from "@/lib/db";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import {
  MAX_DOCUMENT_BYTES,
  createFlyer,
  deleteFlyer,
  duplicateFlyer,
  flyerIdSchema,
  listFlyers,
  loadFlyer,
  proxyFlyerImage,
  readFlyerFont,
  renameFlyer,
  requireFlyerStudio,
  saveFlyer,
} from "@/lib/flyers/server";
import { projectNameSchema, summary } from "@/lib/flyers/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Flyer Studio API. Every request needs a CMS session of the owner or the editorial team and the module switched on in
// the saved draft; otherwise the route answers 404 as if it did not exist. Writes also check the origin, the size and
// (for saves) the revision the browser started from.
const roles = ["owner", "editor"] as const;
const createSchema = z
  .object({
    name: projectNameSchema,
    doc: z.unknown(),
    templateId: z
      .string()
      .max(60)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    language: z.enum(["de", "en"]).optional(),
  })
  .strict();
const saveSchema = z
  .object({
    id: flyerIdSchema,
    revision: z.number().int().min(0),
    name: projectNameSchema.optional(),
    doc: z.unknown(),
    force: z.boolean().optional(),
  })
  .strict();
const idOnly = z.object({ id: flyerIdSchema }).strict();

const route = handler(async (request: Request) => {
  const read = request.method === "GET" || request.method === "HEAD";
  if (!read) sameOrigin(request);
  await requireFlyerStudio();
  const actor = await requireAdmin(roles);
  const url = new URL(request.url);
  const operation = url.pathname.replace(/^\/api\/admin\/flyers\/?/, "").replace(/\/$/, "");
  if (read) {
    if (operation.startsWith("fonts/")) return readFlyerFont(operation.slice("fonts/".length));
    if (!operation) return json({ flyers: await listFlyers() });
    if (operation === "item") return json({ flyer: await loadFlyer(url.searchParams.get("id") ?? "") });
    if (operation === "asset") return proxyFlyerImage(url.searchParams.get("src") ?? "");
    throw new AppError("Diese Flyer-Funktion wurde nicht gefunden.", 404);
  }
  await rateLimit(ipKey(request, "flyer-studio"), 120, 60);
  if (request.method === "POST" && !operation)
    return json(
      { flyer: await createFlyer(createSchema.parse(await readJson(request, MAX_DOCUMENT_BYTES)), actor) },
      201,
    );
  if (request.method === "PUT" && operation === "item") {
    const project = await saveFlyer(saveSchema.parse(await readJson(request, MAX_DOCUMENT_BYTES)), actor);
    return json({ revision: project.revision, updatedAt: project.updatedAt, name: project.name });
  }
  if (request.method === "PATCH" && !operation) {
    const { id, name } = z
      .object({ id: flyerIdSchema, name: projectNameSchema })
      .strict()
      .parse(await readJson(request, 4000));
    return json({ flyer: summary(await renameFlyer(id, name, actor)) });
  }
  if (request.method === "POST" && operation === "duplicate") {
    const { id, copyLabel } = z
      .object({ id: flyerIdSchema, copyLabel: z.string().trim().min(1).max(20).optional() })
      .strict()
      .parse(await readJson(request, 2000));
    return json({ flyer: summary(await duplicateFlyer(id, copyLabel ?? "Kopie", actor)) }, 201);
  }
  if (request.method === "DELETE" && !operation) {
    await deleteFlyer(idOnly.parse(await readJson(request, 2000)).id, actor);
    return json({ ok: true });
  }
  throw new AppError("Diese Flyer-Funktion wurde nicht gefunden.", 404);
});

export { route as GET, route as HEAD, route as POST, route as PUT, route as PATCH, route as DELETE };
