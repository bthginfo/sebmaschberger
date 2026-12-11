import { nativePause, isNativeDelivery, completeHandoff } from "../connectors/publication-state";
import {
  effectivePlatform,
  isAutomaticInstagram,
  isReferenceSource,
  isUploadedSource,
  referencePublicationSourceSchema,
  plannerUploadSchema,
  uploadedPublicationSourceSchema,
  plannerActionSchema,
  plannerCopySchema,
  plannerSaveSchema,
  connectionActionSchema,
  connectionSaveSchema,
  type PlannerWorkspace,
  type PublishingMedia,
  type PublicationRecord,
} from "@/lib/social/publishing/model";
import { referencePayload } from "@/lib/social/publishing/reference";
import {
  assertAutomaticPublication,
  acceptUploadedPublication,
  newPublication,
  savePublication,
  preparePublication,
  prepareCarouselItem,
  approvePublication,
  cancelPublication,
  completeManualPublication,
  reopenManualPublication,
  pausePublication as pauseLegacy,
  publicationContentKey,
  confirmPublication,
} from "@/lib/social/publishing/state";
import {
  connectionAfterCheck,
  connectionCoversPublication,
  type AccountCheck,
} from "@/lib/social/publishing/connection-check";
import { InstagramError } from "./instagram";
import { projectSchema } from "@/lib/social/model";
import {
  assertPublishingSource,
  assertConnectionRevision,
  assertRevision,
  connectionCredentials,
  PlannerError,
  publicConnection,
  publishingHash,
  receiptSeen,
  sourceMatches,
  wakeFor,
  withReceipt,
  type PublishingDependencies,
} from "./types";

const pausePublication = (entry: PublicationRecord, reason: string, at: string) =>
  isNativeDelivery(entry) ? nativePause(entry, reason, at) : pauseLegacy(entry, reason, at);
export function createPlannerOperations(deps: PublishingDependencies) {
  const { repo } = deps;
  async function requireEnabled() {
    if (!(await deps.readiness()).enabled) throw new PlannerError("Der Post-Planer ist nicht freigeschaltet.", 403);
  }
  async function workspace(): Promise<PlannerWorkspace> {
    await requireEnabled();
    const [records, connections, sources, readiness, epoch] = await Promise.all([
      repo.publications(),
      repo.connections(),
      repo.sources(),
      deps.readiness(),
      repo.epoch(),
    ]);
    const visible: PublicationRecord[] = [];
    for (const row of records) {
      if (
        row.entry.approval &&
        row.approvedEpoch !== epoch &&
        ["scheduling", "scheduled", "processing"].includes(row.entry.status)
      ) {
        const paused = await repo.mutatePublication(row.entry.id, current =>
          current
            ? {
                ...current,
                entry: pausePublication(
                  current.entry,
                  "Der Post-Planer war ausgeschaltet. Bitte diesen Beitrag bewusst neu freigeben.",
                  deps.now(),
                ),
                approvedEpoch: null,
                wake: null,
              }
            : row,
        );
        visible.push(paused.entry);
      } else visible.push(row.entry);
    }
    return {
      entries: visible.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      connections: [
        ...connections.map(value => publicConnection(value, deps.now())),
        ...((await deps.native?.accounts()) ?? []),
      ],
      sources,
      readiness,
    };
  }
  async function load(id: string) {
    await requireEnabled();
    const row = await repo.publication(id);
    if (!row) throw new PlannerError("Diese Planung wurde nicht gefunden.", 404);
    assertPublishingSource(row);
    return {
      entry: row.entry,
      project:
        isUploadedSource(row.entry.source) || isReferenceSource(row.entry.source)
          ? null
          : projectSchema.parse(row.projectSnapshot),
    };
  }
  async function save(input: unknown) {
    await requireEnabled();
    const data = plannerSaveSchema.parse(input),
      hash = publishingHash({ action: "save", ...data }),
      at = deps.now(),
      existing = await repo.publication(data.draft.id);
    if (existing && receiptSeen(existing.receipts, data.idempotencyKey, hash)) return existing.entry;
    if (data.draft.accountId) {
      if (isNativeDelivery(data.draft)) {
        const account = await deps.native?.account(data.draft.accountId);
        if (
          !account ||
          account.platform !== effectivePlatform(data.draft) ||
          account.brandKey !== data.draft.source.brandKey ||
          account.status !== "connected"
        )
          throw new PlannerError("Bitte ein verbundenes Zielkonto desselben Kanals und derselben Marke auswählen.");
      } else {
        const account = await repo.connection(data.draft.accountId);
        if (!isAutomaticInstagram(data.draft) || !account || account.view.brandKey !== data.draft.source.brandKey)
          throw new PlannerError(
            "Bitte ein eigenes Instagram-Konto derselben Marke für den automatischen Versand auswählen.",
          );
      }
    }
    if (isReferenceSource(data.draft.source)) {
      if (data.draft.source.brandKey !== "default") throw new PlannerError("Bitte die Marke dieser Website verwenden.");
      if (existing && !isReferenceSource(existing.entry.source))
        throw new PlannerError("Für eine Notiz oder Originaladresse bitte eine neue Planung anlegen.");
      const unchanged = existing && sourceMatches(data.draft.source, existing.entry.source);
      if (unchanged) assertPublishingSource(existing);
      const brandLabel = unchanged ? existing.entry.source.brandLabel : await repo.referenceBrandLabel?.();
      if (!brandLabel) throw new PlannerError("Der eigene Markenstand für diese Notiz konnte nicht geladen werden.");
      let payload: ReturnType<typeof referencePayload>;
      try {
        payload = referencePayload({ ...data.draft.source, brandLabel });
      } catch (error) {
        throw new PlannerError(
          error instanceof Error ? error.message : "Bitte die Notiz oder Originaladresse prüfen.",
          400,
        );
      }
      const source = referencePublicationSourceSchema.parse({
        ...payload,
        snapshotHash: publishingHash(JSON.stringify(payload)),
      });
      if (!sourceMatches(data.draft.source, source))
        throw new PlannerError("Bitte die Notiz oder Originaladresse mit dem aktuellen Markenstand neu übernehmen.");
      return (
        await repo.mutatePublication(data.draft.id, previous => {
          if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
          const entry = previous
            ? savePublication(assertRevision(previous, data.baseRevision).entry, { ...data.draft, source }, at)
            : data.baseRevision === 0
              ? newPublication({ ...data.draft, source }, at)
              : (() => {
                  throw new PlannerError("Diese Planung wurde nicht gefunden.");
                })();
          return {
            entry,
            projectSnapshot: null,
            approvedEpoch: null,
            receipts: withReceipt(previous?.receipts ?? [], data.idempotencyKey, hash),
            wake: null,
          };
        })
      ).entry;
    }
    if (isUploadedSource(data.draft.source)) {
      if (
        !existing ||
        !isUploadedSource(existing.entry.source) ||
        !sourceMatches(data.draft.source, existing.entry.source) ||
        data.draft.kind !== existing.entry.kind ||
        data.draft.slideIndex !== 0
      )
        throw new PlannerError(
          "Eine fertige Datei muss über „Fertigen Beitrag hochladen“ angelegt oder ersetzt werden.",
        );
      assertPublishingSource(existing);
      return (
        await repo.mutatePublication(data.draft.id, previous => {
          if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
          const current = assertRevision(previous, data.baseRevision);
          return {
            ...current,
            entry: savePublication(current.entry, { ...data.draft, source: current.entry.source }, at),
            approvedEpoch: null,
            receipts: withReceipt(current.receipts, data.idempotencyKey, hash),
            wake: null,
          };
        })
      ).entry;
    }
    if (existing && (isUploadedSource(existing.entry.source) || isReferenceSource(existing.entry.source)))
      throw new PlannerError("Für einen Studio-Entwurf bitte eine eigene neue Planung anlegen.");
    const original =
      existing?.entry.source.snapshotHash === data.draft.source.snapshotHash
        ? { source: existing.entry.source, project: existing.projectSnapshot }
        : await repo.source(data.draft.source.projectId);
    if (!sourceMatches(data.draft.source, original.source))
      throw new PlannerError("Der Social-Entwurf wurde inzwischen geändert. Bitte die Quelle erneut auswählen.");
    const draft = { ...data.draft, source: original.source };
    if (
      (draft.kind === "reel" && (draft.source.kind !== "reel" || draft.slideIndex !== 0)) ||
      draft.slideIndex >= draft.source.slides
    )
      throw new PlannerError(
        "Bitte eine vorhandene Slide beziehungsweise ein ganzes Reel aus dem Social-Studio auswählen.",
      );
    const saved = await repo.mutatePublication(draft.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const entry = previous
        ? savePublication(assertRevision(previous, data.baseRevision).entry, draft, at)
        : data.baseRevision === 0
          ? newPublication(draft, at)
          : (() => {
              throw new PlannerError("Diese Planung wurde nicht gefunden.", 409);
            })();
      return {
        entry,
        projectSnapshot: projectSchema.parse(original.project),
        approvedEpoch: null,
        receipts: withReceipt(previous?.receipts ?? [], data.idempotencyKey, hash),
        wake: null,
      };
    });
    return saved.entry;
  }
  async function prepare(input: { id: string; baseRevision: number; idempotencyKey: string; media: PublishingMedia }) {
    await requireEnabled();
    const data = plannerActionSchema.parse({
        id: input.id,
        baseRevision: input.baseRevision,
        idempotencyKey: input.idempotencyKey,
      }),
      hash = publishingHash({ action: "prepare", ...data, media: input.media }),
      at = deps.now();
    const saved = await repo.mutatePublication(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const current = assertRevision(previous, data.baseRevision);
      if (isUploadedSource(current.entry.source))
        throw new PlannerError("Zum Ersetzen einer fertigen Datei bitte „Datei ersetzen“ verwenden.");
      return {
        ...current,
        entry: (current.entry.carousel ? prepareCarouselItem : preparePublication)(current.entry, input.media, at),
        approvedEpoch: null,
        receipts: withReceipt(current.receipts, data.idempotencyKey, hash),
        wake: null,
      };
    });
    return saved.entry;
  }
  async function upload(input: {
    request: unknown;
    filename: string;
    requestHash: string;
    media: PublishingMedia;
    brandLabel: string;
  }) {
    await requireEnabled();
    const data = plannerUploadSchema.parse(input.request),
      at = deps.now();
    if (data.brandKey !== "default") throw new PlannerError("Bitte die Marke dieser Website verwenden.");
    if (input.media.id !== data.idempotencyKey)
      throw new PlannerError("Die Medienkennung gehört zu einem anderen Upload-Vorgang.");
    const source = uploadedPublicationSourceSchema.parse({
      origin: "upload",
      uploadId: input.media.id,
      filename: input.filename,
      title: data.title,
      brandKey: "default",
      brandLabel: input.brandLabel,
      formatId: "upload",
      kind: input.media.kind === "reel" ? "reel" : "post",
      slides: 1,
      snapshotHash: input.media.sha256,
    });
    return (
      await repo.mutatePublication(data.id, previous => {
        if (previous && receiptSeen(previous.receipts, data.idempotencyKey, input.requestHash)) return previous;
        if (previous) {
          assertRevision(previous, data.baseRevision);
          if (!isUploadedSource(previous.entry.source) || previous.entry.source.brandKey !== data.brandKey)
            throw new PlannerError("Nur eine eigene Upload-Planung kann ersetzt werden.");
        } else if (data.baseRevision !== 0) throw new PlannerError("Diese Upload-Planung wurde nicht gefunden.");
        const draft = {
          id: data.id,
          source,
          kind: input.media.kind,
          slideIndex: 0,
          caption: previous?.entry.caption ?? "",
          altText: previous?.entry.altText ?? "",
          accountId: previous?.entry.accountId ?? null,
          scheduledAt: previous?.entry.scheduledAt ?? null,
          timeZone: previous?.entry.timeZone ?? "Europe/Berlin",
          platform: previous?.entry.platform ?? "instagram",
          delivery: previous?.entry.delivery ?? (previous ? "automatic" : "manual"),
          targetLabel: previous?.entry.targetLabel ?? "",
        };
        return {
          entry: acceptUploadedPublication(previous?.entry ?? null, draft, input.media, at),
          projectSnapshot: null,
          approvedEpoch: null,
          receipts: withReceipt(previous?.receipts ?? [], data.idempotencyKey, input.requestHash),
          wake: null,
        };
      })
    ).entry;
  }
  async function approve(input: unknown, actor: string) {
    await requireEnabled();
    const data = plannerActionSchema.parse(input),
      hash = publishingHash({ action: "approve", ...data }),
      at = deps.now(),
      row = await repo.publication(data.id);
    if (row && receiptSeen(row.receipts, data.idempotencyKey, hash)) return row.entry;
    const current = assertRevision(row, data.baseRevision);
    if (isNativeDelivery(current.entry)) {
      if (!deps.native) throw new PlannerError("Dieser Connector ist nicht eingerichtet.");
      assertPublishingSource(current);
      const entry = await deps.native.approved(current.entry, actor),
        epoch = await repo.epoch();
      return (
        await repo.mutatePublication(data.id, previous => {
          if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
          const latest = assertRevision(previous, data.baseRevision);
          return {
            ...latest,
            entry,
            approvedEpoch: epoch,
            receipts: withReceipt(latest.receipts, data.idempotencyKey, hash),
            wake: wakeFor(entry),
          };
        })
      ).entry;
    }
    assertAutomaticPublication(current.entry);
    const ready = await deps.readiness();
    if (!ready.queue || !ready.media || !ready.publicOrigin || ready.credentials === false)
      throw new PlannerError(
        "Automatisches Senden ist noch nicht vollständig eingerichtet. Ihre Planung bleibt gespeichert.",
        503,
      );
    assertAutomaticPublication(current.entry);
    const connection = current.entry.accountId ? await repo.connection(current.entry.accountId) : null;
    if (
      !connection ||
      publicConnection(connection, at).status !== "connected" ||
      connection.view.brandKey !== current.entry.source.brandKey
    )
      throw new PlannerError("Bitte zuerst ein geprüftes Instagram-Professional-Konto für diese Marke verbinden.");
    if (!connectionCoversPublication(connection.view.expiresAt, current.entry.scheduledAt, at))
      throw new PlannerError("Der Instagram-Zugang läuft vor diesem Termin ab. Bitte vor der Freigabe erneuern.");
    await deps.verifyMedia(current);
    const contentHash = publishingHash(publicationContentKey(current.entry, current.entry.media)),
      epoch = await repo.epoch();
    const saved = await repo.mutatePublication(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const row = assertRevision(previous, data.baseRevision),
        entry = approvePublication(
          row.entry,
          { by: actor, contentHash, connectionGeneration: connection.view.generation },
          at,
        );
      return {
        ...row,
        entry,
        approvedEpoch: epoch,
        receipts: withReceipt(row.receipts, data.idempotencyKey, hash),
        wake: wakeFor(entry),
      };
    });
    return saved.entry;
  }
  async function cancel(input: unknown) {
    await requireEnabled();
    const data = plannerActionSchema.parse(input),
      hash = publishingHash({ action: "cancel", ...data }),
      at = deps.now();
    const row = await repo.mutatePublication(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const current = assertRevision(previous, data.baseRevision);
      return {
        ...current,
        entry: cancelPublication(current.entry, at),
        receipts: withReceipt(current.receipts, data.idempotencyKey, hash),
        wake: null,
      };
    });
    return row.entry;
  }
  async function complete(input: unknown, actor: string) {
    await requireEnabled();
    const data = plannerActionSchema.parse(input),
      hash = publishingHash({ action: "complete", ...data }),
      at = deps.now();
    return (
      await repo.mutatePublication(data.id, previous => {
        if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
        const current = assertRevision(previous, data.baseRevision);
        assertPublishingSource(current);
        return {
          ...current,
          entry:
            current.entry.status === "awaiting_platform"
              ? completeHandoff(current.entry, actor, at)
              : completeManualPublication(current.entry, actor, at),
          approvedEpoch: null,
          receipts: withReceipt(current.receipts, data.idempotencyKey, hash),
          wake: null,
        };
      })
    ).entry;
  }
  async function reopen(input: unknown) {
    await requireEnabled();
    const data = plannerActionSchema.parse(input),
      hash = publishingHash({ action: "reopen", ...data }),
      at = deps.now();
    return (
      await repo.mutatePublication(data.id, previous => {
        if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
        const current = assertRevision(previous, data.baseRevision);
        assertPublishingSource(current);
        return {
          ...current,
          entry: reopenManualPublication(current.entry, at),
          approvedEpoch: null,
          receipts: withReceipt(current.receipts, data.idempotencyKey, hash),
          wake: null,
        };
      })
    ).entry;
  }
  async function copy(input: unknown) {
    await requireEnabled();
    const data = plannerCopySchema.parse(input),
      hash = publishingHash({ action: "copy", ...data });
    if (data.id === data.newId) throw new PlannerError("Eine Kopie braucht eine eigene Planungskennung.");
    const replay = await repo.publication(data.newId);
    if (replay && receiptSeen(replay.receipts, data.idempotencyKey, hash)) return replay.entry;
    const original = assertRevision(await repo.publication(data.id), data.baseRevision);
    assertPublishingSource(original);
    if (isUploadedSource(original.entry.source))
      throw new PlannerError(
        "Für einen weiteren Beitrag aus dieser Datei bitte die Originaldatei erneut hochladen. Medienkennungen werden nicht geteilt.",
      );
    const platform = data.platform ?? effectivePlatform(original.entry),
      entry = newPublication(
        {
          id: data.newId,
          source: original.entry.source,
          kind: original.entry.kind,
          slideIndex: original.entry.slideIndex,
          caption: original.entry.caption,
          altText: original.entry.altText,
          accountId: null,
          scheduledAt: null,
          timeZone: original.entry.timeZone,
          platform,
          delivery: "manual",
          targetLabel:
            data.targetLabel ??
            (platform === effectivePlatform(original.entry) ? (original.entry.targetLabel ?? "") : ""),
        },
        deps.now(),
      );
    return (
      await repo.mutatePublication(data.newId, previous => {
        if (previous) {
          if (receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
          throw new PlannerError("Diese Kopiekennung wurde bereits verwendet.");
        }
        return {
          entry,
          projectSnapshot: original.projectSnapshot,
          approvedEpoch: null,
          receipts: withReceipt([], data.idempotencyKey, hash),
          wake: null,
        };
      })
    ).entry;
  }
  async function pauseAll(reason: string, connectionId?: string) {
    const records = await repo.publications();
    for (const row of records) {
      if (
        (connectionId && row.entry.accountId !== connectionId) ||
        (!row.entry.approval && !["scheduling", "scheduled", "processing"].includes(row.entry.status))
      )
        continue;
      await repo.mutatePublication(row.entry.id, current =>
        current ? { ...current, entry: pausePublication(current.entry, reason, deps.now()), wake: null } : row,
      );
    }
  }
  async function assertConnectionIdle(id: string) {
    const rows = await repo.publications();
    if (
      rows.some(
        row => row.entry.accountId === id && row.entry.status === "processing" && row.entry.process.publishStartedAt,
      )
    )
      throw new PlannerError(
        "Für dieses Konto läuft die finale Instagram-Anfrage bereits. Bitte zuerst den Veröffentlichungsstatus prüfen.",
      );
  }
  async function saveConnection(input: unknown) {
    await requireEnabled();
    const data = connectionSaveSchema.parse(input),
      hash = publishingHash({ action: "connection-save", ...data }),
      at = deps.now();
    if (data.brandKey !== "default") throw new PlannerError("Bitte die Marke dieser Website verwenden.");
    if (Date.parse(data.expiresAt) <= Date.parse(at) + 3600000)
      throw new PlannerError("Bitte einen gültigen Zugang mit Ablaufzeit in der Zukunft angeben.");
    await assertConnectionIdle(data.id);
    const encrypted = deps.encrypt(data.accessToken);
    const saved = await repo.mutateConnection(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      if (previous) assertConnectionRevision(previous, data.baseRevision);
      else if (data.baseRevision !== 0) throw new PlannerError("Diese Verbindung wurde nicht gefunden.");
      return {
        view: {
          id: data.id,
          revision: (previous?.view.revision ?? 0) + 1,
          brandKey: data.brandKey,
          label: data.label,
          accountId: data.accountId,
          username: "",
          status: "configured",
          scopes: ["instagram_business_basic", "instagram_business_content_publish"],
          expiresAt: data.expiresAt,
          generation: (previous?.view.generation ?? 0) + 1,
          checkedAt: null,
          lastError: null,
        },
        tokenCiphertext: encrypted,
        receipts: withReceipt(previous?.receipts ?? [], data.idempotencyKey, hash),
      };
    });
    await pauseAll(
      "Die Instagram-Verbindung wurde geändert. Bitte die Planung nach einer erneuten Kontoprüfung neu freigeben.",
      data.id,
    );
    return publicConnection(saved, at);
  }
  async function checkConnection(input: unknown) {
    await requireEnabled();
    const data = connectionActionSchema.parse(input),
      hash = publishingHash({ action: "connection-check", ...data }),
      at = deps.now(),
      row = await repo.connection(data.id);
    if (row && receiptSeen(row.receipts, data.idempotencyKey, hash)) return publicConnection(row, at);
    const current = assertConnectionRevision(row, data.baseRevision);
    if (
      !current.tokenCiphertext ||
      publicConnection(current, at).status === "expired" ||
      current.view.status === "disconnected"
    )
      throw new PlannerError("Bitte zuerst einen gültigen eigenen Instagram-Zugang hinterlegen.");
    await assertConnectionIdle(data.id);
    let result: AccountCheck;
    try {
      result = {
        username: (
          await deps.driver.checkAccount({
            accountId: current.view.accountId,
            accessToken: deps.decrypt(current.tokenCiphertext),
          })
        ).username,
      };
    } catch (error) {
      result = {
        failure: error instanceof InstagramError ? error.kind : "transient",
        message:
          error instanceof InstagramError
            ? error.message
            : "Die Kontoprüfung ist gerade nicht erreichbar. Der letzte bestätigte Stand bleibt erhalten. Bitte erneut prüfen.",
      };
    }
    const checked = await repo.mutateConnection(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const latest = assertConnectionRevision(previous, data.baseRevision);
      return {
        ...latest,
        view: connectionAfterCheck(latest.view, result, at),
        receipts: withReceipt(latest.receipts, data.idempotencyKey, hash),
      };
    });
    if (checked.view.generation !== current.view.generation)
      await pauseAll(
        "Instagram hat den Zugang abgelehnt. Bitte den Zugang erneuern, prüfen und betroffene Beiträge erneut freigeben.",
        data.id,
      );
    return publicConnection(checked, at);
  }
  async function disconnect(input: unknown) {
    await requireEnabled();
    const data = connectionActionSchema.parse(input),
      hash = publishingHash({ action: "disconnect", ...data }),
      at = deps.now();
    await assertConnectionIdle(data.id);
    const saved = await repo.mutateConnection(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const current = assertConnectionRevision(previous, data.baseRevision);
      return {
        ...current,
        view: {
          ...current.view,
          revision: current.view.revision + 1,
          generation: current.view.generation + 1,
          status: "disconnected",
          lastError: null,
        },
        tokenCiphertext: "",
        receipts: withReceipt(current.receipts, data.idempotencyKey, hash),
      };
    });
    await pauseAll(
      "Die Instagram-Verbindung wurde getrennt. Bitte nach dem erneuten Verbinden bewusst neu freigeben.",
      data.id,
    );
    return publicConnection(saved, at);
  }
  async function reconcile(input: unknown) {
    await requireEnabled();
    const data = plannerActionSchema.parse(input),
      hash = publishingHash({ action: "reconcile", ...data }),
      at = deps.now(),
      row = await repo.publication(data.id);
    if (row && receiptSeen(row.receipts, data.idempotencyKey, hash)) return row.entry;
    const current = assertRevision(row, data.baseRevision);
    if (isNativeDelivery(current.entry)) {
      if (!deps.native) throw new PlannerError("Dieser Connector ist nicht eingerichtet.");
      const entry = await deps.native.reconcile(current.entry);
      return (
        await repo.mutatePublication(data.id, previous => {
          if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
          const latest = assertRevision(previous, data.baseRevision);
          return { ...latest, entry, receipts: withReceipt(latest.receipts, data.idempotencyKey, hash), wake: null };
        })
      ).entry;
    }
    assertAutomaticPublication(current.entry);
    if (
      current.entry.status !== "needs_review" ||
      !current.entry.process.containerId ||
      !current.entry.process.publishStartedAt ||
      !current.entry.accountId
    )
      throw new PlannerError("Für diesen Eintrag gibt es keinen unklaren Veröffentlichungsversuch zu prüfen.");
    const connection = await repo.connection(current.entry.accountId);
    if (!connection) throw new PlannerError("Die zugehörige Instagram-Verbindung fehlt.");
    const credentials = connectionCredentials(connection, deps.decrypt, at),
      status = await deps.driver.status(credentials, current.entry.process.containerId);
    const saved = await repo.mutatePublication(data.id, previous => {
      if (previous && receiptSeen(previous.receipts, data.idempotencyKey, hash)) return previous;
      const latest = assertRevision(previous, data.baseRevision);
      const entry =
        status === "PUBLISHED"
          ? confirmPublication(latest.entry, latest.entry.generation, null, null, at)
          : {
              ...latest.entry,
              revision: latest.entry.revision + 1,
              updatedAt: at,
              process: {
                ...latest.entry.process,
                lastError:
                  "Instagram bestätigt noch keine Veröffentlichung. Bitte zusätzlich im Konto prüfen. Dieser Versuch wird nicht automatisch wiederholt.",
              },
            };
      return { ...latest, entry, receipts: withReceipt(latest.receipts, data.idempotencyKey, hash), wake: null };
    });
    return saved.entry;
  }
  return {
    workspace,
    load,
    save,
    prepare,
    upload,
    approve,
    cancel,
    complete,
    reopen,
    copy,
    pauseAll,
    saveConnection,
    checkConnection,
    disconnect,
    reconcile,
  };
}
