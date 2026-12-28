import type { CapacitorConfig } from "@capacitor/cli";

// Settings for the Android and iPhone apps (built with Capacitor). The web site on GitHub Pages does not use this file.
// appId is the app's permanent Play Store id: never change it after the first upload.
const config: CapacitorConfig = {
  appId: "io.github.simplydunn.robotspath",
  appName: "Robot's Path",
  webDir: "dist",
  android: {
    backgroundColor: "#0d1220",
  },
  ios: {
    backgroundColor: "#0d1220",
    // Keeps the app clear of the notch and the home bar.
    contentInset: "always",
  },
  plugins: {
    SystemBars: {
      // Keeps the app below the status bar and above the navigation bar.
      insetsHandling: "native",
      initialViewportFitValueHint: "auto",
      // Light status bar icons on the app's dark background.
      style: "DARK",
    },
  },
};

export default config;
