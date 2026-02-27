/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { readFileSync } from "fs";
import { apiPlugin } from "./server/api";

const devConfig = JSON.parse(
  readFileSync(".devcontainer/config.json", "utf-8")
);

export default defineConfig({
  plugins: [
    apiPlugin(),
    {
      name: "editor-rewrite",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === "/editor" || req.url === "/editor/") {
            req.url = "/editor.html";
          }
          next();
        });
      },
    },
  ],
  server: {
    host: true,
    port: devConfig.portStart,
    strictPort: false,
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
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
