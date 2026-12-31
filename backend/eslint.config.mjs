import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const FEATURES = "#features/**";
const ENTRIES = ["#app", "#cron", "#main"];
const FRONTEND = "@guffin/frontend/**";

const layer = (files, group, message) => ({
  files,
  rules: {
    "no-restricted-imports": [
      "error",
      { patterns: [{ group: [...group, FRONTEND], message }] },
    ],
  },
});

export default defineConfig([
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          ignoreRestSiblings: true,
          varsIgnorePattern: "^_",
        },
      ],
    },
  },
  layer(
    ["src/features/**/*.ts"],
    ENTRIES,
    "A feature sits under the entry files: it cannot import them.",
  ),
  layer(
    ["src/lib/**/*.ts"],
    [FEATURES, ...ENTRIES],
    "lib sits under the features: it cannot import a feature or an entry file.",
  ),
  globalIgnores(["dist/**", "sim/**"]),
]);
