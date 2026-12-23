import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve("src"),
      // Server modules refuse to load in the browser; tests run them directly.
      "server-only": path.resolve("src/server/__mocks__/server-only.ts"),
    },
  },
  test: { include: ["src/**/*.test.ts"], testTimeout: 30_000 },
});
