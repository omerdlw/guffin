import type { Config } from "@react-router/dev/config";

export default {
  appDirectory: "src/app",
  buildDirectory: "dist",
  future: { unstable_optimizeDeps: true },
  routeDiscovery: { mode: "initial" },
} satisfies Config;
