import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 40_000,
  expect: {
    timeout: 12_000,
  },
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  webServer: {
    command: "npm run build && npm start",
    url: "http://127.0.0.1:4173/api/health",
    reuseExistingServer: true,
    timeout: 60_000,
    env: {
      ...process.env,
      MICAM_REPLAY_CONFIG_DIR: path.join(
        os.tmpdir(),
        "micam-replay-playwright",
      ),
    },
  },
  projects: [
    {
      name: "desktop-chrome",
      use: {
        channel: "chrome",
        viewport: { width: 1440, height: 960 },
      },
    },
    {
      name: "mobile-chrome",
      use: {
        channel: "chrome",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
