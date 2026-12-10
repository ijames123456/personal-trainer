import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AppHeader } from "../AppHeader";
import { BAR_COLOURS, THEMES, THEME_KEY, applyTheme, readTheme } from "./theme";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset["theme"];
});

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

    await user.click(screen.getByRole("button", { name: "Theme settings" }));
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
    for (const theme of THEMES) {
      expect(css).toContain(`--color-bar: ${BAR_COLOURS[theme].light};`);
      expect(css).toContain(`--color-bar: ${BAR_COLOURS[theme].dark};`);
    }
  });
});
