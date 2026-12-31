import { trimToNull } from "@omerdlw/core/utils";
import type { TmdbConfig } from "#lib/tmdb";

export function requireDatabaseUrl(): string {
  const url = trimToNull(process.env.DATABASE_URL);
  if (!url) {
    throw new Error("DATABASE_URL is not set in .env");
  }
  return url;
}

export function getTmdbConfig(): TmdbConfig | null {
  const accessToken = trimToNull(process.env.TMDB_READ_ACCESS_TOKEN);
  if (!accessToken) return null;
  const baseUrl = trimToNull(process.env.TMDB_API_BASE_URL);
  return baseUrl ? { accessToken, baseUrl } : { accessToken };
}

export function getReportsEmail(): string | null {
  return trimToNull(process.env.REPORTS_EMAIL);
}

export function getMdblistKey(): string | null {
  const live =
    process.env.NODE_ENV === "production" ||
    (process.env.NODE_ENV !== "test" && process.env.MDBLIST_DEV === "1");
  if (!live) return null;
  return trimToNull(process.env.MDBLIST_API_KEY);
}

export function isSeedLoginEnabled(): boolean {
  return process.env.SEED_LOGIN === "1";
}
