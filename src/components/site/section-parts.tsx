"use client";

import type { ComponentType } from "react";

// Parts of sections that only some pages show (contact form, booking, blog list, visual sections …) are loaded with
// the page that uses them (next/dynamic at the call site; the server still renders them and names their files in the
// document). The CMS registers the same components from its own bundle (./editing.tsx), so its preview renders them
// at once, exactly like before the split.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loaded = new Map<string, ComponentType<any>>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function registerSectionParts(parts: Record<string, ComponentType<any>>) {
  for (const [name, component] of Object.entries(parts)) loaded.set(name, component);
}

/** `Lazy` is the next/dynamic version of the part registered under `name`. */
export function sectionPart<P extends object>(name: string, Lazy: ComponentType<P>): ComponentType<P> {
  function Part(props: P) {
    const Loaded = loaded.get(name) as ComponentType<P> | undefined;
    return Loaded ? <Loaded {...props} /> : <Lazy {...props} />;
  }
  Part.displayName = name;
  return Part;
}
