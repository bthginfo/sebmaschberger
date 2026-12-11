import type { NextConfig } from "next";

// Files from /public keep their names across deployments, so only versioned names may be cached
// for good: a "-v2" in the file or folder name (aperture-v1.mp4, atelier-v2/film.mp4) or a ?v= query.
// Everything else can be replaced in place and is reused for a day, then refreshed in the background.
// The typefaces in /cms-fonts are requested with ?v=<content version> (src/lib/font-preload.ts) and so cached for good.
// Paths must end in a file extension, so CMS pages (slugs without dots) never match.
const publicAssetDirs = "assets|cms-fonts|media|placeholders|social-studio|workspace-app";
const publicAsset = `/:dir(${publicAssetDirs})/:file(.+\\.\\w+)`;
const versionedPublicAsset = `/:dir(${publicAssetDirs})/:file(.*-v\\d+(?:/.+)?\\.\\w+)`;
const dailyCache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
const immutableCache = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const config: NextConfig = {
  poweredByHeader: false,
  // The Flyer Studio's fonts live outside public/ and reach only the module's own private route (and its server trace).
  // The Presentation Studio composes its document from the kit sources at runtime (engine, styles, library, guide) and
  // embeds the website's fonts from the same folder.
  outputFileTracingIncludes: {
    "/api/admin/flyers/\\[\\[\\.\\.\\.operation\\]\\]": ["./src/assets/flyer-fonts/**/*"],
    "/api/presentations/studio/\\[id\\]": [
      "./src/lib/presentation-studio/kit/**/*",
      "./src/lib/presentation-studio/*.mjs",
      "./src/lib/presentation-studio/brands/site/**/*",
      "./src/assets/flyer-fonts/**/*",
    ],
    "/api/admin/presentations/\\[\\[\\.\\.\\.operation\\]\\]": [
      "./src/lib/presentation-studio/kit/**/*",
      "./src/lib/presentation-studio/*.mjs",
      "./src/lib/presentation-studio/brands/site/**/*",
      "./src/assets/flyer-fonts/**/*",
    ],
    "/api/mcp": [
      "./src/lib/presentation-studio/kit/**/*",
      "./src/lib/presentation-studio/*.mjs",
      "./src/lib/presentation-studio/brands/site/**/*",
      "./src/assets/flyer-fonts/**/*",
    ],
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**.public.blob.vercel-storage.com" }],
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400,
  },
  // The partner page was removed in December 2026. Old links (Instagram bio, bookmarks) land on the start page.
  async redirects() {
    return [
      { source: "/partner", destination: "/", permanent: true },
      { source: "/en/partners", destination: "/en", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // OAuth return documents generate a stricter per-request nonce policy.
      // A matching static Next header would overwrite that response policy.
      // The studio document of the Presentation Studio sends its own policy (script hash, sandbox, frame-ancestors 'self').
      // The CMS and the members area get theirs with a script nonce per request from src/proxy.ts.
      {
        source: "/:path((?!api/social/connectors/callback/|api/presentations/studio/|admin(?:/|$)|members(?:/|$)).*)",
        headers: [
          { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
        ],
      },
      {
        source: "/portal/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/coach/:path(access|edit|view)/:rest*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      // Share pages of the Presentation Studio only: a CMS page /praesentation stays indexable and cacheable.
      {
        source: "/praesentation/:path(zugang|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/members/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      { source: "/workspace-sw.js", headers: [{ key: "Cache-Control", value: "no-store" }] },
      // Later rules win for the same header: versioned names override the daily default.
      { source: publicAsset, headers: dailyCache },
      { source: "/icon.svg", headers: dailyCache },
      { source: publicAsset, has: [{ type: "query", key: "v" }], headers: immutableCache },
      { source: versionedPublicAsset, headers: immutableCache },
      {
        source: "/api/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      // Font files of the Flyer Studio: private to signed-in CMS users, reused by their browser for a day.
      {
        source: "/api/admin/flyers/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "private, max-age=86400" }],
      },
      // Preview pictures of the Presentation Studio: private, the address names the picture's revision (v=…).
      {
        source: "/api/admin/presentations/thumbnail",
        headers: [{ key: "Cache-Control", value: "private, max-age=86400" }],
      },
      // The offline studio download: a private attachment, never rendered on this origin.
      {
        source: "/api/admin/presentations/offline",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Content-Security-Policy", value: "sandbox; default-src 'none'" },
        ],
      },
      // Framed by the CMS editor and the share page of this website only.
      { source: "/api/presentations/studio/:id", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      {
        source: "/demo/:creator/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};
export default config;
