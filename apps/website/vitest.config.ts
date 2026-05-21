import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    passWithNoTests: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src/app"),
      "@ecommerce": path.resolve(__dirname, "./src/modules/ecommerce"),
      "@mediloop/catalog-ui": path.resolve(__dirname, "../../packages/catalog-ui/src/index.ts"),
    },
  },
});
