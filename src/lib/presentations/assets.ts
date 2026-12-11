import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { del, get, put } from "@vercel/blob";
import { AppError, databaseConfigured, deleteRecord, getRecord, mutateRecord, recordParts, setRecord } from "../db";
import { localDataDirectory } from "../database-policy";
import {
  MAX_ASSET_BYTES,
  MAX_PRESENTATION_ASSET_BYTES,
  MAX_RECORD_ASSET_BYTES,
  MAX_RECORD_ASSET_TOTAL_BYTES,
  type AssetRef,
} from "./model";

// Images and videos of presentations, stored privately and by content (sha-256): a duplicated presentation, its
// versions and its merge bases share one copy. Local installations keep the files in `.data/presentation-assets`;
// hosted websites use their private Blob store (PRIVATE_PRESENTATION_BLOB_READ_WRITE_TOKEN, else the private store of
// the Social-Studio) and, without one, the database: metadata in "presentation-assets", bytes in
// "presentation-asset-data", the total of those bytes in "presentation-asset-usage" (checked against
// MAX_RECORD_ASSET_TOTAL_BYTES). Nothing is public: only the module's routes read them.

type Storage = "local" | "blob" | "record";
/** `data`: bytes inside the metadata (database files of early 1.56 builds). `usedAt`: last upload of the same content. */
type AssetRecord = {
  hash: string;
  type: string;
  size: number;
  storage: Storage;
  createdAt: string;
  usedAt?: string;
  data?: string;
};
const COLLECTION = "presentation-assets";
const DATA = "presentation-asset-data";
const USAGE = "presentation-asset-usage";
const hashPattern = /^[a-f0-9]{64}$/;

const blobToken = () =>
  process.env.PRIVATE_PRESENTATION_BLOB_READ_WRITE_TOKEN || process.env.PRIVATE_SOCIAL_BLOB_READ_WRITE_TOKEN || "";
function storageMode(): Storage {
  if (!process.env.VERCEL && !databaseConfigured()) return "local";
  return blobToken() ? "blob" : "record";
}
const localFile = (hash: string) => {
  if (!hashPattern.test(hash)) throw new AppError("Ungültige Datei.", 400);
  return resolve(localDataDirectory(), "presentation-assets", hash);
};
const blobPath = (hash: string) => `presentation-studio/${hash}`;

/** Bytes one presentation may keep, and for files in the database also all presentations together. */
export function assetLimits(): { presentation: number; total?: number; database: boolean } {
  return storageMode() === "record"
    ? { presentation: MAX_RECORD_ASSET_BYTES, total: MAX_RECORD_ASSET_TOTAL_BYTES, database: true }
    : { presentation: MAX_PRESENTATION_ASSET_BYTES, database: false };
}

/** File signatures: the declared type has to match the bytes. */
function matchesType(type: string, bytes: Buffer): boolean {
  const ascii = (start: number, end: number) => bytes.subarray(start, end).toString("latin1");
  switch (type) {
    case "image/png":
      return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/gif":
      return ascii(0, 4) === "GIF8";
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "image/avif":
      return ascii(4, 8) === "ftyp";
    case "image/svg+xml": {
      const text = bytes.subarray(0, 4096).toString("utf8");
      return /<svg[\s>]/i.test(text) && !/<script|\son[a-z]+\s*=|javascript:/i.test(bytes.toString("utf8"));
    }
    case "video/mp4":
    case "video/quicktime":
      return ascii(4, 8) === "ftyp" || ascii(4, 8) === "moov" || ascii(4, 8) === "mdat";
    case "video/webm":
      return bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    case "video/ogg":
      return ascii(0, 4) === "OggS";
    default:
      return false;
  }
}

/** data: URL → type and bytes (base64 or percent-encoded SVG). */
export function decodeDataUrl(value: string): { type: string; bytes: Buffer } {
  const match = /^data:([a-z]+\/[a-z0-9.+-]+)((?:;[a-z-]+=[^;,]*)*)(;base64)?,(.*)$/is.exec(value);
  if (!match) throw new AppError("Diese Datei kann nicht gelesen werden.", 400);
  const type = match[1].toLowerCase();
  const bytes = match[3] ? Buffer.from(match[4], "base64") : Buffer.from(decodeURIComponent(match[4]), "utf8");
  if (!bytes.length) throw new AppError("Diese Datei ist leer.", 400);
  if (bytes.length > MAX_ASSET_BYTES)
    throw new AppError(
      `Bilder und Videos dürfen online höchstens ${Math.round(MAX_ASSET_BYTES / 1048576)} MB groß sein. Bitte kleiner speichern oder kürzen.`,
      413,
    );
  if (!matchesType(type, bytes))
    throw new AppError("Der Dateiinhalt passt nicht zum Dateityp oder enthält Skripte.", 415);
  return { type, bytes };
}

export const toDataUrl = (type: string, bytes: Uint8Array) =>
  `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
export const assetHash = (type: string, bytes: Buffer) =>
  createHash("sha256").update(type).update("\0").update(bytes).digest("hex");

export type AssetFile = { type: string; bytes: Buffer; hash: string };
/** Checks an uploaded data: URL (type, signature, size) and names it by content, without storing anything yet. */
export function inspectAsset(dataUrl: string): AssetFile {
  const { type, bytes } = decodeDataUrl(dataUrl);
  return { type, bytes, hash: assetHash(type, bytes) };
}

/** Metadata of a stored file (type and size), or null. */
export const assetInfo = async (hash: string) =>
  hashPattern.test(hash) ? getRecord<AssetRecord>(COLLECTION, hash) : null;

const usageId = "record";
const tooMuch = () =>
  new AppError(
    `Bilder und Videos aller Präsentationen dürfen ohne privaten Blob-Speicher zusammen höchstens ${MAX_RECORD_ASSET_TOTAL_BYTES / 1048576} MB groß sein. Bitte nicht mehr verwendete Präsentationen löschen oder einen privaten Blob-Speicher verbinden.`,
    413,
  );
/** Reserves bytes of the database total before a file is written there (the counter starts from the stored files). */
async function reserveDatabaseBytes(size: number) {
  const initial = (await getRecord<{ bytes: number }>(USAGE, usageId))
    ? 0
    : (
        await recordParts<{ size: number; storage: Storage }>(COLLECTION, { size: ["size"], storage: ["storage"] })
      ).reduce((sum, file) => sum + (file.storage === "record" ? Number(file.size) || 0 : 0), 0);
  await mutateRecord<{ bytes: number }>(USAGE, usageId, { bytes: initial }, current => {
    if (current.bytes + size > MAX_RECORD_ASSET_TOTAL_BYTES) throw tooMuch();
    return { bytes: current.bytes + size };
  });
}
async function releaseDatabaseBytes(size: number) {
  await mutateRecord<{ bytes: number }>(USAGE, usageId, { bytes: 0 }, current => ({
    bytes: Math.max(0, current.bytes - size),
  }));
}

/** Stores a file once and returns its reference. Storage I/O stays outside the record update (it may run twice). */
export async function storeAsset(file: AssetFile): Promise<AssetRef> {
  const { type, bytes, hash } = file;
  const at = new Date().toISOString();
  const existing = await getRecord<AssetRecord>(COLLECTION, hash);
  if (existing) {
    // Same content again: the cleanup leaves recently used files alone (see removeAssets).
    await mutateRecord<AssetRecord | null>(COLLECTION, hash, null, current =>
      current ? { ...current, usedAt: at } : current,
    ).catch(() => {});
    return { hash, type: existing.type, size: existing.size };
  }
  const storage = storageMode();
  if (storage === "local") {
    await mkdir(resolve(localDataDirectory(), "presentation-assets"), { recursive: true });
    await writeFile(localFile(hash), bytes, { mode: 0o600 });
  } else if (storage === "blob") {
    try {
      await put(blobPath(hash), bytes, {
        access: "private",
        token: blobToken(),
        contentType: type,
        addRandomSuffix: false,
        allowOverwrite: true,
      });
    } catch {
      throw new AppError("Die Datei konnte nicht im privaten Speicher abgelegt werden. Bitte erneut versuchen.", 502);
    }
  } else {
    await reserveDatabaseBytes(bytes.length);
    try {
      await setRecord(DATA, hash, { data: bytes.toString("base64") });
    } catch (error) {
      await releaseDatabaseBytes(bytes.length).catch(() => {});
      throw error;
    }
  }
  const record: AssetRecord = { hash, type, size: bytes.length, storage, createdAt: at };
  const saved = await mutateRecord<AssetRecord | null>(COLLECTION, hash, null, current => current ?? record);
  // Someone stored the same content at the same moment: their record counts, the reservation goes back.
  if (storage === "record" && saved?.createdAt !== at) await releaseDatabaseBytes(bytes.length).catch(() => {});
  return { hash, type, size: bytes.length };
}

export async function readAsset(hash: string): Promise<{ type: string; bytes: Buffer } | null> {
  if (!hashPattern.test(hash)) return null;
  const record = await getRecord<AssetRecord>(COLLECTION, hash);
  if (!record) return null;
  try {
    if (record.storage === "record") {
      const data = record.data ?? (await getRecord<{ data: string }>(DATA, hash))?.data;
      return data ? { type: record.type, bytes: Buffer.from(data, "base64") } : null;
    }
    if (record.storage === "local") return { type: record.type, bytes: await readFile(localFile(hash)) };
    const token = blobToken();
    if (!token) return null;
    const response = await get(blobPath(hash), { access: "private", token, useCache: false });
    if (!response || response.statusCode !== 200) return null;
    return { type: record.type, bytes: Buffer.from(await new Response(response.stream).arrayBuffer()) };
  } catch {
    return null;
  }
}

/**
 * Removes files no presentation, version or merge base refers to any more (`stillUsed` answers for the candidates).
 * With `graceMs`, files stored or uploaded again within that time stay (an upload may be on its way to a save).
 * Returns the hashes that are gone now (removed or not stored at all).
 */
export async function removeAssets(
  hashes: string[],
  options: { stillUsed?: Set<string>; graceMs?: number } = {},
): Promise<string[]> {
  const gone: string[] = [];
  for (const hash of hashes) {
    if (options.stillUsed?.has(hash) || !hashPattern.test(hash)) continue;
    const record = await getRecord<AssetRecord>(COLLECTION, hash);
    if (!record) {
      gone.push(hash);
      continue;
    }
    if (options.graceMs && Date.now() - Date.parse(record.usedAt ?? record.createdAt) < options.graceMs) continue;
    try {
      if (record.storage === "local") await rm(localFile(hash), { force: true });
      else if (record.storage === "blob" && blobToken()) await del(blobPath(hash), { token: blobToken() });
      else if (record.storage === "record") await deleteRecord(DATA, hash);
    } catch {
      /* the record goes; a stray private file stays harmless */
    }
    await deleteRecord(COLLECTION, hash);
    if (record.storage === "record") await releaseDatabaseBytes(record.size).catch(() => {});
    gone.push(hash);
  }
  return gone;
}
