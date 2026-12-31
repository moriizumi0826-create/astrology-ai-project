import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { compileRetrogradeRanges, parseRetrogradeCalendar } from "./v3/retrograde-calendar-data.mjs";

const directory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const buildId = randomUUID();
  const rootEnv = loadEnv(mode, path.resolve(directory, ".."), "");
  const deployment = rootEnv.VITE_V3_ENVIRONMENT || "local";
  if (!["local", "preview", "production"].includes(deployment)) throw new Error("VITE_V3_ENVIRONMENT must be local, preview, or production");
  const apiBaseUrl = rootEnv.VITE_V3_API_BASE_URL || "";
  const turnstileSiteKey = String(rootEnv.VITE_V3_TURNSTILE_SITE_KEY || "").trim();
  if (deployment !== "local") {
    const api = new URL(apiBaseUrl);
    if (api.protocol !== "https:" || api.username || api.password || api.pathname !== "/" || api.search || api.hash) {
      throw new Error("Public V3 builds require an HTTPS API origin");
    }
    if (deployment === "production" && api.hostname.includes("preview")) {
      throw new Error("The production V3 build cannot use a preview API host");
    }
  }
  const inputs = { app: path.join(directory, "v3/index.html"), entry: path.join(directory, "v3/entry.html"), alignment: path.join(directory, "v3/alignment.html"), career: path.join(directory, "v3/career.html"), login: path.join(directory, "v3/login.html"), callback: path.join(directory, "v3/auth-callback.html"), billing: path.join(directory, "v3/billing.html"), account: path.join(directory, "v3/account.html") };
  inputs.money = path.join(directory, "v3/money.html");
  const trio = ["love-year", "money-year", "life-plan"];
  for (const page of trio) inputs[page] = path.join(directory, "v3", page + ".html");
  if (deployment === "local" && rootEnv.V3_INCLUDE_TEST_LOGIN !== "false") inputs.testLogin = path.join(directory, "v3/test-login.html");
  return {
  // Intentionally independent from legacy VITE_API_BASE_URL and entry pages.
  root: path.join(directory, "v3"),
  base: "/",
  plugins: [react(), {
    name: "v3-anonymous-visits",
    transformIndexHtml: {
      order: "pre",
      handler(_, ctx) {
        if (trio.some(page => ctx.path === "/" + page + ".html")) return [];
        return [{ tag: "script", attrs: { type: "module", src: "/visits.mjs" }, injectTo: "head" }];
      },
    },
  }, {
    name: "v3-retrograde-calendar-master",
    resolveId(id) { if (id === "virtual:v3-retrograde-calendar") return "\0v3-retrograde-calendar"; },
    load(id) {
      if (id !== "\0v3-retrograde-calendar") return;
      const source = path.resolve(directory, "../database/M_Retrograde_Calendar.generated.csv");
      this.addWatchFile(source);
      const database = path.dirname(source);
      const calendars = readdirSync(database).filter(file => /^M_Transit_Calendar_\d{4}\.csv$/.test(file)).sort();
      const ranges = compileRetrogradeRanges(calendars.map(file => {
        const calendar = path.join(database, file);
        this.addWatchFile(calendar);
        return readFileSync(calendar, "utf8");
      }));
      return `export default ${JSON.stringify(parseRetrogradeCalendar(readFileSync(source, "utf8")))};
              export const retrogradeRanges = ${JSON.stringify(ranges)};`;
    },
  }, {
    name: "v3-build-version",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ buildId }) });
    },
    configureServer(server) {
      server.middlewares.use("/version.json", (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ buildId }));
      });
    },
  }, {
    name: "v3-loopback-only",
    configResolved(config) {
      if (config.server.host !== "127.0.0.1") {
        throw new Error("V3 stage 2 must bind only to 127.0.0.1");
      }
    },
  }],
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildId),
    __APP_API_BASE_URL__: JSON.stringify(apiBaseUrl),
    __APP_ENVIRONMENT__: JSON.stringify(deployment),
    __APP_TURNSTILE_SITE_KEY__: JSON.stringify(turnstileSiteKey),
  },
  server: {
    host: "127.0.0.1",
    port: 5176,
    strictPort: true,
    cors: false,
    fs: { strict: true, allow: [directory, path.resolve(directory, '../database/alignment_work_style_v3.json')] },
    proxy: { "/api/v3": { target: rootEnv.V3_LOCAL_API_PROXY_TARGET || "http://127.0.0.1:8103", changeOrigin: true } },
  },
  resolve: { alias: [{ find: /^\.\/reading-storage\.js$/, replacement: path.join(directory, "v3", "reading-storage.js") }] },
  build: { outDir: path.join(directory, "dist", "v3"), emptyOutDir: true,
    rollupOptions: { input: inputs } },
  };
});
