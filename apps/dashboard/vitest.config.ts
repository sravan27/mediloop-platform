import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    setupFiles: [path.resolve(__dirname, "src/test/setupTests.ts")],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    /** Legacy files may contain no suites; keep CI green. */
    passWithNoTests: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@mediloop/catalog-ui": path.resolve(__dirname, "../../packages/catalog-ui/src/index.ts"),
    },
  },
});
