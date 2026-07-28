import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const workspaceRoot = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, workspaceRoot, "");
  const serverUrl = environment.SERVER_URL?.trim() || "http://127.0.0.1:3001";
  const base =
    process.env.VITE_BASE_PATH?.trim() ||
    environment.VITE_BASE_PATH?.trim() ||
    "/";

  return {
    base,
    envDir: workspaceRoot,
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      proxy: {
        "/socket.io": {
          target: serverUrl,
          ws: true
        },
        "/health": {
          target: serverUrl
        }
      }
    },
    build: {
      target: "es2022",
      sourcemap: true
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      css: true
    }
  };
});
