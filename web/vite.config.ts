import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { manifest } from "./src/pwa/manifest.ts";

// The browser calls /api/..., and the dev server forwards it to the Go API.
// Same origin means no CORS, and the session cookie is sent without extra
// settings. In a deployment deploy/Caddyfile does the same job.
// API_TARGET lets you point at another port when 8080 is busy.
const apiTarget = process.env["API_TARGET"] ?? "http://127.0.0.1:8080";

// Shared by `npm run dev` and `npm run preview` (the built app, with its
// service worker; the dev server runs without one).
const proxy = {
  "/api": {
    target: apiTarget,
    // Keep the Host header: the API compares it with Origin (CSRF check) when a
    // browser does not send Sec-Fetch-Site, as on plain http over the network.
    changeOrigin: false,
    rewrite: (path: string) => path.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "injectManifest": we write src/sw.ts; the plugin only fills in the file list.
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      // A new version waits for the user's click instead of reloading the page.
      registerType: "prompt",
      manifest,
      // The glob below already lists the icons; adding them again is waste.
      includeManifestIcons: false,
      // Build files only. API answers are never precached.
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        // The UI is Thai or English only.
        globIgnores: ["**/*vietnamese*"],
      },
    }),
  ],
  server: { proxy },
  preview: { proxy },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
