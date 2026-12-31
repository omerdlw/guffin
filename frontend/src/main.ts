import { createServer } from "node:http";
import { Readable, pipeline } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { constants, createGzip } from "node:zlib";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { proxy } from "hono/proxy";
import { createRequestHandler } from "react-router";
import * as build from "virtual:react-router/server-build";
import { report, trimToNull } from "@omerdlw/core/utils";
import { BACKEND_URL, FROM_BACKEND, securityHeaders } from "./server/edge";

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const FILES = "dist/client";

const COMPRESSED =
  /^(text\/|image\/svg|application\/(javascript|json|manifest))/;

const HEADERS = securityHeaders({
  development: false,
});

const backend = trimToNull(process.env.BACKEND_URL) ?? BACKEND_URL;

const compress: MiddlewareHandler = async (context, next) => {
  await next();
  const { body, headers, status } = context.res;
  if (
    !body ||
    headers.has("content-encoding") ||
    !COMPRESSED.test(headers.get("content-type") ?? "") ||
    !context.req.header("accept-encoding")?.includes("gzip")
  )
    return;
  const zipped = pipeline(
    Readable.fromWeb(body as ReadableStream),
    createGzip({ flush: constants.Z_SYNC_FLUSH }),
    () => undefined,
  );
  context.res = new Response(Readable.toWeb(zipped) as BodyInit, {
    headers,
    status,
  });
  context.res.headers.delete("content-length");
  context.res.headers.set("content-encoding", "gzip");
  context.res.headers.append("vary", "accept-encoding");
};

const secure: MiddlewareHandler = async (context, next) => {
  await next();
  for (const [name, value] of Object.entries(HEADERS))
    context.res.headers.set(name, value);
};

function forward(context: Context): Promise<Response> {
  const { pathname, search } = new URL(context.req.url);
  return proxy(`${backend}${pathname}${search}`, {
    ...context.req,
    headers: context.req.header(),
    redirect: "manual",
  });
}

const app = new Hono();

app.use(secure, compress);

for (const prefix of FROM_BACKEND)
  app.all(prefix.endsWith("/") ? `${prefix}*` : prefix, forward);

app.use(
  "/assets/*",
  serveStatic({
    onFound: (_, context) =>
      context.header("cache-control", "public, max-age=31536000, immutable"),
    precompressed: true,
    root: FILES,
  }),
);
app.use(serveStatic({ precompressed: true, root: FILES }));

const draw = createRequestHandler(build, "production");

app.all("*", (context) => draw(context.req.raw));

const answer = getRequestListener(app.fetch);

const server = createServer((request, response) => {
  const { headers, socket } = request;
  headers["x-forwarded-for"] ??= socket.remoteAddress;
  headers["x-forwarded-host"] ??= headers.host;
  headers["x-forwarded-proto"] ??= "http";
  void answer(request, response);
});

process.on("unhandledRejection", (error) => report("Server", error));

server.listen(PORT, HOST, () =>
  console.log(`Guffin frontend on http://localhost:${PORT}`),
);

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 10_000).unref();
  });
