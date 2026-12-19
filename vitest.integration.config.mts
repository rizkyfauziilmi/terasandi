import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const base = process.env.DATABASE_URL;

if (!base) {
  throw new Error("DATABASE_URL is not set; copy .env.example to .env");
}

// Integration tests run against their own database so a test run can never
// touch development data. tests/test-db.mjs creates and migrates it.
const databaseUrl = new URL(base);
databaseUrl.pathname = "/terasandi_test";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.mjs"],
    env: { DATABASE_URL: databaseUrl.toString() },
    fileParallelism: false,
    // Files already run one at a time against a clean database, so sharing a
    // worker and its Postgres pool avoids paying startup cost per file.
    isolate: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
