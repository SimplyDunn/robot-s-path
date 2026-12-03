import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// VITE_BASE is the path the site is served from, e.g. "/robot-s-path/" on GitHub Pages. Defaults to the domain root.
// "--mode android" builds the copy packed inside the Android app: the files ship with the app, so the
// offline service worker (VitePWA) is left out, otherwise it could keep showing an old version after an update.
export default defineConfig(({ mode }) => ({
  base: process.env.VITE_BASE ?? "/",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    // In the Android app, keep the page clear of the phone's status bar and navigation bar
    // (with "viewport-fit=cover" the page would be drawn underneath them).
    mode === "android" && {
      name: "android-safe-area",
      transformIndexHtml: (html: string) => html.replace(", viewport-fit=cover", ""),
    },
    mode !== "android" && VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Ricochet Robots",
        short_name: "Ricochet",
        description: "Ricochet Robots puzzle game with exact solver",
        theme_color: "#0d1220",
        background_color: "#0d1220",
        display: "standalone",
        orientation: "portrait",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
