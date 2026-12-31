import { isTmdbImagePath } from "@guffin/shared/lib/tmdb";
import type { AmbientPalette } from "@omerdlw/core/ambient";
import {
  createPreferencesStore,
  definePreferences,
} from "@omerdlw/core/persist";

export type BackdropKind = "movie" | "person" | "season" | "series";

interface BackdropEntry {
  backdrop: string;
  updatedAt: number;
}

type BackdropEntries = Readonly<Record<string, BackdropEntry>>;

const MAX_ENTRIES = 200;

const EMPTY: BackdropEntries = Object.freeze({});

export function backdropAttributes(path: string | null) {
  return path ? { "data-backdrop-path": path } : ({} as Record<string, never>);
}

export function backdropKey(kind: BackdropKind, id: number): string {
  return `${kind}:${id}`;
}

function isKey(key: string): boolean {
  return /^(?:movie|person|season|series):[1-9]\d{0,9}$/.test(key);
}

function parseEntry(value: unknown): BackdropEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (!isTmdbImagePath(raw.backdrop)) return null;
  return {
    backdrop: raw.backdrop,
    updatedAt:
      typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : 0,
  };
}

function prune(entries: Record<string, BackdropEntry>): BackdropEntries {
  return Object.fromEntries(
    Object.entries(entries)
      .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_ENTRIES),
  );
}

function parseEntries(value: unknown): BackdropEntries | null {
  if (typeof value !== "object" || value === null) return null;
  const entries: Record<string, BackdropEntry> = {};
  for (const [key, raw] of Object.entries(value)) {
    const entry = isKey(key) ? parseEntry(raw) : null;
    if (entry) entries[key] = entry;
  }
  return prune(entries);
}

export const backdropPreference = definePreferences<BackdropEntries>({
  key: "GUFFIN_ARTWORK",
  defaults: EMPTY,
  migrate: parseEntries,
  validate: parseEntries,
});

export const backdropEntries = createPreferencesStore(backdropPreference);

export function resolveBackdrop(
  entries: BackdropEntries,
  kind: BackdropKind,
  id: number,
  fallback: string | null,
): string | null {
  return entries[backdropKey(kind, id)]?.backdrop ?? fallback;
}

export function setBackdrop(
  kind: BackdropKind,
  id: number,
  path: string,
): void {
  if (!isTmdbImagePath(path)) return;
  backdropEntries.publish((current) =>
    prune({
      ...current,
      [backdropKey(kind, id)]: { backdrop: path, updatedAt: Date.now() },
    }),
  );
}

export function clearBackdrop(kind: BackdropKind, id: number): void {
  const key = backdropKey(kind, id);
  const { [key]: removed, ...rest } = backdropEntries.getSnapshot();
  if (!removed) return;
  if (Object.keys(rest).length === 0) backdropEntries.reset();
  else backdropEntries.publish(rest);
}

export interface OpeningPicture {
  focus?: number;
  palette: AmbientPalette | null;
  path: string;
}

const offered = new Map<string, OpeningPicture>();
const carried = new Map<string, OpeningPicture>();

export function offerPicture(key: string, picture: OpeningPicture): () => void {
  offered.set(key, picture);
  return () => {
    if (offered.get(key) === picture) offered.delete(key);
  };
}

export const offeredPicture = (key: string): OpeningPicture | null =>
  offered.get(key) ?? null;

export const carriedPicture = (key: string): OpeningPicture | null =>
  carried.get(key) ?? null;

export function carryPicture(key: string, picture: OpeningPicture): void {
  carried.set(key, picture);
}
