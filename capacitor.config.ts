import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.hiphotos.app",
  appName: "Hi Photos",
  webDir: "dist",
  // The app shell is packaged, while the live feed and account features load
  // from the production site so users receive web updates without reinstalling.
  server: {
    url: "https://hi-photos-production-61005945.up.railway.app",
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
