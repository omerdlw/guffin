import { AsyncLocalStorage } from "node:async_hooks";
import type { MiddlewareFunction } from "react-router";
import type { SearchParams } from "@guffin/shared/lib/params";

interface Scope {
  headers: Headers;
  memo: Map<string, Promise<unknown>>;
}

const shared = globalThis as { guffinScopes?: AsyncLocalStorage<Scope> };
const scopes = (shared.guffinScopes ??= new AsyncLocalStorage<Scope>());

export const inRequest: MiddlewareFunction<Response> = ({ request }, next) =>
  scopes.run({ headers: request.headers, memo: new Map() }, next);

function scope(): Scope {
  const current = scopes.getStore();
  if (!current) throw new Error("The backend can only be read in a loader");
  return current;
}

export const requestHeaders = (): Headers => scope().headers;

export function oncePerRequest<T>(
  key: string,
  read: () => Promise<T>,
): Promise<T> {
  const { memo } = scope();
  const known = memo.get(key) as Promise<T> | undefined;
  if (known) return known;
  const asked = read();
  memo.set(key, asked);
  return asked;
}

export function readCookie(name: string): string | undefined {
  const sent = requestHeaders()
    .get("cookie")
    ?.split(/;\s*/)
    .find((cookie) => cookie.startsWith(`${name}=`));
  if (!sent) return undefined;
  const value = sent.slice(name.length + 1);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function queryOf(request: Request): SearchParams {
  const { searchParams } = new URL(request.url);
  return Object.fromEntries(
    [...new Set(searchParams.keys())].map((key) => {
      const values = searchParams.getAll(key);
      return [key, values.length > 1 ? values : values[0]];
    }),
  );
}
