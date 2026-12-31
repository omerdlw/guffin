import type { SentenceValue } from "@omerdlw/core/spotlight";
import type { SeriesLog } from "../log/series/model";
import type { ListKind } from "../lists/model";
import type { MovieLog } from "../log/movie/model";

export type SpotlightKind = ListKind;

export type SpotlightPart =
  "diary" | "like" | "rating" | "watched" | "watchlist";

export interface SpotlightChange {
  day?: string | null;
  liked?: true;
  rating?: number;
  season?: number;
  watchlist?: true;
}

export interface SpotlightTarget {
  kind: SpotlightKind;
  tmdbId: number;
}

export type SpotlightLog = MovieLog | SeriesLog;

export interface SpotlightSaved {
  canUndo: boolean;
  changed: SpotlightPart[];
  implied: SpotlightPart[];
  log: SpotlightLog;
}

export interface SpotlightCollection {
  films: { id: number; title: string }[];
  id: number;
  name: string;
  posterPath: string | null;
}

export interface SpotlightPerson {
  id: number;
  name: string;
  profilePath: string | null;
  role: string | null;
}

export const SPOTLIGHT_TITLES_MAX = 50;

export function impliedParts(
  asked: SpotlightChange,
  changed: readonly SpotlightPart[],
): SpotlightPart[] {
  const wanted: Record<SpotlightPart, boolean> = {
    diary: true,
    like: asked.liked === true,
    rating: asked.rating !== undefined,
    watched: asked.day !== undefined,
    watchlist: asked.watchlist === true,
  };
  return changed.filter((part) => !wanted[part]);
}

export type SpotlightResult =
  | { cast: SpotlightPerson[]; type: "cast" }
  | {
      added: boolean;
      href: string | null;
      name: string;
      title: SentenceValue;
      type: "listed";
    }
  | {
      change: SpotlightChange;
      changed: SpotlightPart[];
      implied: SpotlightPart[];
      target: SpotlightTarget;
      title: SentenceValue;
      type: "saved";
    }
  | {
      count: number;
      href: string | null;
      kind: SpotlightKind;
      name: string;
      pictures: string[];
      type: "made";
    };

export const SPOTLIGHT = {
  icon: "solar:text-field-focus-linear",
  id: "spotlight",
  label: "Spotlight",
} as const;
