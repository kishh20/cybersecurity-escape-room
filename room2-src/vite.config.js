import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "../room2",
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
});
