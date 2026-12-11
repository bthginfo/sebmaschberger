import test from "node:test";
import assert from "node:assert/strict";
import { replyAddress, replyTarget } from "../src/lib/mail-reply";

test("reply addresses accept one plain mailbox and reject header injection", () => {
  assert.equal(replyTarget(" kunde@beispiel.de "), "kunde@beispiel.de");
  assert.equal(replyTarget(undefined), undefined);
  assert.equal(replyTarget(""), undefined);
  assert.equal(replyTarget("a@b.de\r\nBcc: x@y.de"), undefined);
  assert.equal(replyTarget("a@b.de, c@d.de"), undefined);
  assert.equal(replyTarget("Name <a@b.de>"), undefined);
  assert.equal(replyTarget("ohne-domain@"), undefined);
  assert.equal(replyTarget("x".repeat(250) + "@b.de"), undefined);
});

test("replies go to the stored recipient when the sender address differs", () => {
  assert.equal(replyAddress({ from: "kontakt@seite.de", to: "inhaber@mail.de" }), "inhaber@mail.de");
  assert.equal(replyAddress({ from: "Inhaber@Mail.de", to: "inhaber@mail.de" }), undefined);
  assert.equal(replyAddress({ from: "kontakt@seite.de", to: "" }), undefined);
});
