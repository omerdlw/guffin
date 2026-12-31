import { trimToNull } from "@omerdlw/core/utils";

export function sanitizeNextPath(
  value: unknown,
  fallback = "/account",
): string {
  const path = trimToNull(value);
  if (!path || !/^\/(?!\/)[^\\\u0000-\u001f]*$/.test(path)) return fallback;
  return path;
}

export interface AuthUser {
  email: string;
  id: string;
  image: string | null;
  name: string;
}
