// Game-only build — editor code is excluded entirely.
// Usage: npm run build:game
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
  build: {
    rollupOptions: {
      input: {
        game: "index.html",
      },
    },
  },
});
