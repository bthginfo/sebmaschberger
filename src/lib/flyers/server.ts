import "server-only";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { AppError, deleteRecord, getDraftConfig, getRecord, listRecords, setRecord, updateExistingRecord } from "../db";
import { noteActivity } from "../team/activity";
import type { AdminSession } from "../auth-session";
import { flyerStudioEnabledIn } from "./enabled";
import { FLYER_FONT_IDS } from "./fonts";
import {
  documentSchema,
  isAllowedImageSource,
  projectNameSchema,
  summary,
  type FlyerDocument,
  type FlyerProject,
  type FlyerSummary,
} from "./schema";

// The Flyer Studio's storage: one record per flyer in the collection "flyers" of ws_records. No schema change, no
// migration. Every write checks that the module is switched on in the saved draft; the route checks session and origin.

export const flyerCollection = "flyers";
export const MAX_DOCUMENT_BYTES = 1_500_000;
const now = () => new Date().toISOString();
export const flyerIdSchema = z.uuid();

export { flyerStudioEnabledIn };
/** The module is off unless the saved draft switches it on. Off means: no route, no data, no fonts. */
export async function requireFlyerStudio(): Promise<void> {
  if (!flyerStudioEnabledIn(await getDraftConfig()))
    throw new AppError("Das Flyer Studio ist für diese Website nicht aktiviert.", 404);
}

async function existing(id: string): Promise<FlyerProject> {
  const project = await getRecord<FlyerProject>(flyerCollection, flyerIdSchema.parse(id));
  if (!project) throw gone();
  return project;
}

export async function listFlyers(): Promise<FlyerSummary[]> {
  return (await listRecords<FlyerProject>(flyerCollection))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 500)
    .map(summary);
}
export const loadFlyer = (id: string) => existing(id);

const actorName = (actor: Pick<AdminSession, "name">) => actor.name || "Inhaber";

export async function createFlyer(
  input: { name: string; doc: unknown; templateId?: string; language?: "de" | "en" },
  actor: Pick<AdminSession, "name">,
): Promise<FlyerProject> {
  const at = now();
  const project: FlyerProject = {
    id: randomUUID(),
    name: projectNameSchema.parse(input.name),
    doc: documentSchema.parse(input.doc) as FlyerDocument,
    revision: 1,
    ...(input.templateId ? { templateId: input.templateId } : {}),
    ...(input.language ? { language: input.language } : {}),
    createdAt: at,
    updatedAt: at,
    createdByName: actorName(actor),
    updatedByName: actorName(actor),
  };
  await setRecord(flyerCollection, project.id, project);
  await noteActivity(actor, "flyer.created", project.id);
  return project;
}

const gone = () =>
  new AppError("Dieser Flyer ist nicht mehr vorhanden. Möglicherweise wurde er inzwischen gelöscht.", 404);
const changedMeanwhile = (previous: FlyerProject) =>
  new AppError(
    "Dieser Flyer wurde inzwischen von {name} geändert. Laden Sie den aktuellen Stand oder speichern Sie Ihre Fassung bewusst darüber.",
    409,
    [
      {
        message:
          "Dieser Flyer wurde inzwischen von {name} geändert. Laden Sie den aktuellen Stand oder speichern Sie Ihre Fassung bewusst darüber.",
        values: { name: previous.updatedByName },
      },
    ],
  );

/**
 * Saves the document. A save based on an older revision is refused unless `force` is set deliberately. The revision is
 * compared again inside the write (compare and swap), so of two saves that arrive together on the same revision only
 * one is stored and the other gets the conflict.
 */
export async function saveFlyer(
  input: { id: string; revision: number; name?: string; doc: unknown; force?: boolean },
  actor: Pick<AdminSession, "name">,
): Promise<FlyerProject> {
  const found = await existing(input.id);
  if (!input.force && found.revision !== input.revision) throw changedMeanwhile(found);
  const doc = documentSchema.parse(input.doc) as FlyerDocument;
  const name = input.name === undefined ? undefined : projectNameSchema.parse(input.name);
  const project = await updateExistingRecord<FlyerProject>(flyerCollection, found.id, previous => {
    if (!input.force && previous.revision !== input.revision) throw changedMeanwhile(previous);
    if (doc.type !== previous.doc.type)
      throw new AppError(
        "Das Format eines Flyers lässt sich nachträglich nicht ändern. Legen Sie dafür einen neuen Flyer an.",
      );
    return {
      ...previous,
      name: name ?? previous.name,
      doc,
      revision: previous.revision + 1,
      updatedAt: now(),
      updatedByName: actorName(actor),
    };
  });
  if (!project) throw gone();
  return project;
}

export async function renameFlyer(id: string, name: string, actor: Pick<AdminSession, "name">): Promise<FlyerProject> {
  const next = projectNameSchema.parse(name);
  // Inside the write, so a document saved at the same moment is not replaced by the older copy read here.
  const project = await updateExistingRecord<FlyerProject>(flyerCollection, flyerIdSchema.parse(id), previous => ({
    ...previous,
    name: next,
    revision: previous.revision + 1,
    updatedAt: now(),
    updatedByName: actorName(actor),
  }));
  if (!project) throw gone();
  return project;
}

export async function duplicateFlyer(
  id: string,
  copyLabel: string,
  actor: Pick<AdminSession, "name">,
): Promise<FlyerProject> {
  const source = await existing(id);
  return createFlyer(
    {
      name: `${source.name} (${copyLabel})`.slice(0, 120),
      doc: source.doc,
      templateId: source.templateId,
      language: source.language,
    },
    actor,
  );
}

export async function deleteFlyer(id: string, actor: Pick<AdminSession, "name">): Promise<void> {
  const project = await existing(id);
  await deleteRecord(flyerCollection, project.id);
  await noteActivity(actor, "flyer.deleted", project.id);
}

// ---- Fonts ----------------------------------------------------------------------------------------------------------

/** The font files live outside public/, so only this route serves them, and only while the module is on. */
const fontDirectory = path.join(/* turbopackIgnore: true */ process.cwd(), "src", "assets", "flyer-fonts");
const fontIds = FLYER_FONT_IDS.join("|");
const faceFile = new RegExp(`^(?:${fontIds})-[1-9]00-(?:normal|italic)\\.ttf$`);
const previewFile = new RegExp(`^preview/(?:${fontIds})\\.woff2$`);

export async function readFlyerFont(name: string): Promise<Response> {
  const face = faceFile.test(name);
  const preview = previewFile.test(name);
  if (!face && !preview) throw new AppError("Diese Schrift wurde nicht gefunden.", 404);
  let bytes: Buffer;
  try {
    bytes = await readFile(path.join(/* turbopackIgnore: true */ fontDirectory, ...name.split("/")));
  } catch {
    throw new AppError("Diese Schrift wurde nicht gefunden.", 404);
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": face ? "font/ttf" : "font/woff2",
      // Signed-in CMS users only; the files never change under a name (a new subset gets a new deployment and session).
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

// ---- Images -----------------------------------------------------------------------------------------------------------

/** The website's own Blob store host; flyer images come only from there. */
function blobHost(): string | undefined {
  const store = /^vercel_blob_rw_([a-z\d]+)_/i.exec(process.env.BLOB_READ_WRITE_TOKEN || "")?.[1]?.toLowerCase();
  return store ? `${store}.public.blob.vercel-storage.com` : undefined;
}

/**
 * Same-origin copy of a media library image in the Blob store for the PDF export in the browser, in case the store
 * answers without CORS headers. Only the website's own store is reachable; redirects are not followed.
 */
export async function proxyFlyerImage(source: string): Promise<Response> {
  if (!isAllowedImageSource(source) || !source.startsWith("https://"))
    throw new AppError("Dieses Bild kann nicht geladen werden.", 400);
  const url = new URL(source);
  if (url.hostname !== blobHost()) throw new AppError("Dieses Bild kann nicht geladen werden.", 400);
  const response = await fetch(url, { redirect: "error" }).catch(() => null);
  if (!response?.ok) throw new AppError("Das Bild konnte nicht geladen werden. Bitte versuchen Sie es erneut.", 502);
  const type = response.headers.get("content-type") || "";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) throw new AppError("Dieses Bild hat ein unbekanntes Format.", 415);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 25 * 1024 * 1024) throw new AppError("Dieses Bild ist zu groß.", 413);
  return new Response(bytes, {
    headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
