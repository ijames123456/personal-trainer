import type { ManifestOptions } from "vite-plugin-pwa";

/**
 * Web app manifest: what the phone needs to install the app. It lives here, not
 * inline in vite.config.ts, so a test can check it.
 */
export const manifest: Partial<ManifestOptions> = {
  name: "Personal Trainer",
  short_name: "Trainer",
  description: "Log workouts and follow a training program, also without internet.",
  lang: "en",
  start_url: "/",
  scope: "/",
  display: "standalone",
  // The light "canvas" and ember "bar" tokens of DESIGN.md.
  background_color: "#fafaf9",
  theme_color: "#c2410c",
  icons: [
    { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
    { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
    // "maskable": Android may crop it to any shape, so the drawing stays in the middle.
    { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};
