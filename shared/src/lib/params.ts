export type SearchParams = Record<string, string | string[] | undefined>;

export function readParam(
  params: SearchParams | undefined,
  key: string,
): string {
  const value = params?.[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function parseId(raw: string): number | null {
  return /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : null;
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID_PATTERN.test(value);

const isKeyOf = <T extends object>(
  table: T,
  value: unknown,
): value is keyof T & string =>
  typeof value === "string" && Object.hasOwn(table, value);

export function readKey<T extends object, F extends keyof T & string>(
  params: SearchParams,
  key: string,
  table: T,
  fallback: F,
): (keyof T & string) | F {
  const value = readParam(params, key);
  return isKeyOf(table, value) ? value : fallback;
}

export const PAGE_PARAM = "page";

export const readPageNumber = (params: SearchParams): number =>
  parseId(readParam(params, PAGE_PARAM)) ?? 1;
