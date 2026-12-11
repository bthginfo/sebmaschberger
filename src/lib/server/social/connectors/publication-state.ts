import { carouselItemsReady, approvedMediaHash } from "../../../social/publishing/carousel";
import { connectorLinkSupported, CONNECTOR_SPECS, type ConnectorProvider } from "../../../social/connectors/model";
import {
  effectiveDelivery,
  effectivePlatform,
  isReferenceSource,
  publicationRecordSchema,
  type PublicationRecord,
} from "../../../social/publishing/model";
import { publicationContentKey, uploadMediaMatches } from "../../../social/publishing/state";
import { connectorHash } from "./crypto";
import { ConnectorError } from "./provider-contract";
export const NO_MEDIA_HASH = connectorHash("social-connector-no-media-v1");
export function isNativeDelivery(entry: Pick<PublicationRecord, "platform" | "delivery" | "connectionMode">) {
  const platform = effectivePlatform(entry);
  return (
    (platform !== "instagram" || entry.connectionMode === "native") &&
    ((platform === "tiktok" && effectiveDelivery(entry) === "handoff") ||
      (platform !== "tiktok" && effectiveDelivery(entry) === "automatic"))
  );
}
export function assertNativeSource(entry: PublicationRecord) {
  if (!isNativeDelivery(entry))
    throw new ConnectorError("Dieser Eintrag ist nicht für diesen automatischen Kanal freigegeben.");
  const platform = effectivePlatform(entry),
    spec = CONNECTOR_SPECS[platform as ConnectorProvider],
    options = entry.providerOptions;
  if (
    (options?.link && !connectorLinkSupported(platform, entry.kind)) ||
    (options?.title !== undefined &&
      !["pinterest", "youtube"].includes(platform) &&
      !(platform === "linkedin" && entry.kind !== "image")) ||
    ((options?.madeForKids !== undefined || options?.categoryId !== undefined) && platform !== "youtube")
  )
    throw new ConnectorError(
      "Diese zusätzlichen Beitragsangaben werden von diesem Kanal und Format nicht unterstützt. Bitte im Text ergänzen oder entfernen.",
    );
  if (!spec.formats.includes(entry.kind))
    throw new ConnectorError(
      "Diese Beitragsart wird von diesem Connector nicht unterstützt. Bitte manuell planen oder ein passendes Format verwenden.",
    );
  if (entry.carousel) {
    if (platform !== "instagram" || !carouselItemsReady(entry))
      throw new ConnectorError("Bitte zuerst alle 2 bis 20 Carousel-Folien im gleichen Format vorbereiten.");
    return;
  }
  if (isReferenceSource(entry.source)) {
    if (entry.kind !== "text" || entry.source.kind !== "note" || entry.source.url !== null || entry.media !== null)
      throw new ConnectorError(
        "Original-Links bleiben eine Planungshilfe. Für den Versand bitte eine eigene Datei vorbereiten.",
      );
  } else if (
    entry.kind === "text" ||
    !entry.media ||
    entry.media.kind !== entry.kind ||
    entry.media.sourceHash !== entry.source.snapshotHash ||
    entry.media.slideIndex !== entry.slideIndex ||
    (entry.source.origin === "upload" && !uploadMediaMatches(entry.source, entry.media))
  )
    throw new ConnectorError("Bitte zuerst die eigenen passenden Medien unverändert vorbereiten.");
}
const update = (entry: PublicationRecord, patch: Partial<PublicationRecord>, at: string) =>
  publicationRecordSchema.parse({ ...entry, ...patch, revision: entry.revision + 1, updatedAt: at });
export function approveNative(entry: PublicationRecord, actor: string, connectionGeneration: number, at: string) {
  assertNativeSource(entry);
  if (
    entry.lease ||
    entry.process.publishStartedAt ||
    !entry.accountId ||
    !entry.scheduledAt ||
    !["draft", "prepared", "failed", "cancelled"].includes(entry.status)
  )
    throw new ConnectorError("Bitte Konto, Inhalt und Termin zuerst vollständig speichern und prüfen.");
  const lead = entry.kind === "reel" ? 900000 : entry.carousel ? 300000 : 120000;
  if (Date.parse(entry.scheduledAt) < Date.parse(at) + lead)
    throw new ConnectorError(
      entry.kind === "reel"
        ? "Bitte für Videos mindestens 15 Minuten Vorlauf einplanen."
        : entry.carousel
          ? "Bitte für Carousels mindestens fünf Minuten Vorlauf einplanen."
          : "Bitte mindestens zwei Minuten Vorlauf einplanen.",
    );
  return update(
    entry,
    {
      status: "scheduling",
      generation: entry.generation + 1,
      approval: {
        by: actor,
        at,
        connectionGeneration,
        contentHash: connectorHash(publicationContentKey(entry, entry.media)),
        mediaHash: approvedMediaHash(entry, connectorHash, NO_MEDIA_HASH),
      },
      manualCompletion: null,
      process: {
        phase: "create",
        containerId: null,
        containerCreatedAt: null,
        polls: 0,
        publishStartedAt: null,
        mediaId: null,
        confirmedAt: null,
        lastError: null,
      },
      lease: null,
      nextActionAt:
        effectivePlatform(entry) === "bluesky"
          ? entry.scheduledAt
          : new Date(
              Math.max(
                Date.parse(at),
                Date.parse(entry.scheduledAt) - (entry.kind === "reel" ? 900000 : entry.carousel ? 300000 : 60000),
              ),
            ).toISOString(),
    },
    at,
  );
}
export function nativeApprovalValid(entry: PublicationRecord) {
  try {
    assertNativeSource(entry);
    return Boolean(
      entry.approval &&
      entry.approval.contentHash === connectorHash(publicationContentKey(entry, entry.media)) &&
      entry.approval.mediaHash === approvedMediaHash(entry, connectorHash, NO_MEDIA_HASH),
    );
  } catch {
    return false;
  }
}
export function nativeWakeActive(entry: PublicationRecord) {
  return (
    isNativeDelivery(entry) &&
    nativeApprovalValid(entry) &&
    Boolean(entry.nextActionAt && ["scheduling", "scheduled", "processing"].includes(entry.status))
  );
}
export function nativeClaim(entry: PublicationRecord, generation: number, token: string, at: string) {
  if (
    !nativeWakeActive(entry) ||
    entry.generation !== generation ||
    (entry.lease && Date.parse(entry.lease.until) > Date.parse(at)) ||
    Date.parse(entry.nextActionAt!) > Date.parse(at) + 1000
  )
    return entry;
  if (entry.process.publishStartedAt && entry.process.phase !== "review")
    return nativePause(
      entry,
      "Die letzte Übergabe ist nicht eindeutig bestätigt. Bitte den Anbieterstatus prüfen.",
      at,
    );
  if (entry.scheduledAt && Date.parse(at) - Date.parse(entry.scheduledAt) > 900000 && !entry.process.publishStartedAt)
    return nativePause(entry, "Der Termin liegt zu weit zurück. Bitte prüfen und bewusst neu freigeben.", at);
  return update(
    entry,
    { status: "processing", lease: { token, until: new Date(Date.parse(at) + 120000).toISOString() } },
    at,
  );
}
export function nativePause(entry: PublicationRecord, message: string, at: string) {
  if (["published", "awaiting_platform", "cancelled"].includes(entry.status)) return entry;
  return update(
    entry,
    {
      status: "needs_review",
      approval: null,
      lease: null,
      nextActionAt: null,
      process: { ...entry.process, phase: "review", lastError: message.slice(0, 500) },
    },
    at,
  );
}
export function assertNativeLease(entry: PublicationRecord, generation: number, token: string) {
  if (entry.generation !== generation || entry.lease?.token !== token || !nativeApprovalValid(entry))
    throw new ConnectorError("Diese Versandfreigabe wurde inzwischen geändert.");
}
export function nativeCheckpoint(
  entry: PublicationRecord,
  generation: number,
  token: string,
  patch: Partial<PublicationRecord["process"]>,
  nextAt: string | null,
  at: string,
) {
  assertNativeLease(entry, generation, token);
  return update(
    entry,
    { status: "scheduled", process: { ...entry.process, ...patch }, nextActionAt: nextAt, lease: null },
    at,
  );
}
export function nativeBegin(entry: PublicationRecord, generation: number, token: string, at: string) {
  assertNativeLease(entry, generation, token);
  if (
    entry.process.phase !== "publish" ||
    !entry.scheduledAt ||
    Date.parse(entry.scheduledAt) > Date.parse(at) + 1000 ||
    entry.process.publishStartedAt
  )
    throw new ConnectorError(
      "Der freigegebene Übergabezeitpunkt ist noch nicht erreicht oder der Versuch wurde bereits begonnen.",
    );
  return update(entry, { process: { ...entry.process, publishStartedAt: at } }, at);
}
export function nativeFinish(
  entry: PublicationRecord,
  receipt: { outcome: "published" | "handoff" | "pending"; id: string | null },
  at: string,
) {
  if (!isNativeDelivery(entry) || !entry.process.publishStartedAt)
    throw new ConnectorError("Es fehlt eine bestätigte Übergabe.");
  if (receipt.outcome === "pending")
    return update(
      entry,
      {
        status: "processing",
        lease: null,
        nextActionAt: new Date(Date.parse(at) + 60000).toISOString(),
        process: { ...entry.process, phase: "review", mediaId: receipt.id, polls: 0, lastError: null },
      },
      at,
    );
  if (receipt.outcome === "handoff" && effectivePlatform(entry) !== "tiktok")
    throw new ConnectorError("Diese App-Übergabe gehört zu einem anderen Kanal.");
  return update(
    entry,
    {
      status: receipt.outcome === "handoff" ? "awaiting_platform" : "published",
      approval: null,
      lease: null,
      nextActionAt: null,
      process: {
        ...entry.process,
        phase: "done",
        mediaId: receipt.id,
        confirmedAt: receipt.outcome === "published" ? at : null,
        lastError: null,
      },
    },
    at,
  );
}
export function completeHandoff(entry: PublicationRecord, actor: string, at: string) {
  if (
    entry.status !== "awaiting_platform" ||
    effectiveDelivery(entry) !== "handoff" ||
    effectivePlatform(entry) !== "tiktok" ||
    entry.lease
  )
    throw new ConnectorError("Bitte zuerst die bestätigte TikTok-Übergabe abschließen.");
  return update(
    entry,
    {
      status: "manual_completed",
      manualCompletion: { by: actor, at },
      generation: entry.generation + 1,
      approval: null,
      nextActionAt: null,
      lease: null,
    },
    at,
  );
}
