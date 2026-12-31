import { lookup as resolve } from "node:dns";
import { get } from "node:https";
import type { LookupFunction } from "node:net";
import { Readable } from "node:stream";
import { isPrivateAddress } from "@omerdlw/core/ambient/server";

const publicLookup: LookupFunction = (hostname, options, done) => {
  resolve(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error, "");
    const [first] = addresses;
    if (!first || addresses.some(({ address }) => isPrivateAddress(address)))
      return done(new Error(`${hostname} is not a public host`), "");
    if (options.all) return done(null, addresses);
    done(null, first.address, first.family);
  });
};

export const publicFetch: typeof fetch = (input, init) =>
  new Promise((answer, fail) => {
    const url = new URL(input instanceof Request ? input.url : input);
    get(
      url,
      {
        headers: Object.fromEntries(new Headers(init?.headers)),
        lookup: publicLookup,
        signal: init?.signal ?? undefined,
      },
      (message) => {
        const headers = new Headers();
        for (const name of ["content-length", "content-type", "location"]) {
          const value = message.headers[name];
          if (typeof value === "string") headers.set(name, value);
        }
        const status = message.statusCode ?? 502;
        const empty = [204, 205, 304].includes(status);
        if (empty) message.resume();
        answer(
          new Response(
            empty ? null : (Readable.toWeb(message) as ReadableStream),
            { headers, status },
          ),
        );
      },
    ).on("error", fail);
  });
