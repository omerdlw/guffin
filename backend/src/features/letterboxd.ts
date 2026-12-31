import { and, asc, eq, isNotNull } from "drizzle-orm";
import type { Session } from "#lib/db";
import {
  accountDiary,
  accountWatched,
  accountWatchlist,
  reviews,
} from "#lib/schema";
import { toCsv } from "@guffin/shared/features/letterboxd/csv";
import {
  type ExportList,
  EMPTY_COUNTS,
  IMPORT_BATCH,
  type ImportBatchResult,
  type ImportCounts,
  type LetterboxdFilm,
} from "@guffin/shared/features/letterboxd/model";
import { markStale } from "#lib/request";
import { z } from "zod";
import { writeAction } from "#lib/action";
import { searchAnyMovies, movieSnapshot } from "#lib/tmdb";
import { isFeature } from "#lib/tmdb.length";
import { isReleased } from "@guffin/shared/lib/format";
import { type ActionResult, ok } from "@guffin/shared/lib/result";
import {
  getReviewValidationError,
  REVIEW_MAX_LENGTH,
} from "@guffin/shared/features/reviews/model";
import { latestToday } from "@guffin/shared/features/log/model";

const EXPORT_MAX = 20_000;

const FILM_HEADER = [
  "tmdbID",
  "Title",
  "Year",
  "WatchedDate",
  "Rating",
  "Rewatch",
  "Review",
] as const;

const WATCHLIST_HEADER = ["tmdbID", "Title", "Year"] as const;

const yearOf = (date: string | null) => date?.slice(0, 4) ?? null;

async function readFilmExport(session: Session, accountId: string) {
  return Promise.all([
    session.db
      .select({
        releaseDate: accountWatched.releaseDate,
        title: accountWatched.title,
        tmdbId: accountWatched.tmdbId,
      })
      .from(accountWatched)
      .where(eq(accountWatched.accountId, accountId))
      .orderBy(asc(accountWatched.firstWatchedAt))
      .limit(EXPORT_MAX),
    session.db
      .select({
        isRewatch: accountDiary.isRewatch,
        tmdbId: accountDiary.tmdbId,
        watchedOn: accountDiary.watchedOn,
      })
      .from(accountDiary)
      .where(eq(accountDiary.accountId, accountId))
      .orderBy(asc(accountDiary.watchedOn), asc(accountDiary.watchedAt))
      .limit(EXPORT_MAX),
    session.db
      .select({
        content: reviews.content,
        rating: reviews.rating,
        tmdbId: reviews.tmdbId,
      })
      .from(reviews)
      .where(and(eq(reviews.accountId, accountId), isNotNull(reviews.tmdbId)))
      .limit(EXPORT_MAX),
  ]);
}

async function filmRows(session: Session, accountId: string) {
  const [watched, diary, rated] = await readFilmExport(session, accountId);
  const watches = Map.groupBy(diary, (entry) => entry.tmdbId);
  const reviewById = new Map(rated.map((review) => [review.tmdbId, review]));

  return watched.flatMap((film) => {
    const review = reviewById.get(film.tmdbId);
    const rating = review?.rating ?? null;
    const content = review?.content.trim() || null;
    const base = [film.tmdbId, film.title, yearOf(film.releaseDate)];
    const entries = watches.get(film.tmdbId) ?? [];
    if (entries.length === 0) return [[...base, null, rating, null, content]];
    return entries.map((entry, index) => {
      const latest = index === entries.length - 1;
      return [
        ...base,
        entry.watchedOn,
        latest ? rating : null,
        entry.isRewatch ? "true" : "false",
        latest ? content : null,
      ];
    });
  });
}

async function watchlistRows(session: Session, accountId: string) {
  const rows = await session.db
    .select({
      releaseDate: accountWatchlist.releaseDate,
      title: accountWatchlist.title,
      tmdbId: accountWatchlist.tmdbId,
    })
    .from(accountWatchlist)
    .where(eq(accountWatchlist.accountId, accountId))
    .orderBy(asc(accountWatchlist.createdAt))
    .limit(EXPORT_MAX);
  return rows.map((film) => [
    film.tmdbId,
    film.title,
    yearOf(film.releaseDate),
  ]);
}

export async function letterboxdCsv(
  session: Session,
  accountId: string,
  list: ExportList,
): Promise<string> {
  return list === "films"
    ? toCsv([FILM_HEADER, ...(await filmRows(session, accountId))])
    : toCsv([WATCHLIST_HEADER, ...(await watchlistRows(session, accountId))]);
}

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const FILM = z.object({
  diary: z.array(z.object({ rewatch: z.boolean(), watchedOn: DAY })).max(500),
  liked: z.boolean(),
  loggedOn: DAY.nullable(),
  name: z.string().trim().min(1).max(300),
  rating: z.number().nullable(),
  review: z.string().max(REVIEW_MAX_LENGTH),
  reviewedOn: DAY.nullable(),
  watched: z.boolean(),
  watchlist: z.boolean(),
  year: z.int().min(1800).max(3000).nullable(),
});

const SEARCH_CONCURRENCY = 5;

type Match = Extract<
  Awaited<ReturnType<typeof searchAnyMovies>>,
  { success: true }
>["data"]["results"][number];

const simple = (title: string | null) =>
  (title ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

function matchByTitle(
  results: readonly Match[],
  name: string,
  year: number | null,
): Match | null {
  const wanted = simple(name);
  const near = (match: Match) =>
    year === null ||
    (match.releaseYear !== null && Math.abs(match.releaseYear - year) <= 1);
  const titled = (match: Match) =>
    simple(match.title) === wanted || simple(match.originalTitle) === wanted;
  return results.find((match) => near(match) && titled(match)) ?? null;
}

async function findTitle(
  name: string,
  year: number | null,
): Promise<Match | null> {
  if (year !== null) {
    const dated = await searchAnyMovies(name, { year });
    if (dated.success) {
      const match = matchByTitle(dated.data.results, name, year);
      if (match) return match;
      if (dated.data.results.length === 1) return dated.data.results[0]!;
    }
  }
  const plain = await searchAnyMovies(name);
  return plain.success ? matchByTitle(plain.data.results, name, year) : null;
}

async function findFilm(
  name: string,
  year: number | null,
): Promise<Match | null> {
  const match = await findTitle(name, year);
  return match && (await isFeature(match.id)) ? match : null;
}

async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const lanes = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await work(items[index]!);
      }
    },
  );
  await Promise.all(lanes);
  return results;
}

function importableReview(film: LetterboxdFilm) {
  const isValid = (content: string, rating: number | null) =>
    !getReviewValidationError({ content, rating });
  const content = film.review.trim();
  if (isValid(content, film.rating)) return { content, rating: film.rating };
  const ratingStands = film.rating !== null && isValid("", film.rating);
  return { content: "", rating: ratingStands ? film.rating : null };
}

function rowOf(film: LetterboxdFilm, match: Match) {
  const { payload, ...snapshot } = movieSnapshot({
    ...match,
    genres: match.genreIds.map((id) => ({ id })),
  });
  const released = isReleased(snapshot.releaseDate, latestToday());
  const review = released
    ? importableReview(film)
    : { content: "", rating: null };
  return {
    backdrop_path: snapshot.backdropPath,
    diary: released
      ? film.diary.map((watch) => ({
          rewatch: watch.rewatch,
          watched_on: watch.watchedOn,
        }))
      : [],
    liked: released && film.liked,
    logged_on: film.loggedOn,
    payload,
    poster_path: snapshot.posterPath,
    rating: review.rating,
    release_date: snapshot.releaseDate,
    review: review.content,
    reviewed_on: film.reviewedOn,
    title: snapshot.title,
    tmdb_id: match.id,
    watched: released && film.watched,
    watchlist: film.watchlist,
  };
}

function countsOf(value: unknown): ImportCounts {
  const counts = { ...EMPTY_COUNTS };
  if (value && typeof value === "object") {
    for (const key of Object.keys(counts) as (keyof ImportCounts)[]) {
      const count = Number((value as Record<string, unknown>)[key]);
      if (Number.isFinite(count)) counts[key] = count;
    }
  }
  return counts;
}

async function matchFilms(films: readonly z.output<typeof FILM>[]) {
  const matches = await mapLimited(films, SEARCH_CONCURRENCY, (film) =>
    findFilm(film.name, film.year).catch(() => null),
  );
  const rows: ReturnType<typeof rowOf>[] = [];
  const missing: string[] = [];
  films.forEach((film, index) => {
    const match = matches[index];
    if (match) rows.push(rowOf(film, match));
    else missing.push(film.year ? `${film.name} (${film.year})` : film.name);
  });
  return { missing, rows };
}

const importLetterboxdAction = writeAction(
  {
    fallback: "Couldn't import these films. Please try again",
    input: [z.array(FILM).min(1).max(IMPORT_BATCH)],
    name: "Letterboxd import",
    perMinute: 60,
    scope: "letterboxd-import",
  },
  async ([films], { session }): Promise<ActionResult<ImportBatchResult>> => {
    const { missing, rows } = await matchFilms(films);
    if (rows.length === 0) {
      return ok<ImportBatchResult>({ counts: { ...EMPTY_COUNTS }, missing });
    }
    const counts = countsOf(
      await session.call("import_letterboxd", { p_films: rows }),
    );
    markStale("/account", "layout");
    return ok<ImportBatchResult>({ counts, missing });
  },
);

export const actions = {
  importLetterboxdAction,
};
