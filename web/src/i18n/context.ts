import { createContext, useContext } from "react";
import { translator, type Language, type Translate } from "./language";

export interface I18n {
  language: Language;
  setLanguage: (language: Language) => void;
  t: Translate;
}

/** English without a provider, so a component can be tested on its own. */
export const I18nContext = createContext<I18n>({
  language: "en",
  setLanguage: () => undefined,
  t: translator("en"),
});

/**
 * Reads the current language.
 * @returns the language, its setter and the translate function.
 */
export function useI18n(): I18n {
  return useContext(I18nContext);
}
