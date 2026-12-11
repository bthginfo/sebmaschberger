import { lookup as dnsLookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";

/**
 * OAuth Client ID Metadata Documents (draft-ietf-oauth-client-id-metadata-document, MCP 2026-07-28): a client such as
 * claude.ai identifies itself with an https URL as client_id; the CMS loads the JSON document behind it to learn the
 * client's name and redirect URIs. Fetched only while the owner looks at the consent page.
 *
 * Server-side request forgery: https on the default port only, no IP literals, no single-label or local names, every
 * resolved address must be public, and the connection goes to exactly the address that was checked (no second DNS
 * answer). No redirects, at most 10 KB, 5 seconds; results are cached per instance as the response allows (1–60 min),
 * failures for 30 seconds, so reloading a consent page cannot make this server fetch a failing URL again and again.
 */
export type ClientMetadataDocument = { clientId: string; name: string; redirectUris: string[]; host: string };
export class ClientMetadataError extends Error {}

// Separate lists: a BlockList matches IPv4 addresses against IPv4-mapped IPv6 rules as well.
const blockedV4 = new BlockList(),
  blockedV6 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blockedV4.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [
  ["::", 96],
  ["::ffff:0:0", 96],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const)
  blockedV6.addSubnet(network, prefix, "ipv6");

/** True only for globally routable unicast addresses (no private, loopback, link-local, shared, documentation, multicast, NAT64 or mapped ranges). */
export function publicAddress(address: string): boolean {
  const family = isIP(address);
  if (!family) return false;
  if (family === 4) return !blockedV4.check(address, "ipv4");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return publicAddress(mapped[1]);
  return !blockedV6.check(address, "ipv6");
}

/** Why `value` cannot be a client_id URL this server fetches, or null. */
export function clientMetadataUrlProblem(value: string): string | null {
  if (value.length > 1000) return "client_id URL is too long";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "client_id is not a URL";
  }
  if (url.href !== value) return "client_id URL is not in canonical form";
  if (url.protocol !== "https:") return "client_id URL must use https";
  if (url.username || url.password || url.hash) return "client_id URL must not contain credentials or a fragment";
  if (url.pathname === "/" || !url.pathname) return "client_id URL needs a path";
  if (url.port) return "client_id URL must use the default https port";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return "client_id URL must use a host name";
  if (!host.includes(".") || /\.(?:local|localhost|internal|lan|home|arpa|test|invalid|example)$/i.test(host))
    return "client_id host is not public";
  return null;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** Redirect URIs: https, or http on a loopback host for local clients (RFC 8252); never a fragment or credentials. */
export function redirectUriProblem(value: string): string | null {
  if (typeof value !== "string" || !value || value.length > 2000) return "redirect URI is missing or too long";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "redirect URI is not a URL";
  }
  if (value.includes("#") || url.username || url.password)
    return "redirect URI must not contain a fragment or credentials";
  if (url.protocol === "https:") return null;
  if (url.protocol === "http:" && LOOPBACK.has(url.hostname)) return null;
  return "redirect URI must use https (or http on localhost)";
}
export const loopbackRedirect = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK.has(url.hostname);
  } catch {
    return false;
  }
};
/** Exact match; loopback URIs match on any port (RFC 8252 §7.3; Claude Code registers http://localhost/callback and http://127.0.0.1/callback). */
export function redirectMatches(registered: string, requested: string): boolean {
  if (registered === requested) return true;
  if (!loopbackRedirect(registered) || !loopbackRedirect(requested) || requested.includes("#")) return false;
  const a = new URL(registered),
    b = new URL(requested);
  return a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search && !b.username && !b.password;
}

/** Display names from other parties: no control or format characters (bidi overrides), one line, at most 80 characters. */
export function clientName(value: unknown, fallback = "MCP-Client"): string {
  const text =
    typeof value === "string"
      ? value
          .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80)
          .trim()
      : "";
  return text || fallback;
}

/**
 * Names of well-known AI vendors and the hosts that belong to them (the host itself or a subdomain; `exact` only that
 * host). A client may call itself anything; when its name claims one of these vendors but its verified host (metadata
 * document, else redirect) belongs to none of the vendors it names, the consent page warns.
 */
const VENDORS: { vendor: string; names: string[]; domains: string[]; exact?: string[] }[] = [
  {
    vendor: "Claude (Anthropic)",
    names: ["claude", "anthropic"],
    domains: ["claude.ai", "claude.com", "anthropic.com"],
  },
  { vendor: "ChatGPT (OpenAI)", names: ["chatgpt", "openai"], domains: ["chatgpt.com", "openai.com"] },
  {
    vendor: "Gemini (Google)",
    names: ["gemini", "google"],
    domains: ["google.com"],
    exact: ["oauth-redirect.googleusercontent.com"],
  },
  {
    vendor: "Copilot (Microsoft)",
    names: ["copilot", "microsoft"],
    domains: ["microsoft.com"],
    exact: ["global.consent.azure-apim.net"],
  },
];
// Latin look-alikes from Cyrillic and Greek, and digits used as letters, so „Сlaude“ or „C1aude“ still count as Claude.
const LOOKALIKES: Record<string, string> = {
  а: "a",
  в: "b",
  е: "e",
  ё: "e",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  у: "y",
  х: "x",
  і: "i",
  ї: "i",
  ј: "j",
  ӏ: "l",
  ԁ: "d",
  ԛ: "q",
  ԝ: "w",
  ѕ: "s",
  һ: "h",
  ɡ: "g",
  α: "a",
  β: "b",
  ε: "e",
  ι: "i",
  κ: "k",
  ν: "v",
  ο: "o",
  ρ: "p",
  τ: "t",
  υ: "u",
  χ: "x",
  "0": "o",
  "1": "l",
  "|": "l",
};
const skeleton = (value: string) =>
  [...value.normalize("NFKC").toLowerCase()]
    .map(char => LOOKALIKES[char] ?? char)
    .join("")
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
export function vendorClaim(name: string, host: string): { vendor: string; hosts: string[] } | null {
  const text = skeleton(name),
    hostname = host
      .toLowerCase()
      .replace(/:\d+$/, "")
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");
  const named = VENDORS.filter(entry => entry.names.some(word => text.includes(word)));
  if (
    !named.length ||
    named.some(
      entry =>
        entry.domains.some(domain => hostname === domain || hostname.endsWith("." + domain)) ||
        entry.exact?.includes(hostname),
    )
  )
    return null;
  return { vendor: named[0].vendor, hosts: [...named[0].domains, ...(named[0].exact ?? [])] };
}

/** Validates a fetched document: its client_id must equal the URL, it must name redirect URIs and be a public client. */
export function parseClientMetadataDocument(clientId: string, value: unknown): ClientMetadataDocument {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ClientMetadataError("The client metadata document is not a JSON object.");
  const doc = value as Record<string, unknown>;
  if (doc.client_id !== clientId)
    throw new ClientMetadataError("The client metadata document names a different client_id.");
  if (typeof doc.client_name !== "string" || !doc.client_name.trim())
    throw new ClientMetadataError("The client metadata document has no client_name.");
  const uris = doc.redirect_uris;
  if (
    !Array.isArray(uris) ||
    !uris.length ||
    uris.length > 10 ||
    uris.some(uri => typeof uri !== "string" || redirectUriProblem(uri))
  )
    throw new ClientMetadataError("The client metadata document has no valid redirect_uris.");
  // ChatGPT names private_key_jwt as preference and lists "none" among its methods: the intersection with this server is "none".
  const methods = Array.isArray(doc.token_endpoint_auth_methods_supported)
    ? doc.token_endpoint_auth_methods_supported
    : [];
  if (
    doc.token_endpoint_auth_method !== undefined &&
    doc.token_endpoint_auth_method !== "none" &&
    !methods.includes("none")
  )
    throw new ClientMetadataError('Only public clients (token_endpoint_auth_method "none") are supported.');
  if ("client_secret" in doc || "client_secret_expires_at" in doc)
    throw new ClientMetadataError("A client metadata document must not contain a client secret.");
  if (
    doc.grant_types !== undefined &&
    (!Array.isArray(doc.grant_types) || !doc.grant_types.includes("authorization_code"))
  )
    throw new ClientMetadataError("The client does not use the authorization code grant.");
  if (doc.response_types !== undefined && (!Array.isArray(doc.response_types) || !doc.response_types.includes("code")))
    throw new ClientMetadataError("The client does not use the code response type.");
  return {
    clientId,
    name: clientName(doc.client_name),
    redirectUris: [...new Set(uris as string[])],
    host: new URL(clientId).host,
  };
}

type Resolve = (host: string) => Promise<{ address: string; family: number }[]>;
type Download = (
  url: URL,
  address: { address: string; family: number },
  limits: { timeoutMs: number; maxBytes: number },
) => Promise<{ status: number; cacheControl: string; body: string }>;
const resolveAll: Resolve = host => dnsLookup(host, { all: true, verbatim: true });

/** One GET to the checked address (SNI and Host stay the name), without redirects, proxies or connection reuse. */
const download: Download = (url, target, { timeoutMs, maxBytes }) =>
  new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error: Error | null, value?: { status: number; cacheControl: string; body: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value!);
    };
    const req = httpsRequest(
      {
        protocol: "https:",
        hostname: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        method: "GET",
        servername: url.hostname,
        agent: false,
        headers: { accept: "application/json", "user-agent": "website-cms-oauth/1.0" },
        lookup: ((_host: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) =>
          options?.all ? callback(null, [target]) : callback(null, target.address, target.family)) as never,
      },
      response => {
        const status = response.statusCode ?? 0,
          length = Number(response.headers["content-length"] || 0);
        if (status !== 200 || length > maxBytes) {
          response.destroy();
          finish(
            new ClientMetadataError(
              status === 200
                ? "The client metadata document is too large."
                : "The client metadata document answered with HTTP " + status + ".",
            ),
          );
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            response.destroy();
            finish(new ClientMetadataError("The client metadata document is too large."));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () =>
          finish(null, {
            status,
            cacheControl: String(response.headers["cache-control"] ?? ""),
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
        response.on("error", error => finish(error));
      },
    );
    const timer = setTimeout(() => {
      req.destroy();
      finish(new ClientMetadataError("The client metadata document did not answer in time."));
    }, timeoutMs);
    req.on("error", error =>
      finish(
        error instanceof ClientMetadataError
          ? error
          : new ClientMetadataError("The client metadata document could not be loaded."),
      ),
    );
    req.end();
  });

const cache = new Map<string, { document: ClientMetadataDocument; until: number }>(),
  failures = new Map<string, { error: unknown; until: number }>();
const FAILURE_MS = 30_000;
function cacheSeconds(header: string) {
  if (/no-store|no-cache/i.test(header)) return 0;
  const age = /max-age=(\d+)/i.exec(header);
  return Math.min(3600, Math.max(60, age ? Number(age[1]) : 300));
}

export async function fetchClientMetadataDocument(
  clientId: string,
  options: { resolve?: Resolve; download?: Download; timeoutMs?: number; maxBytes?: number; now?: () => number } = {},
): Promise<ClientMetadataDocument> {
  const now = options.now ?? Date.now,
    cached = cache.get(clientId);
  if (cached && cached.until > now()) return cached.document;
  const problem = clientMetadataUrlProblem(clientId);
  if (problem) throw new ClientMetadataError(problem);
  const failed = failures.get(clientId);
  if (failed && failed.until > now()) throw failed.error;
  try {
    const document = await loadClientMetadataDocument(clientId, options, now);
    failures.delete(clientId);
    return document;
  } catch (error) {
    failures.delete(clientId);
    if (failures.size >= 100) failures.delete(failures.keys().next().value!);
    failures.set(clientId, { error, until: now() + FAILURE_MS });
    throw error;
  }
}
async function loadClientMetadataDocument(
  clientId: string,
  options: { resolve?: Resolve; download?: Download; timeoutMs?: number; maxBytes?: number },
  now: () => number,
): Promise<ClientMetadataDocument> {
  const url = new URL(clientId);
  let addresses: { address: string; family: number }[];
  try {
    addresses = await (options.resolve ?? resolveAll)(url.hostname);
  } catch {
    throw new ClientMetadataError("The client_id host could not be resolved.");
  }
  if (!addresses.length || addresses.some(entry => !publicAddress(entry.address)))
    throw new ClientMetadataError("The client_id host does not resolve to public addresses only.");
  const result = await (options.download ?? download)(url, addresses[0], {
    timeoutMs: options.timeoutMs ?? 5000,
    maxBytes: options.maxBytes ?? 10 * 1024,
  });
  let json: unknown;
  try {
    json = JSON.parse(result.body);
  } catch {
    throw new ClientMetadataError("The client metadata document is not valid JSON.");
  }
  const document = parseClientMetadataDocument(clientId, json),
    seconds = cacheSeconds(result.cacheControl);
  if (seconds) {
    if (cache.size >= 50) cache.delete(cache.keys().next().value!);
    cache.set(clientId, { document, until: now() + seconds * 1000 });
  }
  return document;
}
