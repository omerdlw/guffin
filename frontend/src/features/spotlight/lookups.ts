import type { SentenceValue } from "@omerdlw/core/spotlight";
import { fetchSearch } from "@/features/search/use-search";
import {
  isSearchable,
  normalizeQuery,
} from "@guffin/shared/features/search/model";
import { withTimeout } from "@/lib/http";
import { pluralize } from "@guffin/shared/lib/format";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import type {
  SpotlightCollection,
  SpotlightKind,
  SpotlightTarget,
} from "@guffin/shared/features/spotlight/model";
import { findPlaces } from "./places";

const MOST_TITLES = 8;

const NOUN = { movie: "Film", series: "Series" } as const;

const ICON = {
  movie: "solar:clapperboard-play-linear",
  series: "solar:tv-linear",
} as const;

const TITLE_KEY = /^(movie|series):(\d+)$/;

export function titleValue(
  kind: SpotlightKind,
  {
    id,
    posterPath,
    title,
    year = null,
  }: {
    id: number;
    posterPath: string | null;
    title: string;
    year?: number | null;
  },
): SentenceValue {
  return {
    data: { posterPath },
    detail: year ? `${year} · ${NOUN[kind]}` : NOUN[kind],
    icon: ICON[kind],
    key: `${kind}:${id}`,
    kind,
    label: title,
    picture: tmdbImageUrl("poster", posterPath, "w92"),
  };
}

export function readTarget(
  value: SentenceValue | undefined,
): SpotlightTarget | null {
  const [, kind, id] = TITLE_KEY.exec(value?.key ?? "") ?? [];
  return kind ? { kind: kind as SpotlightKind, tmdbId: Number(id) } : null;
}

export function readFilms(value: SentenceValue): number[] {
  const target = readTarget(value);
  if (target) return [target.tmdbId];
  const films = value.data?.films;
  return Array.isArray(films)
    ? films.filter((id): id is number => Number.isInteger(id))
    : [];
}

export async function findTitles(
  query: string,
  signal: AbortSignal,
  kinds: readonly SpotlightKind[] = ["movie", "series"],
): Promise<SentenceValue[]> {
  const wanted = normalizeQuery(query);
  if (!isSearchable(wanted)) return [];
  const types = kinds.map((kind) =>
    kind === "movie" ? ("movies" as const) : ("series" as const),
  );
  const found = await fetchSearch(types, wanted, signal);
  if (!found.success) throw new Error(found.error.message);
  const { movies, series } = found.data;
  if (types.every((type) => !found.data[type]))
    throw new Error("Titles could not be searched");
  type Hit = Parameters<typeof titleValue>[1] & {
    match: number;
    score: number;
  };
  const hits = [
    ...((movies ?? []) as Hit[]).map((hit) => ({
      hit,
      kind: "movie" as const,
    })),
    ...((series ?? []) as Hit[]).map((hit) => ({
      hit,
      kind: "series" as const,
    })),
  ];
  return hits
    .sort((a, b) => b.hit.match - a.hit.match || b.hit.score - a.hit.score)
    .slice(0, MOST_TITLES)
    .map(({ hit, kind }) => titleValue(kind, hit));
}

async function findCollections(
  query: string,
  signal: AbortSignal,
): Promise<SentenceValue[]> {
  const wanted = normalizeQuery(query);
  if (!isSearchable(wanted)) return [];
  const response = await fetch(
    `/api/spotlight/collections?${new URLSearchParams({ q: wanted })}`,
    { headers: { accept: "application/json" }, signal: withTimeout(signal) },
  );
  if (!response.ok) return [];
  const { collections } = (await response.json()) as {
    collections: SpotlightCollection[];
  };
  return collections.map(({ films, id, name, posterPath }) => ({
    data: { films: films.map((film) => film.id) },
    detail: pluralize(films.length, "film", "films"),
    icon: "solar:layers-minimalistic-linear",
    key: `collection:${id}`,
    kind: "collection",
    label: name,
    picture: tmdbImageUrl("poster", posterPath, "w92"),
  }));
}

export async function findForList(
  query: string,
  signal: AbortSignal,
  first: SentenceValue | undefined,
): Promise<SentenceValue[]> {
  const kind = first ? (readTarget(first)?.kind ?? "movie") : null;
  const [titles, collections] = await Promise.all([
    findTitles(query, signal, kind ? [kind] : undefined),
    kind === "series"
      ? []
      : findCollections(query, signal).catch((): SentenceValue[] => []),
  ]);
  return [...collections, ...titles];
}

export async function findAnything(
  query: string,
  signal: AbortSignal,
  username: string | null,
): Promise<SentenceValue[]> {
  const { exact, near } = findPlaces(query, username);
  const [first, ...others] = await findTitles(query, signal);
  return [...exact, ...(first ? [first] : []), ...near, ...others];
}
