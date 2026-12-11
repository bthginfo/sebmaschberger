/** Types of catalogue.mjs (the template catalogue inside the AI guide). */
export interface TemplateCategory {
  theme: string;
  category: string;
  categoryEn: string;
  templates: Template[];
}
export interface Template {
  id: string;
  layout: string;
  title: string;
  titleEn: string;
  usage: string;
  usageEn: string;
  script: string;
}
export interface CatalogueEntry extends Template {
  theme: string;
  category: string;
  categoryEn: string;
}
export const CATALOGUE_START: string;
export const CATALOGUE_END: string;
export function renderCatalogue(categories: TemplateCategory[]): string;
export function renderOverview(categories: TemplateCategory[], lang?: "de" | "en"): string;
export function renderTemplateDirectory(categories: TemplateCategory[], lang?: "de" | "en"): string;
export function parseCatalogue(markdown: string): CatalogueEntry[];
