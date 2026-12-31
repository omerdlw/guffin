import {
  endpointOf,
  type Remote,
  STALE_HEADER,
} from "@guffin/shared/lib/endpoint";
import { refreshPages } from "./stale";

async function post(path: string, args: unknown[]): Promise<unknown> {
  const response = await fetch(`/api/actions/${path}`, {
    body: JSON.stringify({ args }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  if (!response.ok) throw new Error(`Action failed with ${response.status}`);
  const { value } = (await response.json()) as { value: unknown };
  if (response.headers.has(STALE_HEADER))
    await refreshPages().catch(() => undefined);
  return value;
}

let last: Promise<unknown> = Promise.resolve();

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = last.then(work);
  last = run.catch(() => undefined);
  return run;
}

function withoutTail(args: unknown[]): unknown[] {
  const at = args.findLastIndex((arg) => arg !== undefined);
  return args.slice(0, at + 1);
}

export function actions<T extends object>(group: string): Remote<T> {
  return new Proxy({} as Remote<T>, {
    get:
      (_, name) =>
      (...args: unknown[]) =>
        inTurn(() =>
          post(`${group}/${endpointOf(String(name))}`, withoutTail(args)),
        ),
  });
}
