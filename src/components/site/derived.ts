/** Settings areas a canvas part can come from (ids of settingTabs in src/components/admin/site-settings.tsx). */
export type DerivedSettings = "contact" | "navigation";

/**
 * CMS canvas only: marks a part a design derives from other content or from the settings (the live opening status,
 * the contact details of a contact section, the office hours), so the editor can say where it is changed
 * (CanvasEditorTools shows the note and a button to the source). `label` is a German CMS text with an English entry in
 * src/lib/admin-i18n/core.en.ts. Returns no attributes on the website.
 */
export function derivedFrom(
  editable: boolean | undefined,
  label: string,
  source: { section?: string; settings?: DerivedSettings } = {},
): Record<`data-${string}`, string> {
  if (!editable) return {};
  return {
    "data-cms-source": label,
    ...(source.section ? { "data-cms-source-section": source.section } : {}),
    ...(source.settings ? { "data-cms-source-settings": source.settings } : {}),
  };
}
