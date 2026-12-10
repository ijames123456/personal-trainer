import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { I18nContext } from "./context";
import { LANGUAGE_KEY, detectLanguage, translator, type Language } from "./language";

/**
 * Reads the saved choice. Storage can throw (blocked by the browser), and a
 * preference must never break the app.
 * @returns the saved value, or null.
 */
function readSaved(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Saves the choice; a failure only means it is forgotten next time.
 * @param language - the chosen language.
 */
function save(language: Language) {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Nothing to do: the choice still applies until the page is closed.
  }
}

/**
 * Holds the language for the whole app and keeps `<html lang>` in step, so
 * screen readers and line breaking use the right rules.
 * @param props - children are the app.
 * @returns the context provider.
 */
export function LanguageProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [language, setState] = useState<Language>(() => detectLanguage(readSaved(), navigator.language));

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setState(next);
    save(next);
  }, []);

  const value = useMemo(() => ({ language, setLanguage, t: translator(language) }), [language, setLanguage]);

  return <I18nContext value={value}>{children}</I18nContext>;
}
