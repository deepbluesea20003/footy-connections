import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// frontend/.env is gitignored; without a value here, an unset VITE_SITE_URL
// leaves a literal "%VITE_SITE_URL%" in the built index.html meta tags.
process.env.VITE_SITE_URL ??= "";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.PORT) || 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET || "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
  },
});
