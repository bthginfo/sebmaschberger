import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { createNonce, workspaceContentSecurityPolicy } from "../src/lib/workspace-csp";
import { proxy, config as proxyConfig } from "../src/proxy";
import nextConfig from "../next.config";

// The CMS and the members area run scripts only with the nonce of their request (src/proxy.ts).
const workspacePaths = [
  "/admin",
  "/admin/login",
  "/admin/presentations/abc",
  "/members",
  "/members/login",
  "/members/coach/plays",
];
const otherPaths = [
  "/",
  "/leistungen",
  "/administration",
  "/members-club",
  "/en/contact",
  "/api/admin/save",
  "/coach/view/abc",
  "/workspace-sw.js",
];

test("the policy allows scripts by nonce and never by inline or eval in production", () => {
  const policy = workspaceContentSecurityPolicy("abc123");
  assert.equal(
    policy,
    "script-src 'self' 'nonce-abc123' 'strict-dynamic'; worker-src 'self' blob:; base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
  );
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
  assert.match(
    workspaceContentSecurityPolicy("abc123", true),
    /script-src 'self' 'nonce-abc123' 'strict-dynamic' 'unsafe-eval';/,
  );
});

test("every request gets its own nonce of 128 random bits", () => {
  const nonces = new Set(Array.from({ length: 200 }, createNonce));
  assert.equal(nonces.size, 200);
  for (const nonce of nonces) {
    assert.match(nonce, /^[A-Za-z0-9+/]{22}==$/);
    assert.equal(Buffer.from(nonce, "base64").length, 16);
  }
});

test("the proxy sends the same policy to Next.js and to the browser", () => {
  const policies = [1, 2].map(() => {
    const response = proxy(
      new NextRequest("https://example.test/admin/login", {
        headers: { "content-security-policy": "script-src 'nonce-fromclient'" },
      }),
    );
    const sent = response.headers.get("content-security-policy")!;
    assert.match(sent, /^script-src 'self' 'nonce-[A-Za-z0-9+/]{22}==' 'strict-dynamic'/);
    // NextResponse.next({ request }) forwards the replaced request headers under this prefix.
    assert.equal(response.headers.get("x-middleware-request-content-security-policy"), sent);
    assert.doesNotMatch(sent, /fromclient/);
    return sent;
  });
  assert.notEqual(policies[0], policies[1]);
});

test("the proxy runs for the CMS and the members area only, the static policy for everything else", async () => {
  const proxied = (pathname: string) => proxyConfig.matcher.some(source => getPathMatch(source)(pathname));
  const rules = await nextConfig.headers!();
  const staticPolicy = (pathname: string) =>
    rules
      .filter(rule => getPathMatch(rule.source)(pathname))
      .flatMap(rule => rule.headers)
      .filter(header => header.key === "Content-Security-Policy")
      .map(header => header.value);
  for (const pathname of workspacePaths) {
    assert.equal(proxied(pathname), true, pathname);
    assert.deepEqual(staticPolicy(pathname), [], pathname);
  }
  for (const pathname of otherPaths) {
    assert.equal(proxied(pathname), false, pathname);
    assert.equal(staticPolicy(pathname).length, 1, pathname);
  }
});
