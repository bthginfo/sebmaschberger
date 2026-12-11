import type { SmtpSettings } from "./types";

const mailbox = /^[^\s@<>"',;:\\]+@[a-z\d-]+(?:\.[a-z\d-]+)+$/iu;

/** A single plain address that is safe to put into a Reply-To header, or undefined. */
export function replyTarget(address: string | undefined): string | undefined {
  const value = address?.trim() ?? "";
  return value.length <= 254 && mailbox.test(value) ? value : undefined;
}

/**
 * Sending services such as Resend send from an address without a mailbox (kontakt@domain). Replies therefore go to the
 * stored recipient address unless a message names its own Reply-To (an inquiry notification answers the sender).
 */
export function replyAddress(smtp: Pick<SmtpSettings, "from" | "to">): string | undefined {
  const to = replyTarget(smtp.to);
  return to && to.toLowerCase() !== smtp.from.trim().toLowerCase() ? to : undefined;
}
