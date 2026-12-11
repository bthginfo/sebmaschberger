import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { colorModeScript, colorModeScriptHash } from "../src/lib/site-color-mode";
import { proxy } from "../src/proxy";

// The CMS and the members area allow scripts by nonce only. The root layout is prerendered and cannot carry a nonce, so
// its colour mode script is allowed by hash: it removes the public site's dark appearance from <html> on those pages.
test("the CMS policy allows exactly the root layout's colour mode script by its hash", () => {
  const hash = "sha256-" + createHash("sha256").update(colorModeScript).digest("base64");
  assert.equal(colorModeScriptHash, hash, "update colorModeScriptHash in src/lib/site-color-mode.ts");
  assert.match(colorModeScript, /delete document\.documentElement\.dataset\.sebSite/);
  for (const pathname of ["/admin", "/admin/login", "/members"]) {
    const policy = proxy(new NextRequest("https://example.test" + pathname)).headers.get("content-security-policy")!;
    const sources = policy.split(";")[0].split(" ");
    assert.equal(sources.filter(source => source.startsWith("'sha256-")).join(), `'${hash}'`, pathname);
    assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/, pathname);
  }
});
