import { use } from "react";
import type { AdminLanguage } from "./locale";

export type AdminDictionary = Readonly<Record<string, string>>;

/**
 * An English dictionary of the CMS. German is the language of the source texts, so a workspace shown in German never
 * downloads one: `load` is an `import()` of a `*.en.ts` file and runs when English is shown for the first time.
 * tests/admin-bundle-boundaries.test.ts keeps every `*.en.ts` file behind such an import.
 */
export type EnglishCatalogue = {
  /** The dictionaries in lookup order, once they have arrived. */
  readonly loaded: readonly AdminDictionary[] | undefined;
  /** One request per catalogue. Resolves to null when the file could not be fetched; it never rejects. */
  load(): Promise<readonly AdminDictionary[] | null>;
  /** After a failed request: the next `load()` asks again. */
  retry(): void;
};

export function englishCatalogue(load: () => Promise<readonly AdminDictionary[]>): EnglishCatalogue {
  let loaded: readonly AdminDictionary[] | undefined;
  let pending: Promise<readonly AdminDictionary[] | null> | undefined;
  return {
    get loaded() {
      return loaded;
    },
    load() {
      return (pending ??= load().then(
        dictionaries => (loaded = dictionaries),
        () => null,
      ));
    },
    retry() {
      if (!loaded) pending = undefined;
    },
  };
}

/**
 * The dictionaries for `language`, or undefined for German and after a failed download. While the file is on its way
 * the component suspends: the server waits and sends English, the browser keeps that markup until it can hydrate,
 * and a language change at runtime (a transition in AdminLanguageProvider) keeps the German screen until then.
 */
export function useEnglishCatalogue(catalogue: EnglishCatalogue, language: AdminLanguage) {
  if (language !== "en") return undefined;
  return catalogue.loaded ?? use(catalogue.load()) ?? undefined;
}

/** The English text for a German source text, or undefined when these dictionaries do not hold it. */
export function englishText(dictionaries: readonly AdminDictionary[] | undefined, message: string) {
  if (dictionaries)
    for (const dictionary of dictionaries) if (Object.hasOwn(dictionary, message)) return dictionary[message];
  return undefined;
}
