import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The browser calls /api/..., and the dev server forwards it to the Go API.
// Same origin means no CORS preflight, so the Go server needs no change yet
// (CORS is decided together with auth and deploy in lessons 12-13).
// API_TARGET lets you point at another port when 8080 is busy.
const apiTarget = process.env["API_TARGET"] ?? "http://127.0.0.1:8080";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
