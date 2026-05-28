import path from "node:path";
import { defineConfig } from "vitest/config";

function figmaAssetResolver() {
  return {
    name: "figma-asset-resolver",
    resolveId(id: string) {
      if (id.startsWith("figma:asset/")) {
        const filename = id.replace("figma:asset/", "");
        return path.resolve(__dirname, "src/assets", filename);
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [figmaAssetResolver()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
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
