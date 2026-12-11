import "server-only";
import { randomUUID } from "node:crypto";
import { AppError, mutateRecord, updateExistingRecord } from "../db";
import { digest } from "../security";
import { sendWithdrawalReceipt } from "../mail";
import type { Inquiry } from "../types";
import { withdrawalReceipt } from "./withdrawal";
import type { WithdrawalInput } from "./withdrawal-input";

type Withdrawal = Inquiry & {
  kind: "withdrawal";
  submissionHash: string;
  receiptLease?: { id: string; until: number };
};

/**
 * Sends the receipt unless it was sent already or another request is sending it. `mayMail` is asked right before the
 * mail would go out; when it declines (or fails), the receipt stays "failed", so staff see it in the inbox and can send
 * it again. The received declaration is never affected.
 */
export async function deliverWithdrawalReceipt(id: string, mayMail: () => Promise<boolean> = async () => true) {
  const leaseId = randomUUID(),
    now = Date.now();
  const claimed = await updateExistingRecord<Withdrawal>("inquiries", id, record => {
    if (record.kind !== "withdrawal") throw new AppError("Dieser Widerruf wurde nicht gefunden.", 404);
    if (record.emailStatus === "sent" || (record.receiptLease?.until ?? 0) > now) return record;
    return { ...record, emailStatus: "pending", receiptLease: { id: leaseId, until: now + 90000 } };
  });
  if (!claimed) throw new AppError("Dieser Widerruf wurde nicht gefunden.", 404);
  if (claimed.receiptLease?.id !== leaseId) return claimed;
  let status: Inquiry["emailStatus"] = "failed";
  try {
    if (await mayMail()) status = await sendWithdrawalReceipt(claimed);
  } catch {
    // The declaration remains received and can be confirmed again from the inbox.
  }
  return (
    (await updateExistingRecord<Withdrawal>("inquiries", id, record =>
      record.receiptLease?.id === leaseId ? { ...record, emailStatus: status, receiptLease: undefined } : record,
    )) ?? { ...claimed, emailStatus: status }
  );
}

/** Stores the declaration first, then tries the receipt mail; the declaration counts as received either way. */
export async function receiveWithdrawal(input: WithdrawalInput, mayMail?: () => Promise<boolean>) {
  const id = "widerruf-" + input.requestId;
  const submissionHash = digest(JSON.stringify([input.name, input.email, input.contract]));
  const entry: Withdrawal = {
    id,
    kind: "withdrawal",
    submissionHash,
    name: input.name,
    email: input.email,
    phone: "",
    subject: "Vertrag widerrufen",
    message: input.contract,
    createdAt: new Date().toISOString(),
    status: "new",
    note: "",
    emailStatus: "pending",
  };
  await mutateRecord<Withdrawal>("inquiries", id, entry, current => {
    if (current.kind !== "withdrawal" || current.submissionHash !== submissionHash) {
      throw new AppError(
        "Dieser Vorgang wurde bereits mit anderen Angaben erfasst. Bitte öffnen Sie das Formular neu.",
        409,
      );
    }
    return current;
  });
  const result = await deliverWithdrawalReceipt(id, mayMail);
  return { id, receivedAt: result.createdAt, confirmation: withdrawalReceipt(result), delivery: result.emailStatus };
}
