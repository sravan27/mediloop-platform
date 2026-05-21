
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  envDir: path.resolve(__dirname, "../.."),
  server: {
    // `::` and sometimes 127.0.0.1:5173 can throw EACCES on Windows (Hyper-V reserved ranges).
    // Default 3000 + strictPort false finds a free port; override with VITE_DEV_PORT / VITE_DEV_HOST.
    host: process.env.VITE_DEV_HOST || "localhost",
    port: Number(process.env.VITE_DEV_PORT) || 3000,
    open: true,
    strictPort: false,
    /** SPA dev server: forward /api to Deno (default PORT 8000). Start backend separately. */
    proxy: {
      "/api": {
        target: process.env.VITE_DEV_API_PROXY ?? "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
  plugins: [
    react(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@mediloop/catalog-ui": path.resolve(__dirname, "../../packages/catalog-ui/src/index.ts"),
    },
  },
  /** Easier on Windows: less parallel resolve work during dep pre-bundle (reduces esbuild "service was stopped"). */
  optimizeDeps: {
    holdUntilCrawlEnd: true,
  },
  build: {
    rollupOptions: {
      output: {
        // Ensure proper MIME types for chunks
        assetFileNames: 'assets/[name]-[hash][extname]',
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      }
    }
  }
}));
