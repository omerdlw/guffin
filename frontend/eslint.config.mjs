import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import { FEATURE_TIERS, SURFACES } from "./scripts/checks/layers.mjs";

const MOTION_LIBRARY = [
  "@omerdlw/motion",
  "@omerdlw/motion/react",
  "@omerdlw/motion/values",
  "@omerdlw/motion/drag",
];
const APP = "@/app/**";
const DEV = "@/dev/**";
const FEATURES = "@/features/**";
const DESIGN = ["@/design", "@/design/**"];
const MOTION = ["@/motion", "@/motion/**"];
const SERVER = "@/server/**";
const DESIGN_INSIDE = [
  "@/design/*",
  "!@/design/tokens",
  "!@/design/primitives",
  "!@/design/dock",
  "@/design/*/**",
  "!@/design/primitives/*",
  "!@/design/dock/*",
];
const DESIGN_BESIDE_TOKENS = ["@/design/*", "!@/design/tokens"];
const DESIGN_GATE =
  'Take a component from its file ("@/design/primitives/<name>", "@/design/dock/<name>"), tokens from "@/design/tokens" and animation primitives from "@/motion" (never another file inside @/design, the framework\'s UI or the motion library itself).';
const BACKEND = {
  allowTypeImports: true,
  group: ["@guffin/backend/**"],
  message:
    "The backend runs on its own: ask it over HTTP through @/server/backend.server or @/lib/actions, and import only its types.",
};
const ANIMATION_LOOPS = [
  "src/design/dock/arrival.tsx",
  "src/motion/**/*.{ts,tsx}",
  "src/app/handoff.ts",
  "src/app/page.tsx",
  "src/design/dock/control.tsx",
  "src/design/primitives/tip-host.tsx",
  "src/features/settings/panel.tsx",
];
const LOOP_MESSAGE =
  "No animation loop of your own: write the motion in the page's theme.tsx, or add the file to ANIMATION_LOOPS in eslint.config.mjs.";

function layer(
  files,
  banned,
  message,
  { paths = [], types = [], ignores = [] } = {},
) {
  return {
    files: [`src/${files}/**/*.{ts,tsx}`],
    ignores,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: paths.map((name) => ({ name, message })),
          patterns: [
            BACKEND,
            { group: banned, message },
            ...(types.length
              ? [{ allowTypeImports: true, group: types, message }]
              : []),
          ],
        },
      ],
    },
  };
}

const PAGE_PATHS = { paths: MOTION_LIBRARY };

const eslintConfig = defineConfig([
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    rules: {
      "react-hooks/set-state-in-effect": "error",
      "react-hooks/no-deriving-state-in-effects": "error",
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
    },
  },
  layer(
    "app",
    [
      ...DESIGN_INSIDE,
      "!@/design/provider",
      "!@/design/fonts",
      "!@/design/fonts/*",
    ],
    DESIGN_GATE,
    PAGE_PATHS,
  ),
  layer(
    "dev",
    [APP, FEATURES],
    "dev holds development-only pages: it imports design and motion, never the app or a feature.",
    { paths: MOTION_LIBRARY },
  ),
  ...FEATURE_TIERS.flatMap((tier, at) => {
    const above = FEATURE_TIERS.slice(0, at).flat();
    return tier.map((name) =>
      layer(
        `features/${name}`,
        [
          APP,
          DEV,
          ...above.map((feature) => `@/features/${feature}/**`),
          ...DESIGN_INSIDE,
        ],
        `${name} imports features from its own tier or a lower one (scripts/checks/layers.mjs)${above.length ? `, so not ${above.join(", ")}` : ""}. ${DESIGN_GATE}`,
        PAGE_PATHS,
      ),
    );
  }),
  layer(
    `features/${SURFACES}`,
    [APP, DEV, ...DESIGN_INSIDE],
    `${SURFACES} sits beside the features and cannot import the app. ${DESIGN_GATE}`,
    PAGE_PATHS,
  ),
  layer(
    "design",
    [APP, DEV, FEATURES],
    'design sits under every page: it cannot import pages or server code, and takes animation primitives from "@/motion".',
    { paths: MOTION_LIBRARY, types: [SERVER] },
  ),
  layer(
    "motion",
    [APP, DEV, FEATURES, ...DESIGN_BESIDE_TOKENS],
    "motion sits under design: it cannot import pages, server code or design beyond its tokens.",
    { paths: ["@/design"], types: [SERVER] },
  ),
  layer(
    "server",
    [APP, DEV, FEATURES, ...DESIGN, ...MOTION],
    "server sits under every page: it cannot import pages, design or motion.",
  ),
  layer(
    "lib",
    [APP, DEV, FEATURES, ...DESIGN, ...MOTION],
    "lib is the floor: it imports nothing of the app but types from server code.",
    { types: [SERVER] },
  ),
  {
    files: ["src/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "Literal[value=/(^|\\s)-?z-(\\[[^\\]]*\\]|[3-9]\\d|\\d{3,})(\\s|$)/]",
          message:
            "Use Z_INDEX (@/design/tokens) for layers (z-0/10/20 are fine for local stacking).",
        },
        {
          selector:
            "TemplateElement[value.raw=/(^|\\s)-?z-(\\[[^\\]]*\\]|[3-9]\\d|\\d{3,})(\\s|$)/]",
          message:
            "Use Z_INDEX (@/design/tokens) for layers (z-0/10/20 are fine for local stacking).",
        },
        {
          selector:
            "Literal[value=/(^|[\\s:])(-?(transition|animate)-[\\w\\[\\]().,%-]+|(duration|delay)-([0-9]+|\\[[^\\]]*\\])|ease-(in|out|in-out|linear|\\[[^\\]]*\\]))(\\s|$)/]",
          message:
            "No Tailwind timing classes: pages time motion in their theme.tsx from @/motion/choreography/pace, modules from @/design/tokens/motion.",
        },
        {
          selector:
            "TemplateElement[value.raw=/(^|[\\s:])(-?(transition|animate)-[\\w\\[\\]().,%-]+|(duration|delay)-([0-9]+|\\[[^\\]]*\\])|ease-(in|out|in-out|linear|\\[[^\\]]*\\]))(\\s|$)/]",
          message:
            "No Tailwind timing classes: pages time motion in their theme.tsx from @/motion/choreography/pace, modules from @/design/tokens/motion.",
        },
        {
          selector: "Property[key.name='zIndex'][value.type='Literal']",
          message: "Use Z_INDEX (@/design/tokens) instead of a literal zIndex.",
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "requestAnimationFrame", message: LOOP_MESSAGE },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "window",
          property: "requestAnimationFrame",
          message: LOOP_MESSAGE,
        },
      ],
    },
  },
  {
    files: ANIMATION_LOOPS,
    rules: {
      "no-restricted-globals": "off",
      "no-restricted-properties": "off",
    },
  },
  globalIgnores([".react-router/**", "dist/**"]),
]);

export default eslintConfig;
