import { isoDay } from "../../lib/format";
import { type SearchParams, readParam } from "../../lib/params";

export const DIARY_PARAM = "month";

export interface DiaryEntry {
  episodes?: { code: string; isRewatch: boolean }[];
  hasReview: boolean;
  id: string;
  isRewatch: boolean;
  liked: boolean;
  posterPath: string | null;
  rating: number | null;
  tags: string[];
  tint: string | null;
  title: string;
  tmdbId: number;
  watchedOn: string;
  watchedWith: string[];
  year: string | null;
}

interface EpisodeRef {
  episodeNumber: number;
  seasonNumber: number;
}

export interface SeasonStretch {
  before: number[];
  finishedOn: string | null;
  now: number[];
  season: number;
  total: number;
  undated: number;
}

export interface SeriesJourney {
  firstDay: string;
  hasReview: boolean;
  isRewatch: boolean;
  lastDay: string;
  liked: boolean;
  posterPath: string | null;
  rating: number | null;
  seasons: SeasonStretch[];
  title: string;
  tmdbId: number;
  watched: number;
}

const ascending = (numbers: Iterable<number>): number[] =>
  [...new Set(numbers)].sort((a, b) => a - b);

export function seasonStretches(
  now: readonly (EpisodeRef & { watchedOn: string })[],
  before: readonly EpisodeRef[],
  totals: ReadonlyMap<number, number>,
): SeasonStretch[] {
  const furthest = Math.max(
    ...[...now, ...before].map((episode) => episode.seasonNumber),
  );
  return ascending(now.map((episode) => episode.seasonNumber)).map((season) => {
    const pick = (episodes: readonly EpisodeRef[]) =>
      ascending(
        episodes
          .filter((episode) => episode.seasonNumber === season)
          .map((episode) => episode.episodeNumber),
      );
    const current = pick(now);
    const dated = new Set([...current, ...pick(before)]);
    const total = Math.max(totals.get(season) ?? 0, ...dated);
    const reached = season < furthest ? total : Math.max(...dated);
    const earlier = Array.from({ length: reached }, (_, at) => at + 1).filter(
      (number) => !current.includes(number),
    );
    const last = now
      .filter(
        (row) => row.seasonNumber === season && row.episodeNumber === total,
      )
      .map((row) => row.watchedOn)
      .sort();
    return {
      before: earlier,
      finishedOn: last.at(-1) ?? null,
      now: current,
      season,
      total,
      undated: reached - dated.size,
    };
  });
}

export const isCounted = ({ seasons }: Pick<SeriesJourney, "seasons">) =>
  seasons.every(({ undated }) => undated === 0);

export const isFinished = ({ before, now, total }: SeasonStretch): boolean =>
  now.length + before.length >= total;

export function episodeRanges(numbers: readonly number[]): string {
  const runs: [number, number][] = [];
  for (const number of numbers) {
    const run = runs.at(-1);
    if (run && number === run[1] + 1) run[1] = number;
    else runs.push([number, number]);
  }
  return runs
    .map(([from, to]) => (from === to ? `E${from}` : `E${from}–E${to}`))
    .join(", ");
}

export interface DiaryMonth {
  entries: DiaryEntry[];
  journeys?: SeriesJourney[];
  month: string;
  next: string | null;
  previous: string | null;
}

export function readDiaryMonth(query: SearchParams): string | null {
  const value = readParam(query, DIARY_PARAM);
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? value : null;
}

export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, index - 1 + by, 1));
  return isoDay(date).slice(0, 7);
}
