import { z } from "zod";

export const PROPOSAL_PATH = "/projektfreigabe";
export const proposalZone = "Europe/Berlin";
const common = { inquiryId: z.uuid(), revision: z.number().int().nonnegative() };
const details = {
  title: z
    .string("Bitte einen Titel für den Vorschlag angeben.")
    .trim()
    .min(3, "Bitte einen Titel mit mindestens 3 Zeichen angeben.")
    .max(150, "Bitte den Titel auf 150 Zeichen kürzen."),
  description: z
    .string("Bitte den Vorschlag beschreiben.")
    .trim()
    .min(10, "Bitte den Vorschlag mit mindestens 10 Zeichen beschreiben.")
    .max(4000, "Bitte die Beschreibung auf 4.000 Zeichen kürzen."),
  validDays: z.union([z.literal(3), z.literal(7), z.literal(14), z.literal(30)], "Bitte eine Antwortfrist wählen."),
};
const proposalPriceMessage = "Bitte einen Gesamtpreis zwischen 0,00 € und 999.999,99 € angeben.";
const proposalMinutesMessage = "Bitte eine Dauer zwischen 15 und 240 Minuten angeben.";
const proposalDetails = z.discriminatedUnion("kind", [
  z
    .object({
      ...details,
      kind: z.literal("offer"),
      priceCents: z
        .number(proposalPriceMessage)
        .int(proposalPriceMessage)
        .min(0, proposalPriceMessage)
        .max(99999999, proposalPriceMessage),
    })
    .strict(),
  z
    .object({
      ...details,
      kind: z.literal("appointment"),
      time: z.string("Bitte Datum und Uhrzeit des Termins angeben.").max(16),
      minutes: z
        .number(proposalMinutesMessage)
        .int(proposalMinutesMessage)
        .min(15, proposalMinutesMessage)
        .max(240, proposalMinutesMessage),
    })
    .strict(),
]);
export const proposalChange = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("issue"), proposal: proposalDetails }).strict(),
  z.object({ ...common, action: z.literal("revoke") }).strict(),
]);
export const proposalAccess = z
  .object({
    key: z.string().regex(/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/i),
    action: z.enum(["read", "accept", "decline"]),
  })
  .strict();
export type ProposalView = {
  revision: number;
  status: "offered" | "accepted" | "declined" | "revoked";
  title: string;
  description: string;
  kind: "offer" | "appointment";
  priceCents?: number;
  startsAt?: string;
  minutes?: number;
  createdAt: string;
  expiresAt: string;
  decidedAt?: string;
};
export type StoredProposal = ProposalView & { tokenHash?: string };
export function proposalView({ tokenHash: _secret, ...view }: StoredProposal): ProposalView {
  return view;
}
export const proposalStatusLabels = {
  offered: "Zur Freigabe",
  accepted: "Angenommen",
  declined: "Abgelehnt",
  revoked: "Zurückgezogen",
};
