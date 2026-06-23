import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// During `npm run dev` the frontend runs on :5173 and proxies API/auth
// calls to the backend on :8080. In production the backend serves dist/.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8080",
      "/auth": "http://localhost:8080",
    },
  },
  build: { outDir: "dist" },
});
