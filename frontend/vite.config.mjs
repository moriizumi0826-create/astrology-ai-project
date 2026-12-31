import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, ".."), "");

  return {
    plugins: [react()],
    base: "./",
    define: {
      __APP_API_BASE_URL__: JSON.stringify(
        rootEnv.VITE_API_BASE_URL || ""
      ),
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, "index.html"),
          alignment: path.resolve(__dirname, "alignment.html"),
          career: path.resolve(__dirname, "career.html"),
          moneyPotential: path.resolve(__dirname, "money-potential.html"),
          v1Money: path.resolve(__dirname, "v1-money.html"),
          love: path.resolve(__dirname, "v1-love.html"),
          v1Plan: path.resolve(__dirname, "v1-plan.html"),
          mainV2: path.resolve(__dirname, "index-v2.html"),
          forecastDetail: path.resolve(__dirname, "forecast-detail.html"),
          forecastDetailV2: path.resolve(__dirname, "forecast-detail-v2.html"),
        },
      },
    },
    server: {
      proxy: {
        "/api/alignment": { target: "http://127.0.0.1:8104", changeOrigin: true },
        "/api/money-potential": { target: "http://127.0.0.1:8104", changeOrigin: true },
      },
      host: "0.0.0.0",
      port: 5173,
    },
  };
});
