"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MergeConflict, PresenceEntry, PresentationView } from "@/lib/presentations/model";

// The page side of the studio's postMessage bridge (src/lib/presentation-studio/kit/engine/37-host.js). The studio
// runs in a sandboxed iframe with an opaque origin ("null"): messages are accepted only from that iframe's window, with
// that origin and with the key this page gave the frame (?k=…, echoed by the studio). Answers go out only while the
// studio is there: after kn:bye (reload, navigation) nothing is posted until the next keyed kn:ready, so a document the
// frame navigated to never receives the deck or the presence of others. The studio itself never reaches the network.
// Saving, images, presence and exports go through `api` (CMS or share link).
//
// Collaboration without polling: the page talks to the server only on events. The studio saves in bundles (three
// seconds after the last change, Ctrl+S, before leaving); presence is reported when the studio opens, when the tab
// comes back into focus, after a slide change (bundled) and when the page is left. Every answer carries the stored
// revision; a newer one is merged into the open studio slide by slide.

export type SaveBody = {
  id: string;
  base: number;
  script: string;
  assets: string[];
  force?: boolean;
  resolve?: { expect: number; choices: Record<string, "mine" | "theirs" | "both"> };
};
/**
 * Answer of a save (as src/lib/presentations/store.ts SaveResult). Any other refusal, also a 409 without `reason`,
 * reaches the bridge as an error: the API wrappers throw it, so it never turns into an offer to overwrite.
 */
export type SaveAnswer =
  | { ok: true; revision: number; merged?: string; by?: string; updatedAt: string }
  | {
      ok: false;
      conflict: true;
      reason: "slides" | "base";
      conflicts: (MergeConflict & { mineLabel: string; theirsLabel: string })[];
      revision: number;
      by: string;
    }
  | { ok: false; reason: "assets"; missing: string[]; revision: number };

export type StudioApi = {
  save(body: SaveBody): Promise<SaveAnswer>;
  uploadAsset(name: string, data: string): Promise<void>;
  /** As many as fit into one response; `later` are asked for again. */
  assets(names: string[]): Promise<{ assets: Record<string, string>; later?: string[] }>;
  item(): Promise<PresentationView>;
  presence(
    body: { event: "open" | "focus" | "slide" | "save" | "leave"; slide?: string; index?: number; editing?: boolean },
    keepalive?: boolean,
  ): Promise<{ presence: Omit<PresenceEntry, "tab">[]; revision: number; updatedBy: string }>;
  pickImage?(): Promise<{ data: string; alt: string } | null>;
  thumbnail?(data: string, revision: number): Promise<void>;
};

export type SaveState = "saved" | "pending" | "saving" | "error" | "conflict";
export type Conflict = {
  conflicts: (MergeConflict & { mineLabel: string; theirsLabel: string })[];
  mine: string;
  base: number;
  revision: number;
  by: string;
};

/** Random key of one studio frame (base64url, 24 characters). */
export function frameKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** A message of the studio in this frame, or null: right window, opaque origin, own key, the studio's format. */
export function studioMessage(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null | undefined,
  key: string,
): ({ type: string } & Record<string, unknown>) | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const message = event.data as Record<string, unknown> | null;
  if (
    !message ||
    typeof message !== "object" ||
    message.source !== "presentation-studio" ||
    typeof message.type !== "string" ||
    message.key !== key
  )
    return null;
  return message as { type: string } & Record<string, unknown>;
}

const refsOf = (script: string) => [
  ...new Set([...script.matchAll(/asset:([A-Za-z0-9_-]{1,40})/g)].map(match => match[1])),
];
const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

/**
 * Requests of the studio that only the page can carry out (the sandboxed frame never navigates or leaves the studio):
 * "KI verbinden" opens the AI connections of the CMS (an optional anchor names a part of that view), the dialog
 * "Mit KI" asks for the offline file through the page's own export.
 */
export type StudioRequests = {
  navigate?: (to: "agents", anchor?: string) => void;
  download?: (format: "html") => void;
};

export function useStudioBridge({
  presentation,
  api,
  readonly,
  requests,
}: {
  presentation: PresentationView;
  api: StudioApi;
  readonly: boolean;
  requests?: StudioRequests;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  // Made in the browser after mounting (a server-rendered key would differ from the browser's); the frame waits for it.
  const [key, setKey] = useState("");
  useEffect(() => setKey(frameKey()), []);
  /** True between the studio's kn:ready and its kn:bye: only then does anything go into the frame. */
  const armed = useRef(false);
  const [ready, setReady] = useState(false);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [state, setState] = useState<SaveState>("saved");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(presentation.updatedAt);
  const [presence, setPresence] = useState<Omit<PresenceEntry, "tab">[]>([]);
  const [slide, setSlide] = useState<{ id: string; index: number; edit: boolean }>({ id: "", index: 0, edit: false });
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [error, setError] = useState("");
  const revision = useRef(presentation.revision);
  const known = useRef(new Set<string>(Object.keys(presentation.assets)));
  const inStudio = useRef(new Set<string>());
  const pending = useRef(new Map<string, (value: { ok: boolean; value?: unknown; error?: string }) => void>());
  const sequence = useRef(0);
  const saving = useRef(false);
  const lastThumb = useRef(0);
  const slideTimer = useRef(0);
  const apiRef = useRef(api);
  apiRef.current = api;
  const requestsRef = useRef(requests);
  requestsRef.current = requests;
  const slideRef = useRef(slide);
  slideRef.current = slide;

  // "*": the sandboxed studio has no origin to name; `armed` makes sure it is still the studio that receives this.
  const post = useCallback((message: Record<string, unknown>) => {
    if (armed.current) frame.current?.contentWindow?.postMessage(message, "*");
  }, []);
  /** Request to the studio; resolves with its kn:reply. */
  const request = useCallback(
    <T>(type: string, payload: Record<string, unknown> = {}, timeout = 120000) =>
      new Promise<T>((resolve, reject) => {
        const id = `h${(sequence.current += 1)}`;
        const timer = window.setTimeout(() => {
          pending.current.delete(id);
          reject(new Error("timeout"));
        }, timeout);
        pending.current.set(id, reply => {
          window.clearTimeout(timer);
          if (reply.ok) resolve(reply.value as T);
          else reject(new Error(reply.error || "studio"));
        });
        post({ type, id, ...payload });
      }),
    [post],
  );

  /** Images of the stored version the studio does not have yet. */
  const missingAssets = useCallback(async (names: string[]) => {
    let queue = names.filter(name => !inStudio.current.has(name));
    const result: Record<string, string> = {};
    while (queue.length) {
      const chunk = queue.slice(0, 20);
      const { assets: loaded, later = [] } = await apiRef.current.assets(chunk);
      const got = Object.keys(loaded);
      Object.assign(result, loaded);
      got.forEach(name => inStudio.current.add(name));
      // The server answers in parts below the response limit and names what it left for the next request.
      if (!got.length) break;
      queue = [...later.filter(name => chunk.includes(name) && !loaded[name]), ...queue.slice(chunk.length)];
    }
    return result;
  }, []);

  /** The stored version into the studio; `discard` replaces unsaved changes there (the studio's "reload"). */
  const adoptStored = useCallback(
    async (by?: string, discard = false) => {
      const item = await apiRef.current.item();
      const assets = await missingAssets(refsOf(item.script));
      Object.keys(item.assets).forEach(name => known.current.add(name));
      revision.current = item.revision;
      setSavedAt(item.updatedAt);
      await request("kn:remote", {
        script: item.script,
        assets,
        rev: item.revision,
        by: by ?? item.updatedBy.name,
        ...(discard ? { resolved: true } : {}),
      });
      if (discard) {
        setState("saved");
        setError("");
      }
    },
    [missingAssets, request],
  );

  const reportPresence = useCallback(
    async (event: "open" | "focus" | "slide" | "save" | "leave", keepalive = false) => {
      try {
        const current = slideRef.current;
        const answer = await apiRef.current.presence(
          { event, slide: current.id, index: current.index, editing: current.edit },
          keepalive,
        );
        if (event === "leave") return;
        setPresence(answer.presence);
        post({
          type: "kn:presence",
          id: null,
          people: answer.presence.map(entry => ({
            id: entry.person,
            name: entry.name,
            slide: entry.slide,
            editing: entry.editing,
          })),
        });
        if (answer.revision > revision.current && !saving.current) await adoptStored(answer.updatedBy);
      } catch {
        /* presence is a courtesy; the next event tries again */
      }
    },
    [adoptStored, post],
  );

  const thumbnail = useCallback(
    async (force = false) => {
      if (!apiRef.current.thumbnail || readonly) return;
      if (!force && Date.now() - lastThumb.current < 90_000) return;
      lastThumb.current = Date.now();
      try {
        const { blob } = await request<{ blob: Blob }>(
          "kn:capture",
          { index: 0, width: 480, format: "image/webp" },
          30000,
        );
        const data = await blobToDataUrl(blob);
        await apiRef.current.thumbnail(data, revision.current);
      } catch {
        /* the overview keeps the previous picture */
      }
    },
    [readonly, request],
  );

  const upload = useCallback(async (files: Record<string, string>) => {
    for (const [name, data] of Object.entries(files)) {
      if (known.current.has(name)) continue;
      await apiRef.current.uploadAsset(name, data);
      known.current.add(name);
      inStudio.current.add(name);
    }
  }, []);

  const save = useCallback(
    async (message: {
      id: string;
      script: string;
      names: string[];
      fresh: Record<string, string>;
      rev: number | null;
      force?: boolean;
    }) => {
      saving.current = true;
      setState("saving");
      const reply = (value: Record<string, unknown>) => post({ type: "kn:reply", id: message.id, ...value });
      try {
        await upload(message.fresh ?? {});
        const base = typeof message.rev === "number" ? message.rev : revision.current;
        const body = {
          id: presentation.id,
          base,
          script: message.script,
          assets: message.names ?? [],
          ...(message.force ? { force: true } : {}),
        };
        let answer = await apiRef.current.save(body);
        if (!answer.ok && answer.reason === "assets") {
          // Files the server no longer has (or never got): upload them again from the studio and save once more.
          answer.missing.forEach(name => known.current.delete(name));
          const { assets } = await request<{ assets: Record<string, string> }>("kn:get");
          await upload(
            Object.fromEntries(answer.missing.filter(name => assets?.[name]).map(name => [name, assets[name]])),
          );
          answer = await apiRef.current.save(body);
          if (!answer.ok && answer.reason === "assets")
            throw new Error(
              "Einige Bilder oder Videos konnten nicht übertragen werden. Bitte die Bilder neu einsetzen und erneut speichern.",
            );
        }
        if (!answer.ok) {
          if (answer.reason === "slides") {
            reply({ ok: false, conflict: true, handled: true });
            const current = await request<{ script: string }>("kn:get").catch(() => ({ script: message.script }));
            setConflict({
              conflicts: answer.conflicts,
              mine: current.script,
              base,
              revision: answer.revision,
              by: answer.by,
            });
            setState("conflict");
          } else if (answer.reason === "base") {
            // Too old to merge: the studio offers reloading or overwriting (the server keeps the replaced state as a version).
            reply({ ok: false, conflict: true });
            setState("conflict");
          } else throw new Error("Speichern fehlgeschlagen");
          return;
        }
        revision.current = answer.revision;
        setSavedAt(answer.updatedAt);
        let assets: Record<string, string> | undefined;
        if (answer.merged) assets = await missingAssets(refsOf(answer.merged));
        if (assets && Object.keys(assets).length) await request("kn:assets", { assets }).catch(() => {});
        reply({ ok: true, rev: answer.revision, ...(answer.merged ? { merged: answer.merged, by: answer.by } : {}) });
        setState("saved");
        setError("");
        void thumbnail();
      } catch (problem) {
        const text = problem instanceof Error ? problem.message : "Speichern fehlgeschlagen";
        reply({ ok: false, error: text });
        setState("error");
        setError(text);
      } finally {
        saving.current = false;
      }
    },
    [missingAssets, post, presentation.id, request, thumbnail, upload],
  );

  /** The person decided every conflict: the stored version with these choices goes back into the studio. */
  const resolve = useCallback(
    async (choices: Record<string, "mine" | "theirs" | "both">) => {
      if (!conflict) return;
      const answer = await apiRef.current.save({
        id: presentation.id,
        base: conflict.base,
        script: conflict.mine,
        assets: refsOf(conflict.mine),
        resolve: { expect: conflict.revision, choices },
      });
      if (!answer.ok) {
        if (answer.reason === "slides")
          setConflict({ ...conflict, conflicts: answer.conflicts, revision: answer.revision, by: answer.by });
        return answer;
      }
      revision.current = answer.revision;
      const script = answer.merged ?? conflict.mine;
      const assets = await missingAssets(refsOf(script));
      await request("kn:remote", { script, assets, rev: answer.revision, resolved: true });
      setConflict(null);
      setState("saved");
      setSavedAt(answer.updatedAt);
      return answer;
    },
    [conflict, missingAssets, presentation.id, request],
  );

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      const message = studioMessage(event, frame.current?.contentWindow, key) as MessageEvent["data"];
      if (!message) return;
      if (message.type === "kn:reply") {
        const done = pending.current.get(message.id);
        if (done) {
          pending.current.delete(message.id);
          done(message);
        }
        return;
      }
      if (message.type === "kn:bye") {
        // The studio reloads or the frame leaves it: open requests fail now, nothing more goes in until kn:ready.
        armed.current = false;
        setReady(false);
        for (const [id, done] of pending.current) {
          pending.current.delete(id);
          done({ ok: false, error: "closed" });
        }
        return;
      }
      if (message.type === "kn:ready") {
        armed.current = true;
        setReady(true);
        (Array.isArray(message.assets) ? message.assets : []).forEach((name: string) => inStudio.current.add(name));
        void reportPresence("open");
        // Images beyond the first part follow now, while the first slide is already on screen.
        const rest = Object.keys(presentation.assets).filter(name => !inStudio.current.has(name));
        if (rest.length) {
          try {
            const assets = await missingAssets(rest);
            if (Object.keys(assets).length) await request("kn:assets", { assets });
          } catch {
            setError("Einige Bilder konnten nicht geladen werden.");
          }
        }
        setAssetsLoaded(true);
        if (!presentation.thumbnail) void thumbnail(true);
      } else if (message.type === "kn:dirty") {
        setDirty(Boolean(message.dirty));
        if (message.dirty) setState(current => (current === "saving" ? current : "pending"));
        // Typed text that ended up unchanged: nothing is waiting to be saved after all.
        else setState(current => (current === "pending" ? "saved" : current));
      } else if (message.type === "kn:save") void save(message);
      else if (message.type === "kn:reload")
        void adoptStored(undefined, true).catch(() =>
          setError("Die gespeicherte Fassung konnte nicht geladen werden."),
        );
      else if (message.type === "kn:slide") {
        setSlide({ id: String(message.slide || ""), index: Number(message.index) || 0, edit: Boolean(message.edit) });
        window.clearTimeout(slideTimer.current);
        slideTimer.current = window.setTimeout(() => void reportPresence("slide"), 2500);
      } else if (message.type === "kn:navigate") {
        if (message.to === "agents")
          requestsRef.current?.navigate?.(
            "agents",
            typeof message.anchor === "string" && /^[a-z0-9-]{1,40}$/.test(message.anchor) ? message.anchor : undefined,
          );
      } else if (message.type === "kn:download") {
        if (message.format === "html") requestsRef.current?.download?.("html");
      } else if (message.type === "kn:pick-image") {
        const reply = (value: Record<string, unknown>) => post({ type: "kn:reply", id: message.id, ...value });
        try {
          reply({ ok: true, value: (await apiRef.current.pickImage?.()) ?? null });
        } catch (problem) {
          reply({ ok: false, error: problem instanceof Error ? problem.message : "media" });
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    adoptStored,
    key,
    missingAssets,
    post,
    presentation.assets,
    presentation.thumbnail,
    reportPresence,
    request,
    save,
    thumbnail,
  ]);

  useEffect(() => {
    if (!ready) return;
    const visible = () => {
      if (document.visibilityState === "visible") void reportPresence("focus");
      else void request("kn:flush", {}, 8000).catch(() => {});
    };
    const focus = () => void reportPresence("focus");
    const leave = () => void reportPresence("leave", true);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", leave);
      window.clearTimeout(slideTimer.current);
      void reportPresence("leave", true);
    };
  }, [ready, reportPresence, request]);

  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);

  /** Saves pending changes now (before leaving, exporting or downloading the script). */
  const flush = useCallback(async () => {
    if (!ready || readonly) return true;
    try {
      const result = await request<{ saved: boolean; dirty: boolean }>("kn:flush", {}, 60000);
      return result.saved !== false;
    } catch {
      return false;
    }
  }, [ready, readonly, request]);

  const exportFile = useCallback(
    async (format: "pptx" | "html") => request<{ blob: Blob; name: string }>("kn:export", { format }, 10 * 60000),
    [request],
  );
  const capture = useCallback(
    async (index: number, width = 1920) =>
      (await request<{ blob: Blob }>("kn:capture", { index, width, format: "image/png" }, 60000)).blob,
    [request],
  );
  const print = useCallback(() => request("kn:print"), [request]);
  const setEdit = useCallback((on: boolean) => request<{ edit: boolean }>("kn:edit", { on }), [request]);
  const goTo = useCallback((slideId: string) => request("kn:goto", { slide: slideId }), [request]);
  const importPptx = useCallback((blob: Blob) => request("kn:import", { blob }), [request]);
  const reloadStored = useCallback(() => adoptStored(), [adoptStored]);
  const openAi = useCallback(() => {
    post({ type: "kn:ai", id: null });
    frame.current?.focus();
  }, [post]);

  return {
    frame,
    key,
    openAi,
    ready,
    assetsLoaded,
    state,
    dirty,
    savedAt,
    presence,
    slide,
    conflict,
    error,
    revision,
    resolve,
    flush,
    exportFile,
    capture,
    print,
    setEdit,
    goTo,
    importPptx,
    reloadStored,
    dismissConflict: () => setConflict(null),
  };
}

export { blobToDataUrl };
