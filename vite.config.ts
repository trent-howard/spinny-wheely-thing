import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Inlines all JS and CSS into dist/index.html so the build is one
// self-contained file that works from any host, or by opening it directly.
export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
});
