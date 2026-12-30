import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  envDir: "../..",
  build: { outDir: "build-v4" },
  plugins: [tailwind()],
  server: { proxy: { "/api": "http://127.0.0.1:4000" } },
});
