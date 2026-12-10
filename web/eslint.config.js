import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["error", { allowConstantExport: true }],
      // The app handles health data: nothing may reach the console.
      "no-console": "error",
    },
  },
  {
    // Health and personal data stay on the device, so these folders may not reach the API.
    files: ["src/profile/**/*.{ts,tsx}", "src/inbody/**/*.{ts,tsx}", "src/workouts/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["**/api/*", "**/api"] }],
      "no-restricted-globals": ["error", "fetch", "XMLHttpRequest", "WebSocket", "EventSource"],
      "no-restricted-properties": [
        "error",
        { object: "navigator", property: "sendBeacon" },
        { object: "window", property: "fetch" },
        { object: "globalThis", property: "fetch" },
      ],
    },
  },
  // src/sync and src/auth may reach the API. Only src/sync may also read the
  // profile store, and what it sends is listed in sync/profileApi.ts.
  {
    // Config files are plain JS and are not part of the app tsconfig.
    files: ["**/*.js"],
    ...tseslint.configs.disableTypeChecked,
  },
);
