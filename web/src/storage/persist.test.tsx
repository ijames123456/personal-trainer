import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "../i18n/LanguageProvider";
import { readPersistence } from "./persist";
import { StorageStatus } from "./StorageStatus";

/**
 * @param persisted - what `persisted()` does.
 * @returns a stand-in for `navigator.storage`.
 */
function fakeStorage(persisted: () => Promise<boolean>): StorageManager {
  return { persisted } as unknown as StorageManager;
}

describe("readPersistence", () => {
  it("maps the browser's answer", async () => {
    await expect(readPersistence(fakeStorage(() => Promise.resolve(true)))).resolves.toBe("persisted");
    await expect(readPersistence(fakeStorage(() => Promise.resolve(false)))).resolves.toBe("not_persisted");
  });

  it("says unknown without the API or when it fails", async () => {
    await expect(readPersistence(undefined)).resolves.toBe("unknown");
    await expect(readPersistence(fakeStorage(() => Promise.reject(new Error("no"))))).resolves.toBe("unknown");
    await expect(readPersistence({} as StorageManager)).resolves.toBe("unknown");
  });
});

describe("StorageStatus", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("warns that the data can be deleted", async () => {
    vi.stubGlobal("navigator", { storage: fakeStorage(() => Promise.resolve(false)), language: "en" });
    render(
      <LanguageProvider>
        <StorageStatus />
      </LanguageProvider>,
    );
    expect(await screen.findByText(/may delete|อาจลบ/)).toBeInTheDocument();
  });
});
