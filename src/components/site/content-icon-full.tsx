"use client";

import { contentIcon } from "./content-icon-set";

/** An icon from the whole set (about 90 drawings): the CMS preview and pages whose icons were not sent with the page. */
export function FullContentIcon({ name, size, className }: { name?: string; size: number; className?: string }) {
  const Icon = contentIcon(name);
  return <Icon size={size} strokeWidth={1.65} aria-hidden="true" className={className} />;
}
