import type { Metadata } from "next";
import { CheckoutPreview } from "@/components/site/checkout-preview";
import { DocumentLanguage } from "@/components/site/document-language";
import type { DemoQuery } from "@/lib/commerce/preview-data";
import { preloadWorkspaceFont } from "@/lib/font-preload";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Order preview",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Preview(props: {
  params: Promise<{ view?: string[] }>;
  searchParams: Promise<DemoQuery>;
}) {
  preloadWorkspaceFont();
  const [{ view }, query] = await Promise.all([props.params, props.searchParams]);
  return (
    <>
      <DocumentLanguage lang="en" />
      <CheckoutPreview language="en" route={view ?? []} query={query} />
    </>
  );
}
