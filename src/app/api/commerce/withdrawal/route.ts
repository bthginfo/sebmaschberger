import { AppError, rateLimit } from "@/lib/db";
import { publishedContent } from "@/lib/content";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import { digest } from "@/lib/security";
import { withdrawalInput } from "@/lib/commerce/withdrawal-input";
import { receiveWithdrawal } from "@/lib/commerce/withdrawal-service";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = handler(async request => {
  sameOrigin(request);
  await rateLimit(ipKey(request, "withdrawal"), 5, 900);
  const { config } = await publishedContent();
  if (!config.modules?.commerce?.consumerSales)
    throw new AppError("Diese Funktion ist derzeit nicht eingerichtet.", 404);
  const input = withdrawalInput.parse(await readJson(request, 12000));
  // The declaration is always received. Only the receipt mail is limited per recipient, so nobody can flood an inbox
  // with receipts; once that allowance is used up, the receipt waits as "failed" in the CMS inbox, where staff can send
  // it again, and the customer still gets the confirmation on screen. Refusing the declaration instead would let anyone
  // who knows a customer's address block that customer's withdrawal.
  const recipient = "withdrawal-recipient:" + digest(input.email.toLowerCase());
  const mayMail = () =>
    rateLimit(recipient, 8, 3600).then(
      () => true,
      error => {
        if (error instanceof AppError && error.status === 429) return false;
        throw error;
      },
    );
  return json(await receiveWithdrawal(input, mayMail), 201);
});
