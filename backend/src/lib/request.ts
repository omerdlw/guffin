import { AsyncLocalStorage } from "node:async_hooks";

type Stale = [path: string, type?: "layout"];

interface Scope {
  cookies: string[];
  headers: Headers;
  memo: Map<object, Map<string, unknown>>;
  stale: Stale[];
}

const scopes = new AsyncLocalStorage<Scope>();

export function inRequest<T>(headers: Headers, work: () => T): T {
  return scopes.run({ cookies: [], headers, memo: new Map(), stale: [] }, work);
}

export const requestHeaders = (): Headers =>
  scopes.getStore()?.headers ?? new Headers();

export const sentCookies = (): readonly string[] =>
  scopes.getStore()?.cookies ?? [];

export function sendCookies(from: Headers): void {
  scopes.getStore()?.cookies.push(...from.getSetCookie());
}

export const stalePages = (): readonly Stale[] =>
  scopes.getStore()?.stale ?? [];

export function markStale(...page: Stale): void {
  scopes.getStore()?.stale.push(page);
}

export function perRequest<A extends unknown[], R>(
  work: (...args: A) => R,
): (...args: A) => R {
  return (...args) => {
    const memo = scopes.getStore()?.memo;
    if (!memo) return work(...args);
    let known = memo.get(work);
    if (!known) memo.set(work, (known = new Map()));
    const key = JSON.stringify(args);
    if (!known.has(key)) known.set(key, work(...args));
    return known.get(key) as R;
  };
}

export function afterResponse(work: () => Promise<unknown>): void {
  setImmediate(() => void work());
}
