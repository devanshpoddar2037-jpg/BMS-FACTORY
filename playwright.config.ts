import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const env = {
  PGLITE_DIR: ".data/e2e",
  ALLOW_PGLITE_IN_PRODUCTION: "1",
  ALLOW_LOCAL_UPLOADS_IN_PRODUCTION: "1",
  SESSION_SECRET: "e2e-only-session-secret-0123456789abcdefghij",
  CRON_SECRET: "e2e-cron-secret",
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, grepInvert: /@phone/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: {
    command: `npx tsx tests/e2e/prepare-db.mts && npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env,
  },
});
