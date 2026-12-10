import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExerciseForm } from "../exercises/ExerciseForm";
import { errorKey } from "./errors";
import { LanguageProvider } from "./LanguageProvider";
import { LanguageToggle } from "./LanguageToggle";
import { LANGUAGE_KEY, dateLocale, detectLanguage, translator } from "./language";
import { en, th } from "./messages";

/**
 * Lists the `{name}` marks of a message.
 * @param text - one message.
 * @returns the marks, sorted.
 */
function marks(text: string): string[] {
  return (text.match(/\{\w+\}/g) ?? []).sort((a, b) => a.localeCompare(b));
}

/**
 * Renders the toggle and the add form inside the provider.
 * @returns the user-event instance.
 */
function renderApp() {
  render(
    <LanguageProvider>
      <LanguageToggle />
      <ExerciseForm onCreated={() => undefined} />
    </LanguageProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  localStorage.clear();
});

describe("messages", () => {
  it("uses the same {marks} in both languages", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(marks(th[key]), key).toEqual(marks(en[key]));
    }
  });

  it("fills in a mark", () => {
    expect(translator("en")("name.tooLong", { max: 100 })).toBe("must be at most 100 characters");
  });

  it("has a fallback for an unknown error code", () => {
    expect(errorKey({ code: "new_code", message: "x" })).toBe("error.unknown");
  });
});

describe("dateLocale", () => {
  it("shows the Buddhist year in Thai and the common year in English", () => {
    const date = new Date(2026, 0, 15, 12);
    expect(date.toLocaleString(dateLocale("th"))).toContain("2569");
    expect(date.toLocaleString(dateLocale("en"))).toContain("2026");
  });
});

describe("detectLanguage", () => {
  it("prefers the saved choice, else the browser language", () => {
    expect(detectLanguage("en", "th-TH")).toBe("en");
    expect(detectLanguage(null, "th-TH")).toBe("th");
    expect(detectLanguage("xx", "fr-FR")).toBe("en");
  });
});

describe("LanguageProvider", () => {
  it("switches text already on screen, errors included, and remembers it", async () => {
    const user = renderApp();
    await user.click(screen.getByRole("button", { name: "Add exercise" }));
    expect(screen.getByText("must not be blank")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "ไทย" }));

    expect(screen.getByText("ห้ามเว้นว่าง")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "เพิ่มท่า" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("th");
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe("th");
  });

  it("starts in the saved language", () => {
    localStorage.setItem(LANGUAGE_KEY, "th");
    renderApp();
    expect(screen.getByRole("button", { name: "ไทย" })).toHaveAttribute("aria-pressed", "true");
  });

  it("still works when storage throws", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, clear: () => undefined });
    const user = renderApp();
    await user.click(screen.getByRole("button", { name: "ไทย" }));
    expect(screen.getByRole("button", { name: "เพิ่มท่า" })).toBeInTheDocument();
  });
});
