import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AppHeader } from "../AppHeader";
import { BAR_COLOURS, THEMES, THEME_KEY, applyTheme, readTheme, type Theme } from "./theme";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset["theme"];
  document.documentElement.classList.remove("theme-fading");
});

/**
 * @param css - one half of index.css: the light or the dark part.
 * @param theme - the theme to look up; ember lives in the unnamed rule.
 * @returns the `--color-bar` value of that theme's rule, or undefined.
 */
function barOf(css: string, theme: Theme): string | undefined {
  const selector = theme === "ember" ? "(?:@theme|:root) \\{" : `:root\\[data-theme="${theme}"\\] \\{`;
  return new RegExp(`${selector}[^}]*?--color-bar: (#\\w+);`).exec(css)?.[1];
}

describe("theme", () => {
  it("starts with ember, also when the saved value is unknown", () => {
    expect(readTheme()).toBe("ember");
    localStorage.setItem(THEME_KEY, "pink");
    expect(readTheme()).toBe("ember");
  });

  it("applies and remembers the chosen theme", async () => {
    const user = userEvent.setup();
    render(<AppHeader />);
    expect(screen.queryByRole("button", { name: "Volt" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Settings and account" }));
    await user.click(screen.getByRole("button", { name: "Volt" }));

    expect(document.documentElement.dataset["theme"]).toBe("volt");
    expect(screen.getByRole("button", { name: "Volt" })).toHaveAttribute("aria-pressed", "true");
    expect(readTheme()).toBe("volt");
  });

  it("colours the status bar for each system setting", () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.media = "(prefers-color-scheme: dark)";
    document.head.append(meta);
    applyTheme("electric");
    expect(meta.content).toBe(BAR_COLOURS.electric.dark);
    meta.remove();
  });

  it("keeps the bar colours in step with index.css", () => {
    const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
    const [light = "", dark = ""] = css.split("@media (prefers-color-scheme: dark)");
    for (const theme of THEMES) {
      expect(barOf(light, theme)).toBe(BAR_COLOURS[theme].light);
      // A theme without its own dark value keeps the light one.
      expect(barOf(dark, theme) ?? barOf(light, theme)).toBe(BAR_COLOURS[theme].dark);
    }
  });
});
