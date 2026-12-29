import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In development, anything starting with /api is forwarded to the backend.
  server: { port: 5173, proxy: { "/api": "http://localhost:4000" } },
});
