import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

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
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@guffin/**",
                "node:*",
                "react",
                "react/**",
                "next",
                "next/**",
                "drizzle-orm",
                "drizzle-orm/**",
                "motion",
                "motion/**",
              ],
              message:
                "shared runs on both sides: no React, no Next, no Node, no database.",
            },
          ],
        },
      ],
    },
  },
]);
