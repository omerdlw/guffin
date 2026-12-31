import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { startReports } from "#lib/reports";
import { app } from "./app";
import { startCron } from "./cron";

const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || "127.0.0.1";

startReports();

const answer = getRequestListener(app.fetch);

const server = createServer((request, response) => {
  const host = request.headers["x-forwarded-host"];
  if (typeof host === "string" && host) request.headers.host = host;
  request.headers["x-forwarded-for"] ??= request.socket.remoteAddress;
  void answer(request, response);
});

server.listen(PORT, HOST, () =>
  console.log(`Guffin backend on http://${HOST}:${PORT}`),
);

startCron(app);

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 10_000).unref();
  });
