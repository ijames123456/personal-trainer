import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Remove rendered components and fake globals (such as fetch) after each test,
// so one test cannot leak into the next.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
