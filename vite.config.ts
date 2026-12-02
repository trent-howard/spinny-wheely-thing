import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// `pnpm build:single` (mode "singlefile") inlines everything into one HTML file.
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "singlefile" ? [viteSingleFile()] : [],
}));
