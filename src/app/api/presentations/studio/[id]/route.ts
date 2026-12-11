import { AppError } from "@/lib/db";
import { anyActor } from "@/lib/presentations/guest";
import { readAsset, toDataUrl } from "@/lib/presentations/assets";
import { INLINE_ASSET_BYTES, atLeast, dataUrlLength } from "@/lib/presentations/model";
import { presentationForStudio, requirePresentationStudio } from "@/lib/presentations/store";
import { studioDocument } from "@/lib/presentations/studio";
import { aiConnection } from "@/lib/presentations/connection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Origin of the page that embeds the studio (the CMS or a share page of this website). */
function requestOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  return host ? `${proto}://${host}` : url.origin;
}

/**
 * The studio document of one presentation for the iframe of the CMS editor or the share page: the kit's engine with the
 * website's brand, the deck and the first images. Sandboxed by its own CSP (also when opened directly), framed only by
 * pages of this website, never cached.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  try {
    await requirePresentationStudio();
    const { id } = await params;
    const actor = await anyActor(id);
    const { record, role } = await presentationForStudio(id, actor);
    // Images in the order the deck uses them, up to INLINE_ASSET_BYTES and the room the kit leaves in the response
    // (checked before a file is read); the rest, a large video for example, follows through the page after the first slide.
    const order = [
      ...new Set([...record.script.matchAll(/asset:([A-Za-z0-9_-]{1,40})/g)].map(match => match[1])),
    ].filter(name => record.assets[name]);
    const inline = async (room: number) => {
      const assets: Record<string, string> = {};
      let bytes = 0;
      for (const name of order) {
        const ref = record.assets[name];
        const length = dataUrlLength(ref.type, ref.size) + name.length + 6;
        if (bytes + ref.size > INLINE_ASSET_BYTES || length > room) continue;
        const file = await readAsset(ref.hash);
        if (!file) continue;
        assets[name] = toDataUrl(file.type, file.bytes);
        bytes += ref.size;
        room -= length;
      }
      return assets;
    };
    const readonly = !atLeast(role, "edit");
    // The page's key for this frame: the studio sends it with every message, the page accepts nothing without it.
    const key = new URL(request.url).searchParams.get("k") ?? "";
    // In the CMS (not on share pages) the dialog "Mit KI" offers a connected AI and the offline file through the page.
    const ai =
      actor.kind === "admin" && !readonly ? { ...(await aiConnection(actor.siteRole)), download: true } : undefined;
    const doc = await studioDocument({
      id,
      script: record.script,
      assets: order.length ? inline : {},
      brand: record.brand,
      host: {
        origin: requestOrigin(request),
        rev: record.revision,
        readonly,
        media: actor.kind === "admin" && !readonly,
        ...(ai ? { ai } : {}),
        ...(/^[A-Za-z0-9_-]{16,64}$/.test(key) ? { key } : {}),
      },
    });
    return new Response(doc.html, {
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": doc.csp },
    });
  } catch (error) {
    const status = error instanceof AppError ? error.status : 500;
    if (status === 500)
      console.error("[presentation-studio] studio document", error instanceof Error ? error.name : "error");
    return new Response(status === 404 ? "Nicht gefunden." : "Das Studio konnte nicht geladen werden.", {
      status,
      headers: {
        ...headers,
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'",
      },
    });
  }
}
