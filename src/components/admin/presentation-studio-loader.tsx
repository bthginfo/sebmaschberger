"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "./admin-ui";
import { useAdminLanguage } from "./admin-language";
import type { PresentationStudioProps } from "./presentations/presentation-studio";

function Loading() {
  const { t } = useAdminLanguage();
  return (
    <section className="cms-empty" style={{ flex: 1 }} role="status" aria-live="polite">
      <LoaderCircle className="cms-spin" size={24} aria-hidden="true" />
      <p>{t("Präsentationen werden geöffnet …")}</p>
    </section>
  );
}

/** Kept outside the ordinary admin bundle: no studio host, dialogs or texts are loaded until the switched-on
 * Presentation Studio is opened. The module's API and studio document answer 404 while it is switched off. */
const Studio = dynamic(() => import("./presentations/presentation-studio"), { ssr: false, loading: () => <Loading /> });

export function PresentationStudioLoader(props: PresentationStudioProps) {
  return <Studio {...props} />;
}
