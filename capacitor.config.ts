import type { CapacitorConfig } from "@capacitor/cli";

// The Android app is the fantasy world packed offline (see "android:web" in package.json).
const config: CapacitorConfig = {
  appId: "com.puligames.VoidFantasy",
  appName: "A nekromanta útja",
  webDir: "dist-android/game",
  backgroundColor: "#0a0a0a",
};

export default config;
