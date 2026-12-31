import { report } from "@omerdlw/core/utils";
import {
  FEATURE_MINUTES,
  isSeries,
  isSeriesAtSight,
  isShort,
  type SeriesSignals,
} from "@guffin/shared/lib/tmdb.rules";
import {
  personShortsSchema,
  runtimeSchema,
  seriesKindSchema,
} from "@guffin/shared/lib/tmdb.schemas";
import { TMDB_REVALIDATE } from "@guffin/shared/lib/tmdb";
import { getTmdbTransport } from "#lib/tmdb.transport";

const LANES = 16;

const SHORTS_PAGES = 5;

let busy = 0;
const waiting: (() => void)[] = [];

async function inLane<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= LANES) await new Promise<void>((go) => waiting.push(go));
  else busy++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else busy--;
  }
}

export async function isFeature(id: number): Promise<boolean> {
  const found = await inLane(() =>
    getTmdbTransport().request({
      path: `/movie/${id}`,
      revalidate: TMDB_REVALIDATE.runtime,
      schema: runtimeSchema,
    }),
  );
  return !found.success || !isShort(found.data);
}

export async function onlyFeatures<T extends { id: number }>(
  films: readonly T[],
): Promise<T[]> {
  const kept = await Promise.all(films.map(({ id }) => isFeature(id)));
  return films.filter((_, at) => kept[at]);
}

async function isRealSeries(
  series: SeriesSignals & { id: number; voteCount: number },
): Promise<boolean> {
  const atSight = isSeriesAtSight(series);
  if (atSight !== null) return atSight;
  const found = await inLane(() =>
    getTmdbTransport().request({
      path: `/tv/${series.id}`,
      revalidate: TMDB_REVALIDATE.runtime,
      schema: seriesKindSchema,
    }),
  );
  return !found.success || isSeries(found.data);
}

export async function onlySeries<
  T extends SeriesSignals & { id: number; voteCount: number },
>(rows: readonly T[]): Promise<T[]> {
  const kept = await Promise.all(rows.map(isRealSeries));
  return rows.filter((_, at) => kept[at]);
}

export async function getShortsWith(
  personId: number,
): Promise<ReadonlySet<number>> {
  const load = (page: number) =>
    getTmdbTransport().request({
      path: "/discover/movie",
      query: {
        include_adult: true,
        include_video: true,
        page,
        with_people: personId,
        "with_runtime.gte": 1,
        "with_runtime.lte": FEATURE_MINUTES - 1,
      },
      revalidate: TMDB_REVALIDATE.person,
      schema: personShortsSchema,
    });

  const first = await load(1);
  if (!first.success) {
    report("Person shorts read", first.error, "warn");
    return new Set();
  }
  const rest = await Promise.all(
    Array.from(
      { length: Math.min(first.data.totalPages, SHORTS_PAGES) - 1 },
      (_, at) => load(at + 2),
    ),
  );
  return new Set(
    [first, ...rest].flatMap((page) => (page.success ? page.data.results : [])),
  );
}
