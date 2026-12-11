"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "./admin-ui";
import { useAdminLanguage } from "./admin-language";
import type { FlyerStudioProps } from "./flyers/flyer-studio";

function Loading() {
  const { t } = useAdminLanguage();
  return (
    <section className="cms-empty" style={{ flex: 1 }} role="status" aria-live="polite">
      <LoaderCircle className="cms-spin" size={24} aria-hidden="true" />
      <p>{t("Flyer Studio wird geöffnet …")}</p>
    </section>
  );
}

/** Kept outside the ordinary admin bundle: no editor, fonts, templates or PDF code is loaded until the switched-on
 * Flyer Studio is opened. The module's API and font route answer 404 while it is switched off. */
const Studio = dynamic(() => import("./flyers/flyer-studio"), { ssr: false, loading: () => <Loading /> });

export function FlyerStudioLoader(props: FlyerStudioProps) {
  return <Studio {...props} />;
}
