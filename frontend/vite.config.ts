import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { reactRouter } from "@react-router/dev/vite";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import {
  BACKEND_URL,
  FROM_BACKEND,
  securityHeaders,
} from "./src/server/edge.ts";

const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const OWN_PACKAGES = ["@omerdlw/core", "@omerdlw/ui-sdk"];

function ownPackagesVersion() {
  const hash = createHash("sha256");
  for (const name of OWN_PACKAGES) {
    const dist = path(`../node_modules/${name}/dist`);
    const files = readdirSync(dist, { encoding: "utf8", recursive: true });
    for (const file of files.filter((one) => one.endsWith(".js")).sort())
      hash.update(file).update(readFileSync(join(dist, file)));
  }
  return { name: `own-packages:${hash.digest("hex").slice(0, 8)}` };
}

export default defineConfig((config) => {
  const env = loadEnv(config.mode, path("."), "");
  const development = config.command === "serve";

  return {
    plugins: [
      development && ownPackagesVersion(),
      tailwindcss(),
      reactRouter(),
      babel({
        parallel: true,
        presets: [
          reactCompilerPreset({
            environment: { enablePreserveExistingMemoizationGuarantees: true },
          }),
        ],
      }),
    ],
    define: {
      "process.env.SITE_URL": JSON.stringify(env.SITE_URL ?? ""),
      "process.env.SEED_LOGIN": JSON.stringify(env.SEED_LOGIN ?? ""),
    },
    resolve: {
      alias: {
        "@": path("./src"),
      },
    },
    optimizeDeps: { exclude: OWN_PACKAGES },
    ssr: { noExternal: OWN_PACKAGES },
    environments: {
      ssr: { build: { rolldownOptions: { input: path("./src/main.ts") } } },
    },
    server: {
      headers: securityHeaders({ development }),
      port: 3000,
      proxy: Object.fromEntries(
        FROM_BACKEND.map((prefix) => [
          prefix,
          { target: env.BACKEND_URL || BACKEND_URL, xfwd: true },
        ]),
      ),
      strictPort: true,
    },
  };
});
