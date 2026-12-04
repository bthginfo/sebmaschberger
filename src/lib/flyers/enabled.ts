import type { SiteConfig } from "../types";

/** The Flyer Studio is off unless the saved draft switches it on. Kept free of other imports for the admin page. */
export function flyerStudioEnabledIn(config: Pick<SiteConfig, "modules"> | undefined): boolean {
  return config?.modules?.flyerStudio?.enabled === true;
}
