import type { ReviewInput } from "../../reviews/model";

export const DIARY_TAGS = { count: 10, length: 30 } as const;

export const DIARY_WITH = { count: 10, length: 40 } as const;

export function parseDiaryList(
  text: string,
  { count, length }: { count: number; length: number },
  kind: "names" | "tags",
): string[] {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const part of text.split(",")) {
    let value = part.trim().replace(/\s+/g, " ");
    if (kind === "tags") value = value.replace(/^#+/, "").trim().toLowerCase();
    value = value.slice(0, length).trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    values.push(value);
    if (values.length === count) break;
  }
  return values;
}

export type MovieLibraryKind = (typeof MOVIE_LIBRARY_KINDS)[number];

export interface MovieLibraryState {
  liked: boolean;
  watched: boolean;
  watchlist: boolean;
}

interface MovieWatch {
  id: string;
  isRewatch: boolean;
  watchedOn: string;
}

export interface MovieLog {
  lastWatchedOn: string | null;
  library: MovieLibraryState;
  review: ReviewInput | null;
  watches: MovieWatch[];
}

export function watchCount(log: MovieLog): number {
  if (!log.library.watched) return 0;
  return 1 + log.watches.filter((watch) => watch.isRewatch).length;
}

export const MOVIE_LIBRARY_KINDS = ["liked", "watched", "watchlist"] as const;

export const EMPTY_MOVIE_LIBRARY: MovieLibraryState = Object.freeze({
  liked: false,
  watched: false,
  watchlist: false,
});

export const EMPTY_MOVIE_LOG: MovieLog = Object.freeze({
  lastWatchedOn: null,
  library: EMPTY_MOVIE_LIBRARY,
  review: null,
  watches: [],
});

export function applyMovieLibraryChange(
  state: MovieLibraryState,
  kind: MovieLibraryKind,
  active: boolean,
): MovieLibraryState {
  const next = { ...state, [kind]: active };
  if (kind === "watched") {
    if (active) next.watchlist = false;
    else next.liked = false;
  }
  return next;
}
