import { z } from "zod";
import { DAY_MS } from "@guffin/shared/lib/format";
import { perRequest } from "#lib/request";
import { cached as cachedFor } from "#lib/cache";
import { report } from "@omerdlw/core/utils";
import { and, eq, sql } from "drizzle-orm";
import { admin } from "#lib/db";
import { movieRatings } from "#lib/schema";
import { getMdblistKey } from "#env";

const OUTSIDE_SOURCES = [
  "imdb",
  "tomatoes",
  "letterboxd",
  "metacritic",
  "trakt",
] as const;

type OutsideSource = (typeof OUTSIDE_SOURCES)[number];

export type RatedKind = "movie" | "series";

const SERIES_SOURCES: readonly OutsideSource[] = [
  "imdb",
  "tomatoes",
  "metacritic",
  "trakt",
];

const sourcesOf = (kind: RatedKind): readonly OutsideSource[] =>
  kind === "series" ? SERIES_SOURCES : OUTSIDE_SOURCES;

export type TomatoTier = "certified" | "fresh" | "rotten";

export interface OutsideRating {
  source: OutsideSource;
  value: string;
  tier?: TomatoTier;
}

const looseFlag = z.union([z.number(), z.boolean()]).nullish().catch(null);

const looseNumber = z.number().finite().nullish().catch(null);

const ratingSchema = z.looseObject({
  fresh: looseFlag,
  score: looseNumber,
  source: z.string(),
  value: looseNumber,
  votes: looseNumber,
});

const mdblistRatingsSchema = z.array(z.unknown()).catch([]);

export const mdblistResponseSchema = z.looseObject({
  ratings: mdblistRatingsSchema.nullish(),
});

type RawRating = z.infer<typeof ratingSchema>;

const within = (n: number | null | undefined, max: number): n is number =>
  typeof n === "number" && n > 0 && n <= max;

function scaled(raw: RawRating, max: number): string | null {
  if (within(raw.value, max)) return raw.value.toFixed(1);
  return within(raw.score, 100) ? (raw.score / (100 / max)).toFixed(1) : null;
}

function percent(raw: RawRating): number | null {
  const found = [raw.score, raw.value].find((n) => within(n, 100));
  return typeof found === "number" ? Math.round(found) : null;
}

function printed(source: OutsideSource, raw: RawRating): string | null {
  if (source === "imdb") return scaled(raw, 10);
  if (source === "letterboxd") return scaled(raw, 5);
  const out = percent(raw);
  if (out === null) return null;
  return source === "metacritic" ? String(out) : `${out}%`;
}

function tomatoTier(raw: RawRating, percent: number): TomatoTier {
  if (percent < 60) return "rotten";
  const flagged = raw.fresh === true || raw.fresh === 1;
  return flagged && percent >= 75 && (raw.votes ?? 0) >= 80
    ? "certified"
    : "fresh";
}

export function readOutsideRatings(
  stored: unknown,
  kind: RatedKind = "movie",
): OutsideRating[] {
  const raw = mdblistRatingsSchema.parse(stored ?? []).flatMap((entry) => {
    const parsed = ratingSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  return sourcesOf(kind).flatMap((source): OutsideRating[] => {
    const entry = raw.find((rating) => rating.source === source);
    const value = entry ? printed(source, entry) : null;
    if (!entry || value === null) return [];
    return source === "tomatoes"
      ? [{ source, tier: tomatoTier(entry, Number.parseInt(value, 10)), value }]
      : [{ source, value }];
  });
}

export const REFRESH_EVERY_MS = 10 * DAY_MS;

const YOUNG_FOR_MS = 365 * DAY_MS;

export function nextRefresh(
  ratings: readonly OutsideRating[],
  releaseDate: string | null,
  now: Date,
  kind: RatedKind = "movie",
): Date | null {
  if (ratings.length === sourcesOf(kind).length) return null;
  const released = releaseDate ? Date.parse(releaseDate) : Number.NaN;
  if (Number.isNaN(released)) return null;
  if (now.getTime() - released > YOUNG_FOR_MS) return null;
  return new Date(now.getTime() + REFRESH_EVERY_MS);
}

const MDBLIST_URL: Record<RatedKind, string> = {
  movie: "https://api.mdblist.com/tmdb/movie/",
  series: "https://api.mdblist.com/tmdb/show/",
};

const MDBLIST_TIMEOUT_MS = 4_000;

const DAILY_BUDGET = 900;

const LEASE = "1 hour";

const CACHE_SECONDS = 60 * 60 * 24 * 10;

class Unsettled extends Error {}

interface Stored {
  ratings: unknown;
  refreshAt: string | null;
}

const ratingsOf = (tmdbId: number, kind: RatedKind) =>
  and(eq(movieRatings.tmdbId, tmdbId), eq(movieRatings.kind, kind));

async function readStored(
  tmdbId: number,
  kind: RatedKind,
): Promise<Stored | null> {
  const [row] = await admin()
    .db.select({
      ratings: movieRatings.ratings,
      refreshAt: movieRatings.refreshAt,
    })
    .from(movieRatings)
    .where(ratingsOf(tmdbId, kind))
    .limit(1);
  return row ?? null;
}

const isDue = (stored: Stored | null, now: Date): boolean =>
  stored === null ||
  (stored.refreshAt !== null && Date.parse(stored.refreshAt) <= now.getTime());

async function claim(tmdbId: number, kind: RatedKind): Promise<boolean> {
  const result = await admin().db.execute(sql`
    with today as (
      select count(*) as spent,
             coalesce(bool_or(last_status in (401, 403, 429)), false) as refused
        from public.movie_ratings
       where attempted_at >= date_trunc('day', now(), 'UTC')
    )
    insert into public.movie_ratings as r (tmdb_id, kind, attempted_at, refresh_at)
    select ${tmdbId}, ${kind}, now(), now() + ${LEASE}::interval
      from today
     where spent < ${DAILY_BUDGET} and not refused
    on conflict (tmdb_id, kind) do update
       set attempted_at = excluded.attempted_at,
           refresh_at = excluded.refresh_at,
           last_status = null
     where r.refresh_at is not null and r.refresh_at <= now()
    returning r.tmdb_id`);
  return result.rows.length > 0;
}

async function settle(
  tmdbId: number,
  kind: RatedKind,
  ratings: unknown[],
  refreshAt: Date | null,
): Promise<void> {
  await admin()
    .db.update(movieRatings)
    .set({
      fetchedAt: sql`now()`,
      lastStatus: 200,
      ratings,
      refreshAt: refreshAt?.toISOString() ?? null,
    })
    .where(ratingsOf(tmdbId, kind));
}

async function fail(
  tmdbId: number,
  kind: RatedKind,
  status: number,
): Promise<void> {
  const untilTomorrow = status === 429 || status === 401 || status === 403;
  await admin()
    .db.update(movieRatings)
    .set({
      lastStatus: status,
      ...(untilTomorrow
        ? {
            refreshAt: sql`date_trunc('day', now(), 'UTC') + interval '1 day'`,
          }
        : {}),
    })
    .where(ratingsOf(tmdbId, kind));
}

async function fetchFromMdblist(
  key: string,
  kind: RatedKind,
  tmdbId: number,
): Promise<{ ratings: unknown[] } | { status: number }> {
  try {
    const url = new URL(`${MDBLIST_URL[kind]}${tmdbId}`);
    url.searchParams.set("apikey", key);
    const response = await fetch(url, {
      signal: AbortSignal.timeout(MDBLIST_TIMEOUT_MS),
    });
    if (response.status === 404) return { ratings: [] };
    if (!response.ok) return { status: response.status };
    const parsed = mdblistResponseSchema.safeParse(await response.json());
    if (!parsed.success) return { status: 422 };
    return { ratings: parsed.data.ratings ?? [] };
  } catch (error) {
    report("MDBList ratings", error);
    return { status: 0 };
  }
}

async function resolve(
  kind: RatedKind,
  tmdbId: number,
  releaseDate: string | null,
): Promise<unknown> {
  const now = new Date();
  const stored = await readStored(tmdbId, kind);
  const saved = () => {
    const ratings = stored?.ratings ?? null;
    if (ratings === null) throw new Unsettled(String(tmdbId));
    return ratings;
  };

  const key = getMdblistKey();
  if (!key || !isDue(stored, now) || !(await claim(tmdbId, kind))) {
    return saved();
  }

  const answer = await fetchFromMdblist(key, kind, tmdbId);
  if ("status" in answer) {
    await fail(tmdbId, kind, answer.status);
    if (answer.status !== 0)
      report("MDBList ratings", new Error(`HTTP ${answer.status}`));
    return saved();
  }

  const fresh = readOutsideRatings(answer.ratings, kind);
  await settle(
    tmdbId,
    kind,
    answer.ratings,
    nextRefresh(fresh, releaseDate, now, kind),
  );
  return answer.ratings;
}

const cached = cachedFor("mdblist-raw-v2", resolve, {
  seconds: CACHE_SECONDS,
});

async function outsideRatings(
  tmdbId: number,
  releaseDate: string | null,
  kind: RatedKind = "movie",
): Promise<OutsideRating[]> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return [];
  try {
    return readOutsideRatings(await cached(kind, tmdbId, releaseDate), kind);
  } catch (error) {
    if (!(error instanceof Unsettled)) report("MDBList ratings", error);
    return [];
  }
}

export const getOutsideRatings = perRequest(outsideRatings);
