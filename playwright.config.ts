import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://localhost:${port}`;
const base = process.env.DATABASE_URL;

if (!base) {
  throw new Error("DATABASE_URL is not set; copy .env.example to .env");
}

// The app under test gets its own database, created and migrated by the setup
// script in the webServer command.
const databaseUrl = new URL(base);
databaseUrl.pathname = "/terasandi_e2e";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command:
      "node tests/e2e/setup-db.mjs && pnpm build && node tests/e2e/start.mjs",
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl.toString(),
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET || "e2e-secret-not-used-in-production",
      PORT: String(port),
      HOSTNAME: "localhost",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
