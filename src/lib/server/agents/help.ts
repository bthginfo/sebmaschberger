import { getRecord, getState, listInquiries, listRecords } from "@/lib/db";
import { assistantRequestSchema } from "@/lib/assistant/model";
import {
  guidedAssistantHelp,
  summarizeAssistantInquiries,
  assistantHelpTopic,
  type AssistantHelpFacts,
} from "../assistant/help";
export async function agentHelp(
  topic: "cms" | "inquiries" | "shop" | "social",
  question: string,
  socialAvailable = true,
) {
  const { draft } = await getState(),
    config = draft.config;
  const request = assistantRequestSchema.parse({
    kind: "help",
    prompt: question,
    context: { brandName: config.name.trim().slice(0, 160) || "Website", helpTopic: topic },
  });
  topic = assistantHelpTopic(request);
  const facts: AssistantHelpFacts = { pageCount: draft.pages.length };
  if (topic === "inquiries") facts.inquiries = summarizeAssistantInquiries(await listInquiries());
  if (topic === "shop") {
    const store = await getRecord<{ orders?: { status: string; fulfillment: string }[] }>("commerce", "state"),
      products = config.modules?.commerce?.products ?? [];
    facts.shop = {
      enabled: config.modules?.commerce?.enabled === true,
      products: products.length,
      activeProducts: products.filter(p => p.active).length,
      orders: store?.orders?.length ?? 0,
      unfulfilledPaid: store?.orders?.filter(o => o.status === "paid" && o.fulfillment === "pending").length ?? 0,
      paymentCredentials: Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      paymentsEnabled: process.env.COMMERCE_CHECKOUT_ENABLED === "1",
    };
  }
  if (topic === "social") {
    const modules = config.modules as
        { socialStudio?: { enabled: boolean }; socialPublishing?: { enabled: boolean } } | undefined,
      views = socialAvailable
        ? [
            ...(await listRecords<{ view: { status: string; expiresAt?: string | null } }>(
              "social-connector-accounts",
            )),
            ...(await listRecords<{ view: { status: string; expiresAt?: string | null } }>(
              "social-publishing-connections",
            )),
          ].map(r => r.view)
        : [],
      expired = (v: (typeof views)[number]) =>
        v.status === "expired" ||
        (v.status === "connected" && Boolean(v.expiresAt) && Date.parse(v.expiresAt!) <= Date.now());
    facts.social = {
      available: socialAvailable,
      studioEnabled: modules?.socialStudio?.enabled === true,
      plannerEnabled: modules?.socialPublishing?.enabled === true,
      storedConnected: views.filter(v => v.status === "connected" && !expired(v)).length,
      storedExpired: views.filter(expired).length,
    };
  }
  return guidedAssistantHelp(request, facts);
}
