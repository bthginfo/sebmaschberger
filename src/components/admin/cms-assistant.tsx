"use client";

// The assistant of the workspace frame with everything it needs to plan pages: the section catalogue of this website
// and the code that turns a plan into a page. Both arrive with the assistant (cms-assistant-loader.tsx), not with the
// frame.
import { useMemo } from "react";
import { Assistant, type AssistantProps } from "@/components/assistant/assistant";
import type { AssistantContext, AssistantPagePlan } from "@/lib/assistant/model";
import { applyAssistantPagePlan, assistantSectionCatalog } from "@/lib/assistant/pages";
import type { SiteConfig } from "@/lib/types";

export type CmsAssistantProps = Omit<AssistantProps, "context" | "onCreatePage"> & {
  /** The draft's configuration: its modules decide which sections a page plan may use. */
  config: SiteConfig;
  context: Omit<AssistantContext, "availableSections">;
  /** `apply` builds the page from the plan (pure; it throws with a message for the person when the plan does not fit). */
  onCreatePage?: (
    page: AssistantPagePlan,
    capturedContext: AssistantContext,
    apply: typeof applyAssistantPagePlan,
  ) => { ok: boolean; error?: string };
};

export function CmsAssistant({ config, context, onCreatePage, ...props }: CmsAssistantProps) {
  const availableSections = useMemo(() => assistantSectionCatalog({ config }), [config]);
  return (
    <Assistant
      {...props}
      context={{ ...context, availableSections }}
      onCreatePage={
        onCreatePage
          ? (page, capturedContext) => onCreatePage(page, capturedContext, applyAssistantPagePlan)
          : undefined
      }
    />
  );
}
