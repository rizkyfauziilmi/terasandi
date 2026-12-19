import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests: pure helpers that need no database or browser.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // Unit tests are stateless pure helpers, so reuse workers across files.
    isolate: false,
  },
});
