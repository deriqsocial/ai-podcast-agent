import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/token": {
        target: "http://localhost:8090",
        changeOrigin: true,
      },
      "/extract": {
        target: "http://localhost:8090",
        changeOrigin: true,
      },
    },
  },
});
