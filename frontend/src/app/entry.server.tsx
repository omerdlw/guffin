import { PassThrough } from "node:stream";
import { isbot } from "isbot";
import { renderToPipeableStream } from "react-dom/server";
import {
  type EntryContext,
  type HandleErrorFunction,
  isRouteErrorResponse,
  ServerRouter,
} from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { report } from "@omerdlw/core/utils";
import { startReports } from "@/server/reports";

startReports();

const ABORT_AFTER_MS = 31_000;

export const streamTimeout = 30_000;

export const handleError: HandleErrorFunction = (error, { request }) => {
  if (!request.signal.aborted && !isRouteErrorResponse(error))
    report("Page", error);
};

export default function handleRequest(
  request: Request,
  status: number,
  headers: Headers,
  context: EntryContext,
): Promise<Response> {
  const waitsForAll = isbot(request.headers.get("user-agent"));

  return new Promise((resolve, reject) => {
    let failedStatus: number | null = null;

    const answer = () => {
      const body = new PassThrough();
      body.on("close", () => clearTimeout(timer));
      headers.set("content-type", "text/html; charset=utf-8");
      pipe(body);
      resolve(
        new Response(createReadableStreamFromReadable(body), {
          headers,
          status: failedStatus ?? status,
        }),
      );
    };

    const { abort, pipe } = renderToPipeableStream(
      <ServerRouter context={context} url={request.url} />,
      {
        onAllReady: waitsForAll ? answer : undefined,
        onError(error) {
          if (request.signal.aborted) return;
          if (isRouteErrorResponse(error)) {
            failedStatus = error.status;
            return;
          }
          failedStatus = 500;
          report("Page", error);
        },
        onShellError: reject,
        onShellReady: waitsForAll ? undefined : answer,
      },
    );

    const timer = setTimeout(abort, ABORT_AFTER_MS);
  });
}
