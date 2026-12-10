import { dateLocale, type Language } from "../i18n/language";

/**
 * @param language - decides the date format and calendar.
 * @param withTime - adds the time of day.
 * @returns a formatter that shows Bangkok time.
 */
export function scanDateFormat(language: Language, withTime = false): Intl.DateTimeFormat {
  const time: Intl.DateTimeFormatOptions = withTime ? { timeStyle: "short" } : {};
  return new Intl.DateTimeFormat(dateLocale(language), { dateStyle: "medium", ...time, timeZone: "Asia/Bangkok" });
}
