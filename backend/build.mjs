import { readFileSync } from "node:fs";
import { build } from "esbuild";

const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));

const external = Object.keys(dependencies)
  .filter((name) => !name.startsWith("@guffin/"))
  .flatMap((name) => [name, `${name}/*`]);

await build({
  bundle: true,
  entryPoints: ["src/main.ts"],
  external,
  format: "esm",
  outdir: "dist",
  platform: "node",
  sourcemap: true,
  target: "node24",
});
