import { spawn } from "node:child_process";

const mode = process.argv[2] ?? "dev";
const windows = process.platform === "win32";

const sides = ["backend", "frontend"].map((side) =>
  spawn("npm", ["run", mode, "-w", side], {
    detached: !windows,
    shell: windows,
    stdio: ["ignore", "inherit", "inherit"],
  }),
);

const stop = (signal) => {
  for (const side of sides) {
    if (windows) side.kill(signal);
    else
      try {
        process.kill(-side.pid, signal);
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
  }
};

for (const side of sides)
  side.on("exit", (code) => {
    stop("SIGTERM");
    process.exitCode ??= code ?? 0;
  });

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, stop);
