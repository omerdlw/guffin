import { isoDay } from "../../lib/format";

function isWatchableDay(
  day: string,
  { releaseDate, today }: { releaseDate: string | null; today: string },
): boolean {
  return day <= today && (!releaseDate || day >= releaseDate);
}

const WATCHED_DAYS = [
  { key: "now", label: "Today" },
  { key: "release", label: "Release Date" },
  { key: "choose", label: "Choose a Day" },
  { key: "none", label: "No Date" },
] as const;

export type WatchedDay = (typeof WATCHED_DAYS)[number]["key"];

export type WatchedDayOption = { key: WatchedDay; label: string };

const RELEASE_DAY_YEARS = 1;

const cameOutLately = (releaseDate: string, today: string): boolean => {
  const since = new Date(`${today}T00:00:00Z`);
  since.setUTCFullYear(since.getUTCFullYear() - RELEASE_DAY_YEARS);
  return releaseDate >= isoDay(since);
};

export function filmDays({
  lastWatchedOn,
  releaseDate,
  today,
  watched,
}: {
  lastWatchedOn: string | null;
  releaseDate: string | null;
  today: string;
  watched: boolean;
}): WatchedDayOption[] {
  const releaseFits =
    releaseDate !== null &&
    cameOutLately(releaseDate, today) &&
    !(watched && lastWatchedOn && lastWatchedOn > releaseDate);
  return WATCHED_DAYS.filter(
    ({ key }) =>
      (key !== "release" || releaseFits) && (key !== "none" || !watched),
  );
}

export function watchedOnFor(
  day: WatchedDay,
  {
    chosen,
    releaseDate,
    today,
  }: { chosen: string; releaseDate: string | null; today: string },
): string | null {
  const value = {
    choose: chosen,
    none: null,
    now: today,
    release: releaseDate,
  }[day];
  return value && isWatchableDay(value, { releaseDate, today }) ? value : null;
}

export function latestToday(): string {
  return isoDay(new Date(Date.now() + 14 * 60 * 60 * 1000));
}

export const LOG_WRITE = { perMinute: 60, scope: "review-change" } as const;
