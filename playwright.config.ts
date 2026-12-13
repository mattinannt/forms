import { defineConfig, devices } from "@playwright/test";
const baseURL = "http://localhost:3124";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "node server/main.ts",
    env: { PORT: "3124", APP_ORIGIN: baseURL, DATABASE_PATH: ":memory:" },
    url: baseURL + "/health",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 940 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    ...(process.env.CI
      ? [
          { name: "firefox", use: devices["Desktop Firefox"] },
          { name: "webkit", use: devices["Desktop Safari"] },
        ]
      : []),
  ],
});
