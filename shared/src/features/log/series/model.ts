import { z } from "zod";
import type { ReviewInput } from "../../reviews/model";
import type { WatchedDay, WatchedDayOption } from "../model";
import type { Cursor } from "./progress";

export interface SeriesLog {
  airedTotal: number;
  completed: boolean;
  cursor: Cursor;
  lastWatchedOn: string | null;
  liked: boolean;
  review: ReviewInput | null;
  rewatchCount: number;
  seasonRatings: Record<number, number>;
  watchedCount: number;
  watchlist: boolean;
}

export const EMPTY_SERIES_LOG: SeriesLog = Object.freeze({
  airedTotal: 0,
  completed: false,
  cursor: null,
  lastWatchedOn: null,
  liked: false,
  review: null,
  rewatchCount: 0,
  seasonRatings: Object.freeze({}),
  watchedCount: 0,
  watchlist: false,
});

const SEASON = z.int().min(1).max(999);
const EPISODE = z.int().min(1).max(9999);

export const PROGRESS_SCOPE = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("episode"), season: SEASON, episode: EPISODE }),
  z.object({ kind: z.literal("season"), season: SEASON }),
  z.object({ kind: z.literal("series") }),
  z.object({ kind: z.literal("unmark"), season: SEASON, episode: EPISODE }),
]);

export const RATING_SCOPE = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("season"), season: SEASON }),
  z.object({ kind: z.literal("series") }),
]);

const CURSOR = z
  .object({ episode: z.int().min(1), season: z.int().min(1) })
  .nullable();

const DIARY_DAY = z.object({
  episode: EPISODE,
  id: z.uuid(),
  season: SEASON,
  watchedAt: z.iso.datetime(),
  watchedOn: z.iso.date(),
});

export type DiaryDay = z.infer<typeof DIARY_DAY>;

export const PROGRESS_RESTORE = z.object({
  completedAt: z.iso.datetime().nullable(),
  cursor: CURSOR,
  diary: z.array(DIARY_DAY).max(10_000).default([]),
  lastWatchedAt: z.iso.datetime().nullable(),
  startedAt: z.iso.datetime().nullable(),
  watchlist: z.boolean(),
});

export type ProgressRestore = z.infer<typeof PROGRESS_RESTORE>;
export type ProgressRequest = z.infer<typeof PROGRESS_SCOPE>;
export type RatingScope = z.infer<typeof RATING_SCOPE>;

export function heroLabel(
  log: Pick<SeriesLog, "airedTotal" | "cursor" | "watchedCount">,
): { detail: string | null; ring: number; title: string } {
  const { airedTotal, watchedCount } = log;
  if (watchedCount === 0 || airedTotal === 0) {
    return { detail: null, ring: 0, title: "Watching…" };
  }
  const ring = Math.floor((watchedCount / airedTotal) * 100);
  if (watchedCount >= airedTotal) {
    return { detail: null, ring: 100, title: "100% Watched" };
  }
  return {
    detail: `${watchedCount}/${airedTotal}`,
    ring,
    title: `${ring}% Watched`,
  };
}

export const markedLabel = (season: number, episode: number): string =>
  `Marked through S${season}·E${episode}`;

interface EpisodeCard {
  airDate: string;
  name: string;
  number: number;
  still: string | null;
}

export interface SeasonCard {
  episodes: EpisodeCard[];
  name: string;
  season: number;
  still: string | null;
}

export function releaseDayOf(
  seasons: readonly SeasonCard[],
  request: ProgressRequest,
): string | null {
  if (request.kind === "unmark") return null;
  const card =
    request.kind === "series"
      ? seasons.at(-1)
      : seasons.find(({ season }) => season === request.season);
  const episode =
    request.kind === "episode"
      ? card?.episodes.find(({ number }) => number === request.episode)
      : card?.episodes.at(-1);
  return episode?.airDate ?? null;
}

export const REACHED_DAYS: readonly WatchedDayOption[] = [
  { key: "now", label: "Today" },
  { key: "choose", label: "Choose a Day" },
  { key: "none", label: "No Date" },
];

export const FINISHED_DAYS: readonly WatchedDayOption[] = [
  { key: "now", label: "Finished Today" },
  { key: "choose", label: "Finished on a Day" },
  { key: "none", label: "No Finish Date" },
];

export const firstDayFor = (request: ProgressRequest): WatchedDay =>
  request.kind === "episode" ? "now" : "none";
