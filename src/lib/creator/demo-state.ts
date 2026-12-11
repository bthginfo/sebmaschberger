import type { CmsState, ImageValue, MediaAsset, WebsiteContent } from "../types";
import { isolateWebsiteMedia, isolatedMediaUrl } from "../isolated-media";
export interface DemoState {
  state: CmsState;
  media: MediaAsset[];
}
const fixtureFingerprints = new WeakMap<WebsiteContent, string>();
/** Version the untouched public fixture, never the visitor's edited draft or rewritten links. */
export function demoFixtureFingerprint(content: WebsiteContent): string {
  const cached = fixtureFingerprints.get(content);
  if (cached) return cached;
  const json = JSON.stringify(content);
  let hash = 0x811c9dc5;
  for (let index = 0; index < json.length; index++) {
    hash ^= json.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  const fingerprint = (hash >>> 0).toString(16).padStart(8, "0");
  fixtureFingerprints.set(content, fingerprint);
  return fingerprint;
}
export const demoStorageKey = (content: WebsiteContent) =>
  "ws-creator-demo-v2:" + content.config.modules?.creator?.demoBasePath + ":" + demoFixtureFingerprint(content);

export function newDemoState(content: WebsiteContent): DemoState {
  content = isolateWebsiteMedia(content);
  const now = new Date().toISOString();
  const images: ImageValue[] = content.pages.flatMap(p =>
    p.sections.flatMap(s =>
      [
        s.content.image,
        ...(s.content.images ?? []),
        ...(s.content.items ?? []).flatMap(i => [i.image, i.poster]),
      ].filter((i): i is ImageValue => Boolean(i)),
    ),
  );
  const seen = new Set<string>();
  return {
    state: {
      draft: structuredClone(content),
      published: structuredClone(content),
      revision: 1,
      revisions: [],
      updatedAt: now,
      publishedAt: now,
    },
    media: images
      .filter(i => {
        if (seen.has(i.src)) return false;
        seen.add(i.src);
        return true;
      })
      .map((i, index) => ({
        id: "demo-" + index,
        url: i.src,
        name: i.alt || "Beispielbild",
        alt: i.alt,
        position: i.position,
        type: "image/webp",
        size: 0,
        createdAt: now,
      })),
  };
}
export function saveDemoDraft(data: DemoState, content: WebsiteContent): DemoState {
  return {
    ...data,
    state: {
      ...data.state,
      draft: isolateWebsiteMedia(content),
      revision: data.state.revision + 1,
      updatedAt: new Date().toISOString(),
    },
  };
}
export function publishDemo(data: DemoState): DemoState {
  data = { ...data, state: { ...data.state, draft: isolateWebsiteMedia(data.state.draft) } };
  const now = new Date().toISOString();
  return {
    ...data,
    state: {
      ...data.state,
      published: structuredClone(data.state.draft),
      revision: data.state.revision + 1,
      publishedAt: now,
      revisions: [
        {
          id: crypto.randomUUID(),
          createdAt: now,
          label: "Demo-Veröffentlichung",
          content: structuredClone(data.state.draft),
        },
        ...data.state.revisions,
      ].slice(0, 10),
    },
  };
}
export function readDemoState(storage: Pick<Storage, "getItem">, key: string, fallback: WebsiteContent): DemoState {
  try {
    const raw = storage.getItem(key);
    if (raw) {
      const value = JSON.parse(raw) as DemoState;
      if (
        value?.state?.draft?.version === 1 &&
        value.state.published?.version === 1 &&
        Array.isArray(value.state.draft.pages) &&
        Array.isArray(value.media)
      )
        return {
          state: {
            ...value.state,
            draft: isolateWebsiteMedia(value.state.draft),
            published: isolateWebsiteMedia(value.state.published),
            revisions: (value.state.revisions ?? []).map(revision => ({
              ...revision,
              content: revision.content ? isolateWebsiteMedia(revision.content) : undefined,
            })),
          },
          media: value.media.filter(asset => Boolean(isolatedMediaUrl(asset.url))),
        };
    }
  } catch {}
  return newDemoState(fallback);
}
