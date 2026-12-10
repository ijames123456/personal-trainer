import { en, th, type MessageKey } from "./messages";

export const LANGUAGES = ["th", "en"] as const;

/** A language the UI is written in. */
export type Language = (typeof LANGUAGES)[number];

/** localStorage key. A UI preference, not health data. */
export const LANGUAGE_KEY = "language";

const KNOWN_LANGUAGES: ReadonlySet<string> = new Set<string>(LANGUAGES);

const DICTIONARIES: Record<Language, Record<MessageKey, string>> = { en, th };

/** Values for the `{name}` marks of a message. */
export type MessageParams = Readonly<Record<string, string | number>>;

/** Returns the text of a key in the current language. */
export type Translate = (key: MessageKey, params?: MessageParams) => string;

/**
 * Type guard for a stored value.
 * @param value - any string, or null.
 * @returns true when value is one of LANGUAGES.
 */
function isLanguage(value: string | null): value is Language {
  return value !== null && KNOWN_LANGUAGES.has(value);
}

/**
 * Chooses the language to start with: the saved choice, else the phone's.
 * @param saved - what localStorage holds, or null.
 * @param browser - `navigator.language`, such as `th-TH`.
 * @returns `th` or `en`.
 */
export function detectLanguage(saved: string | null, browser: string): Language {
  if (isLanguage(saved)) return saved;
  return browser.toLowerCase().startsWith("th") ? "th" : "en";
}

/**
 * Builds the translate function of one language.
 * @param language - the language to use.
 * @returns a function that looks up a key and fills in its `{name}` marks.
 */
export function translator(language: Language): Translate {
  const dictionary = DICTIONARIES[language];
  return (key, params = {}) =>
    dictionary[key].replace(/\{(\w+)\}/g, (mark, name: string) => String(params[name] ?? mark));
}

/**
 * Locale for dates. `th-TH` shows the Buddhist year; `en-GB` keeps day before
 * month, as used in Thailand.
 * @param language - the UI language.
 * @returns a BCP 47 locale.
 */
export function dateLocale(language: Language): string {
  return language === "th" ? "th-TH" : "en-GB";
}
