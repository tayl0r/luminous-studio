/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { readFileSync } from "fs";

const devConfig = JSON.parse(
  readFileSync(".devcontainer/config.json", "utf-8")
);

export default defineConfig({
  server: {
    host: true,
    port: devConfig.portStart,
    strictPort: false,
  },
  test: {
    environment: "jsdom",
  },
  build: {
    rollupOptions: {
      input: {
        game:   "index.html",
        editor: "editor.html",
      },
    },
  },
});
