export const THEMES = ["ember", "volt", "electric"] as const;

/** A colour theme. Light or dark still follows the system, inside each theme. */
export type Theme = (typeof THEMES)[number];

/** localStorage key. A UI preference, not health data. */
export const THEME_KEY = "theme";

/**
 * The header colour of each theme, repeated from `--color-bar` in index.css:
 * the browser's `theme-color` meta tag cannot read a CSS variable.
 */
export const BAR_COLOURS: Readonly<Record<Theme, { light: string; dark: string }>> = {
  ember: { light: "#c2410c", dark: "#c2410c" },
  volt: { light: "#3f6212", dark: "#365314" },
  electric: { light: "#1d4ed8", dark: "#1e40af" },
};

/** How long a theme change fades. Same length as in index.css. */
export const FADE_MS = 250;

const KNOWN_THEMES: ReadonlySet<string> = new Set<string>(THEMES);

/**
 * Type guard for a stored value.
 * @param value - any string, or null.
 * @returns true when value is one of THEMES.
 */
function isTheme(value: string | null): value is Theme {
  return value !== null && KNOWN_THEMES.has(value);
}

/**
 * Reads the saved choice. Storage can throw (blocked by the browser), and a
 * preference must never break the app.
 * @returns the saved theme, or `ember`.
 */
export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return isTheme(saved) ? saved : "ember";
  } catch {
    return "ember";
  }
}

/**
 * Saves the choice; a failure only means it is forgotten next time.
 * @param theme - the chosen theme.
 */
export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Nothing to do: the choice still applies until the page is closed.
  }
}

/**
 * Points the page at a theme: the `data-theme` attribute selects the CSS
 * tokens, and the meta tags colour the browser's status bar.
 * @param theme - the theme to show.
 */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = meta.media.includes("dark") ? BAR_COLOURS[theme].dark : BAR_COLOURS[theme].light;
  }
}

/** The pending end of a CSS fade. */
let fadeTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * For browsers without View Transitions: switches colour transitions on only
 * while the theme changes, so hover and focus are not slowed down afterwards.
 * @param update - changes the page.
 */
function fadeWithCss(update: () => void): void {
  const root = document.documentElement;
  root.classList.add("theme-fading");
  // Reading a layout value makes the browser register the transition first.
  root.getBoundingClientRect();
  update();
  // A second change restarts the clock, so its fade is not cut short.
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => {
    root.classList.remove("theme-fading");
  }, FADE_MS);
}

/**
 * Runs a change of colours as a cross-fade instead of a jump.
 * @param update - changes the page; must do so synchronously.
 */
export function withFade(update: () => void): void {
  // `matchMedia` is missing in jsdom, although the DOM types say it exists.
  if (typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  if ("startViewTransition" in document) {
    document.startViewTransition(update);
    return;
  }
  fadeWithCss(update);
}
