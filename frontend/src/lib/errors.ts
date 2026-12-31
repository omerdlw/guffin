import { isRouteErrorResponse } from "react-router";

type Outcome<T> =
  { data: T; success: true } | { error: { kind: string }; success: false };

export interface Missing {
  missing: true;
}

export function notFound() {
  return { data: null, internal: false, status: 404, statusText: "Not Found" };
}

export const isMissing = (error: unknown): boolean =>
  isRouteErrorResponse(error) && error.status === 404;

export async function orMissing<T>(page: Promise<T>): Promise<T | Missing> {
  try {
    return await page;
  } catch (error) {
    if (isMissing(error)) return { missing: true };
    throw error;
  }
}

export function found<T>(page: T | Missing): T {
  if (page && typeof page === "object" && "missing" in page) throw notFound();
  return page as T;
}

export function present<T>(value: T | null): T {
  if (value === null) throw notFound();
  return value;
}

export function dataOf<T>(outcome: Outcome<T>, name: string): T {
  if (outcome.success) return outcome.data;
  if (outcome.error.kind === "not_found") throw notFound();
  throw new Error(`${name} is unavailable (${outcome.error.kind})`);
}

export const dataOrNull = <T>(outcome: Outcome<T>): T | null =>
  outcome.success ? outcome.data : null;
