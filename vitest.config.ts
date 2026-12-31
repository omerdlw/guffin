import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: path("./frontend/src/") },
      { find: /^#/, replacement: path("./backend/src/") },
      { find: /^@guffin\/shared\//, replacement: path("./shared/src/") },
      { find: /^@guffin\/backend\//, replacement: path("./backend/src/") },
    ],
  },
  test: {
    environment: "node",
    include: ["tests/all.test.ts"],
    hookTimeout: 60_000,
    server: { deps: { inline: [/@omerdlw\/core/, /@guffin\//] } },
  },
});
