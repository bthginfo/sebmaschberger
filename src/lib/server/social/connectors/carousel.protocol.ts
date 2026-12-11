import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  newPublication,
  prepareCarouselItem,
  savePublication,
  publicationContentKey,
} from "../../../social/publishing/state";
import { carouselItemsReady, validCarouselSource } from "../../../social/publishing/carousel";
import type { PublicationDraft, PublishingMedia } from "../../../social/publishing/model";
import { approveNative, nativeApprovalValid } from "./publication-state";
import { createInstagramClient } from "./instagram";
import { ConnectorError, type ProviderContext } from "./provider-contract";
export const carouselCases: { name: string; run: () => void | Promise<void> }[] = [];
const test = (name: string, run: () => void | Promise<void>) => carouselCases.push({ name, run });
const at = "2026-11-03T10:00:00.000Z",
  later = "2026-11-03T10:10:00.000Z";
function draft(count = 3): PublicationDraft {
  return {
    id: randomUUID(),
    source: {
      projectId: "own-design",
      projectRevision: 1,
      title: "Own carousel",
      brandKey: "default",
      brandLabel: "Own",
      formatId: "portrait",
      kind: "post",
      slides: count,
      snapshotHash: "a".repeat(64),
    },
    kind: "image",
    carousel: true,
    carouselAltTexts: Array.from({ length: count }, (_, i) => "Description " + i),
    slideIndex: 0,
    caption: "Approved caption",
    altText: "Own image",
    platform: "instagram",
    connectionMode: "native",
    delivery: "automatic",
    accountId: randomUUID(),
    scheduledAt: later,
    timeZone: "Europe/Berlin",
  };
}
function image(index: number): PublishingMedia {
  return {
    id: randomUUID(),
    kind: "image",
    slideIndex: index,
    mimeType: "image/jpeg",
    width: 1080,
    height: 1350,
    bytes: 100,
    sha256: String((index % 9) + 1).repeat(64),
    sourceHash: "a".repeat(64),
    createdAt: at,
  };
}
function prepared(count = 3) {
  let value = newPublication(draft(count), at);
  for (let i = count - 1; i >= 0; i--) value = prepareCarouselItem(value, image(i), at);
  return value;
}
test("a multiple-slide Studio source remains a single image until carousel is explicit", () => {
  const input = draft();
  delete input.carousel;
  delete input.carouselAltTexts;
  const value = newPublication(input, at);
  assert.ok(!value.carousel);
  assert.equal(value.mediaItems, undefined);
  assert.ok(!validCarouselSource(input));
  assert.ok(!publicationContentKey(value, null).includes('"carousel":'));
});
test("partial uploads cannot be approved and out-of-order images become a complete ordered sequence", () => {
  let value = newPublication(draft(), at);
  value = prepareCarouselItem(value, image(2), at);
  assert.equal(value.media, null);
  assert.equal(value.status, "draft");
  assert.throws(() => approveNative(value, "owner", 1, at));
  value = prepareCarouselItem(value, image(0), at);
  assert.equal(value.media!.slideIndex, 0);
  assert.ok(!carouselItemsReady(value));
  value = prepareCarouselItem(value, image(1), at);
  assert.equal(value.status, "prepared");
  assert.deepEqual(
    value.mediaItems!.map(x => x.slideIndex),
    [0, 1, 2],
  );
  assert.ok(carouselItemsReady(value));
  assert.ok(nativeApprovalValid(approveNative(value, "owner", 1, at)));
});
test("carousel rejects cross-source media, repeated file ids, dimensions, range and legacy delivery", () => {
  const value = prepareCarouselItem(newPublication(draft(), at), image(0), at);
  for (const media of [
    { ...image(1), sourceHash: "b".repeat(64) },
    { ...image(1), id: value.media!.id },
    { ...image(1), width: 1000 },
    { ...image(1), slideIndex: 3 },
    { ...image(1), mimeType: "video/mp4" as const },
  ])
    assert.throws(() => prepareCarouselItem(value, media, at));
  assert.throws(() => newPublication({ ...draft(), connectionMode: undefined }, at));
  assert.throws(() => newPublication(draft(21), at));
  assert.throws(() => newPublication({ ...draft(), platform: "threads" }, at));
});
test("all twenty approved images and per-image descriptions are bound to one approval", () => {
  const value = approveNative(prepared(20), "owner", 1, at);
  assert.ok(nativeApprovalValid(value));
  const items = [...value.mediaItems!];
  [items[1], items[2]] = [items[2], items[1]];
  for (const changed of [
    { ...value, mediaItems: items },
    { ...value, mediaItems: value.mediaItems!.map((m, i) => (i === 3 ? { ...m, sha256: "f".repeat(64) } : m)) },
    { ...value, carouselAltTexts: value.carouselAltTexts!.map((t, i) => (i === 2 ? "Unapproved" : t)) },
    { ...value, mediaItems: value.mediaItems!.slice(0, -1) },
  ])
    assert.ok(!nativeApprovalValid(changed));
  assert.throws(() => approveNative(prepared(), "owner", 1, "2026-11-03T10:06:00.000Z"), /fünf Minuten/);
});
test("edits revoke the sequence approval and a changed Studio source clears every old file", () => {
  const original = approveNative(prepared(), "owner", 1, at),
    changed = savePublication(
      original,
      { ...draft(), id: original.id, source: original.source, caption: "Changed" },
      at,
    );
  assert.equal(changed.approval, null);
  assert.deepEqual(changed.mediaItems, original.mediaItems);
  const other = savePublication(
    changed,
    { ...draft(), id: original.id, source: { ...draft().source, snapshotHash: "e".repeat(64) } },
    at,
  );
  assert.equal(other.media, null);
  assert.equal(other.mediaItems, undefined);
  assert.throws(() =>
    prepareCarouselItem({ ...original, process: { ...original.process, publishStartedAt: at } }, image(0), at),
  );
});
function provider(count = 3) {
  let next = 18000000000000100n,
    status = "FINISHED";
  const calls: { path: string; body: Record<string, unknown> | null }[] = [];
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input)),
      body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ path: url.pathname, body });
    if (url.pathname.endsWith("/content_publishing_limit"))
      return Response.json({ data: [{ quota_usage: 0, config: { quota_total: 100 } }] });
    if (url.pathname.endsWith("/media")) return Response.json({ id: String(next++) });
    if (url.pathname.endsWith("/media_publish")) return Response.json({ id: "18000000000099999" });
    return Response.json({ status_code: status });
  };
  const client = createInstagramClient({ fetch: fetcher, now: () => at }),
    context: ProviderContext = {
      app: { clientId: "own-app", clientSecret: "fixture-only" },
      session: {
        accessToken: "fixture-only",
        subject: "17841400000000123",
        scopes: ["instagram_business_basic", "instagram_business_content_publish"],
        issuedAt: at,
        expiresAt: "2027-01-01T00:00:00.000Z",
      },
      target: { id: "17841400000000123", kind: "profile", label: "Own" },
      post: {
        id: randomUUID(),
        generation: 2,
        kind: "image",
        carousel: true,
        carouselAltTexts: Array.from({ length: count }, (_, i) => "Alt " + i),
        caption: "Own caption",
        altText: "Fallback",
        title: "Own",
        scheduledAt: later,
      },
      media: {
        bytes: new Uint8Array(100),
        mimeType: "image/jpeg",
        width: 1080,
        height: 1350,
        sha256: "a".repeat(64),
        items: Array.from({ length: count }, () => ({
          bytes: new Uint8Array(100),
          mimeType: "image/jpeg",
          width: 1080,
          height: 1350,
          sha256: "a".repeat(64),
        })),
      },
      mediaUrl: "https://owned.example/cover",
      mediaUrls: Array.from({ length: count }, (_, i) => "https://owned.example/signed/" + i),
      state: {},
      now: at,
      key: "own:2",
      checkpoint: async state => {
        context.state = structuredClone(state);
      },
    };
  return { client, context, calls, setStatus: (s: string) => (status = s) };
}
test("Instagram checkpoints each carousel child, waits for processing, then publishes exactly one parent", async () => {
  const f = provider();
  assert.equal((await f.client.prepare(f.context)).ready, false);
  assert.equal(f.context.state.instagramContainerId, undefined);
  await f.client.poll(f.context);
  await f.client.poll(f.context);
  assert.equal(f.calls.filter(c => c.path.endsWith("/media")).length, 3);
  f.setStatus("IN_PROGRESS");
  assert.equal((await f.client.poll(f.context)).ready, false);
  assert.equal(f.context.state.instagramContainerId, undefined);
  f.setStatus("FINISHED");
  await f.client.poll(f.context);
  assert.ok(f.context.state.instagramContainerId);
  const creates = f.calls.filter(c => c.path.endsWith("/media"));
  assert.equal(creates.length, 4);
  for (let i = 0; i < 3; i++) {
    assert.equal(creates[i].body!.is_carousel_item, "true");
    assert.equal(creates[i].body!.alt_text, "Alt " + i);
    assert.equal(creates[i].body!.caption, undefined);
    assert.equal(creates[i].body!.image_url, "https://owned.example/signed/" + i);
  }
  assert.equal(creates[3].body!.media_type, "CAROUSEL");
  assert.equal(creates[3].body!.caption, "Own caption");
  assert.equal(String(creates[3].body!.children).split(",").length, 3);
  assert.equal((await f.client.poll(f.context)).ready, true);
  assert.equal((await f.client.publish(f.context)).outcome, "published");
  assert.equal(f.calls.filter(c => c.path.endsWith("/media_publish")).length, 1);
});
test("carousel preparation rejects missing signed URLs and malformed images before final I/O", async () => {
  for (const failure of ["urls", "shape", "count"]) {
    const f = provider();
    if (failure === "urls") f.context.mediaUrls = [];
    else if (failure === "shape") f.context.media!.items![1].width = 800;
    else f.context.media!.items!.pop();
    await assert.rejects(() => f.client.prepare(f.context), ConnectorError);
    assert.equal(f.calls.filter(c => c.path.endsWith("/media")).length, 0);
    assert.equal(f.calls.filter(c => c.path.endsWith("/media_publish")).length, 0);
  }
});
test("a failed child prevents creating or publishing a carousel parent", async () => {
  const f = provider(2);
  await f.client.prepare(f.context);
  await f.client.poll(f.context);
  f.setStatus("ERROR");
  await assert.rejects(() => f.client.poll(f.context));
  assert.equal(f.calls.filter(c => c.body?.media_type === "CAROUSEL").length, 0);
  assert.equal(f.calls.filter(c => c.path.endsWith("/media_publish")).length, 0);
});
