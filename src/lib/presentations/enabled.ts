import type { SiteConfig } from "../types";

/** The Presentation Studio is off unless the saved draft switches it on. Kept free of other imports for the admin page. */
export function presentationStudioEnabledIn(config: Pick<SiteConfig, "modules"> | undefined): boolean {
  return config?.modules?.presentationStudio?.enabled === true;
}
