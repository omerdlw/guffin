import {
  and,
  type AnyColumn,
  desc,
  eq,
  inArray,
  isNull,
  max,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { type Session, pgError, viewer } from "#lib/db";
import {
  accountDiary,
  accountLikes,
  accountWatched,
  accountWatchlist,
  reviews,
  accountSeries,
  accountSeriesDiary,
  accountSeriesLikes,
  accountSeriesRatings,
  accountSeriesReviews,
  accountSeriesWatchlist,
} from "#lib/schema";
import type { MovieDetails } from "@guffin/shared/lib/tmdb";
import {
  movieSnapshot,
  getAnySeriesDetails,
  getSeriesDetails,
  getAiredEpisodes,
  seriesSnapshot,
  getMovieDetails,
  type AiredSeason,
  getAiredSeasons,
  getSeriesFacts,
} from "#lib/tmdb";
import { type ActionResult, fail, ok } from "@guffin/shared/lib/result";
import { getReviewValidationError } from "@guffin/shared/features/reviews/model";
import {
  DIARY_TAGS,
  DIARY_WITH,
  EMPTY_MOVIE_LIBRARY,
  MOVIE_LIBRARY_KINDS,
  type MovieLibraryKind,
  type MovieLibraryState,
  type MovieLog,
  parseDiaryList,
  EMPTY_MOVIE_LOG,
} from "@guffin/shared/features/log/movie/model";
import {
  type Aired,
  type Cursor,
  cursorBefore,
  currentViewing,
  cursorFor,
  isComplete,
  isWatched,
  reconcile,
  watchedCount,
} from "@guffin/shared/features/log/series/progress";
import {
  type DiaryDay,
  EMPTY_SERIES_LOG,
  PROGRESS_SCOPE,
  PROGRESS_RESTORE,
  type ProgressRequest,
  type ProgressRestore,
  type SeriesLog,
  markedLabel,
  RATING_SCOPE,
} from "@guffin/shared/features/log/series/model";
import { ID, readAction, TMDB_ID, writeAction } from "#lib/action";
import { isReleased } from "@guffin/shared/lib/format";
import { rememberWatchedPayload } from "#features/account";
import { LOG_WRITE, latestToday } from "@guffin/shared/features/log/model";
import { route } from "#lib/route";
import { parseSeriesId } from "@guffin/shared/features/series/model";

type MovieLibraryResult = ActionResult<{ state: MovieLibraryState }>;

type MovieLogResult = ActionResult<{ log: MovieLog }>;

type LibraryMarksResult = ActionResult<{
  watched: number[];
  watchlist: number[];
}>;

const LIBRARY_TABLES = {
  liked: accountLikes,
  watched: accountWatched,
  watchlist: accountWatchlist,
} as const;

const ISO_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const LIBRARY_MARKS_MAX = 100;

export const DIARY_INSERT_ERRORS: Record<string, string> = {
  DIARY_DATE_BEFORE_LATEST_ENTRY: "This movie is already logged on a later day",
  DIARY_DATE_IN_FUTURE: "You can't log a movie in the future",
};

export const NOT_OUT_YET = "This movie is not out yet";

function isDiaryDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = ISO_DAY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const own = (
  table: { accountId: AnyColumn; tmdbId: AnyColumn },
  accountId: string,
  tmdbId: number,
) => and(eq(table.accountId, accountId), eq(table.tmdbId, tmdbId));

export async function readLibraryState(
  session: Session,
  accountId: string,
  tmdbId: number,
): Promise<MovieLibraryState> {
  const results = await Promise.all(
    MOVIE_LIBRARY_KINDS.map((kind) => {
      const table = LIBRARY_TABLES[kind];
      return session.db
        .select({ tmdbId: table.tmdbId })
        .from(table)
        .where(own(table, accountId, tmdbId))
        .limit(1);
    }),
  );

  const state = { ...EMPTY_MOVIE_LIBRARY };
  MOVIE_LIBRARY_KINDS.forEach((kind, index) => {
    state[kind] = results[index]!.length > 0;
  });
  return state;
}

async function readMarkedIds(
  session: Session,
  table: typeof LIBRARY_TABLES.watched | typeof LIBRARY_TABLES.watchlist,
  accountId: string,
  tmdbIds: number[],
): Promise<number[]> {
  const rows = await session.db
    .select({ tmdbId: table.tmdbId })
    .from(table)
    .where(and(eq(table.accountId, accountId), inArray(table.tmdbId, tmdbIds)));
  return rows.map((row) => row.tmdbId);
}

async function libraryConflict(
  session: Session,
  accountId: string,
  tmdbId: number,
  { active, kind }: { active: boolean; kind: MovieLibraryKind },
): Promise<string | null> {
  if (kind === "watched" && !active) {
    const [review] = await session.db
      .select({ id: reviews.id })
      .from(reviews)
      .where(own(reviews, accountId, tmdbId))
      .limit(1);
    return review
      ? "Delete your review before unmarking this as watched"
      : null;
  }
  if (kind === "watchlist" && active) {
    const [watched] = await session.db
      .select({ tmdbId: accountWatched.tmdbId })
      .from(accountWatched)
      .where(own(accountWatched, accountId, tmdbId))
      .limit(1);
    return watched ? "You've already watched this" : null;
  }
  return null;
}

async function writeLibraryEntry(
  session: Session,
  accountId: string,
  tmdbId: number,
  kind: MovieLibraryKind,
  media: MovieDetails | null,
): Promise<void> {
  const table = LIBRARY_TABLES[kind];
  if (!media) {
    await session.db.delete(table).where(own(table, accountId, tmdbId));
    return;
  }
  await session.db
    .insert(table)
    .values({ accountId, tmdbId, ...movieSnapshot(media) })
    .onConflictDoNothing({ target: [table.accountId, table.tmdbId] });
}

function toReview(row: {
  content: string | null;
  isSpoiler: boolean;
  rating: number | string | null;
}) {
  return {
    content: row.content ?? "",
    isSpoiler: row.isSpoiler,
    rating: row.rating === null ? null : Number(row.rating),
  };
}

export async function readMovieLog(
  session: Session,
  accountId: string,
  tmdbId: number,
): Promise<MovieLog> {
  const [library, [review], watches] = await Promise.all([
    readLibraryState(session, accountId, tmdbId),
    session.db
      .select({
        content: reviews.content,
        isSpoiler: reviews.isSpoiler,
        rating: reviews.rating,
      })
      .from(reviews)
      .where(own(reviews, accountId, tmdbId))
      .limit(1),
    session.db
      .select({
        id: accountDiary.id,
        isRewatch: accountDiary.isRewatch,
        watchedOn: accountDiary.watchedOn,
      })
      .from(accountDiary)
      .where(own(accountDiary, accountId, tmdbId))
      .orderBy(desc(accountDiary.watchedOn), desc(accountDiary.watchedAt)),
  ]);
  return {
    lastWatchedOn: watches[0]?.watchedOn ?? null,
    library,
    review: review ? toReview(review) : null,
    watches,
  };
}

const REVIEW_DRAFT = z.object({
  content: z.string().trim().default(""),
  isSpoiler: z.boolean().default(false),
  rating: z.number().nullable().default(null),
});

function checkReview(
  { review }: { review: z.output<typeof REVIEW_DRAFT> },
  context: z.RefinementCtx,
): void {
  const { content, rating } = review;
  if (!content && rating === null) return;
  const problem = getReviewValidationError({ content, rating });
  if (problem) context.addIssue({ code: "custom", message: problem });
}

const MOVIE_LOG = z
  .object({
    liked: z.boolean().default(false),
    review: REVIEW_DRAFT,
    tags: z
      .string()
      .max(400)
      .default("")
      .transform((text) => parseDiaryList(text, DIARY_TAGS, "tags")),
    watchedOn: z
      .string()
      .refine(isDiaryDate, "Pick a valid date")
      .nullable()
      .default(null),
    watchedWith: z
      .string()
      .max(500)
      .default("")
      .transform((text) => parseDiaryList(text, DIARY_WITH, "names")),
  })
  .superRefine(checkReview);

type Snapshot = ReturnType<typeof seriesSnapshot>;

export const SERIES_DIARY_ERRORS: Record<string, string> = {
  DIARY_DATE_IN_FUTURE: "You can't log a series in the future",
};

export const SERIES_LOG = z
  .object({
    liked: z.boolean().default(false),
    review: REVIEW_DRAFT,
    progress: PROGRESS_SCOPE.nullable().default(null),
    watchedOn: z.iso.date().nullable().default(null),
  })
  .superRefine(checkReview);

export async function loadSeries(tmdbId: number) {
  const [details, aired] = await Promise.all([
    getAnySeriesDetails(tmdbId),
    getAiredEpisodes(tmdbId),
  ]);
  if (!details.success || !aired) return null;
  const { payload, ...snapshot } = seriesSnapshot(details.data);
  return { aired, snapshot: { ...snapshot, payload } as Snapshot };
}

type SeriesMedia = NonNullable<Awaited<ReturnType<typeof loadSeries>>>;

const cursorOf = (row: {
  cursorEpisode: number | null;
  cursorSeason: number | null;
}): Cursor =>
  row.cursorSeason === null || row.cursorEpisode === null
    ? null
    : { episode: row.cursorEpisode, season: row.cursorSeason };

function readSeriesRows(session: Session, accountId: string, tmdbId: number) {
  const db = session.db;
  return Promise.all([
    db
      .select()
      .from(accountSeries)
      .where(own(accountSeries, accountId, tmdbId))
      .limit(1),
    db
      .select()
      .from(accountSeriesRatings)
      .where(
        and(
          own(accountSeriesRatings, accountId, tmdbId),
          isNull(accountSeriesRatings.episodeNumber),
        ),
      ),
    db
      .select()
      .from(accountSeriesReviews)
      .where(own(accountSeriesReviews, accountId, tmdbId))
      .limit(1),
    db
      .select({ id: accountSeriesLikes.tmdbId })
      .from(accountSeriesLikes)
      .where(own(accountSeriesLikes, accountId, tmdbId))
      .limit(1),
    db
      .select({ id: accountSeriesWatchlist.tmdbId })
      .from(accountSeriesWatchlist)
      .where(own(accountSeriesWatchlist, accountId, tmdbId))
      .limit(1),
    db
      .select({ last: max(accountSeriesDiary.watchedOn) })
      .from(accountSeriesDiary)
      .where(own(accountSeriesDiary, accountId, tmdbId)),
  ]);
}

function toSeasonRatings(
  rows: readonly (typeof accountSeriesRatings.$inferSelect)[],
): SeriesLog["seasonRatings"] {
  return Object.fromEntries(
    rows.map(({ rating, seasonNumber }) => [seasonNumber, Number(rating)]),
  );
}

async function syncProgress(
  session: Session,
  row: typeof accountSeries.$inferSelect,
  aired: readonly Aired[] | null,
) {
  if (!aired) return row;
  const next = reconcile(
    cursorOf(row),
    row.completedAt,
    aired,
    new Date().toISOString(),
  );
  const changed =
    next.airedTotal !== row.airedTotal ||
    next.watchedCount !== row.watchedCount ||
    Boolean(next.completedAt) !== Boolean(row.completedAt);
  const { airedTotal, completedAt, watchedCount } = next;
  if (changed) {
    await session.db
      .update(accountSeries)
      .set({ airedTotal, completedAt, watchedCount })
      .where(own(accountSeries, row.accountId, row.tmdbId));
  }
  return { airedTotal, completedAt, watchedCount };
}

export async function readSeriesLog(
  session: Session,
  accountId: string,
  tmdbId: number,
  aired: readonly Aired[] | null,
): Promise<SeriesLog> {
  const [[row], ratings, [review], [like], [shelf], [diary]] =
    await readSeriesRows(session, accountId, tmdbId);

  const log: SeriesLog = {
    ...EMPTY_SERIES_LOG,
    liked: Boolean(like),
    seasonRatings: toSeasonRatings(ratings),
    review: review ? toReview(review) : null,
    watchlist: Boolean(shelf),
  };
  if (!row) return log;

  const progress = await syncProgress(session, row, aired);
  return {
    ...log,
    airedTotal: progress.airedTotal,
    completed: progress.completedAt !== null,
    cursor: cursorOf(row),
    lastWatchedOn: diary?.last ?? null,
    rewatchCount: row.rewatchCount,
    watchedCount: progress.watchedCount,
  };
}

export function targetCursor(
  aired: readonly Aired[],
  current: Cursor,
  request: ProgressRequest,
): { cursor: Cursor; direction: "back" | "forward" } | null {
  if (request.kind === "unmark") {
    if (!isWatched(current, request.season, request.episode)) return null;
    return {
      cursor: cursorBefore(aired, request.season, request.episode),
      direction: "back",
    };
  }
  const cursor = cursorFor(aired, request);
  if (!cursor || isWatched(current, cursor.season, cursor.episode)) return null;
  return { cursor, direction: "forward" };
}

async function writeCursor(
  session: Session,
  accountId: string,
  tmdbId: number,
  { aired, snapshot }: SeriesMedia,
  cursor: Cursor,
  current: SeriesLog,
  options: { restart?: boolean } = {},
): Promise<void> {
  const db = session.db;
  const now = new Date().toISOString();
  const rewatchCount = current.rewatchCount + (options.restart ? 1 : 0);

  if (cursor === null && rewatchCount === 0) {
    await db.delete(accountSeries).where(own(accountSeries, accountId, tmdbId));
    return;
  }

  const state = reconcile(cursor, null, aired, now);
  const { payload, ...fields } = snapshot;
  const values = {
    ...fields,
    airedTotal: state.airedTotal,
    completedAt: state.completedAt,
    cursorEpisode: cursor?.episode ?? null,
    cursorSeason: cursor?.season ?? null,
    lastWatchedAt: cursor ? now : null,
    payload,
    rewatchCount,
    startedAt: cursor ? (current.watchedCount > 0 ? undefined : now) : null,
    watchedCount: watchedCount(aired, cursor),
  };
  await db
    .insert(accountSeries)
    .values({
      accountId,
      tmdbId,
      ...values,
      startedAt: values.startedAt ?? now,
    })
    .onConflictDoUpdate({
      set: Object.fromEntries(
        Object.entries(values).filter(([, value]) => value !== undefined),
      ),
      target: [accountSeries.accountId, accountSeries.tmdbId],
    });

  if (cursor) {
    await db
      .delete(accountSeriesWatchlist)
      .where(own(accountSeriesWatchlist, accountId, tmdbId));
  }
}

const MOVIE_LOAD_FAILED = "Couldn't load this movie. Please try again";

function diaryRule(
  errors: Record<string, string>,
  error: unknown,
): string | null {
  const message = pgError(error)?.message ?? "";
  const known = Object.keys(errors).find((code) => message.includes(code));
  return known ? errors[known]! : null;
}

const getLibraryMarksAction = readAction(
  {
    fallback: "Couldn't load your library. Please try again",
    input: [z.array(TMDB_ID).max(LIBRARY_MARKS_MAX)],
    name: "MovieLibrary marks",
  },
  async ([tmdbIds], { session, userId }): Promise<LibraryMarksResult> => {
    if (!userId || tmdbIds.length === 0) {
      return ok({ watched: [], watchlist: [] });
    }
    const [watched, watchlist] = await Promise.all([
      readMarkedIds(session, LIBRARY_TABLES.watched, userId, tmdbIds),
      readMarkedIds(session, LIBRARY_TABLES.watchlist, userId, tmdbIds),
    ]);
    return ok({ watched, watchlist });
  },
);

const setMovieLibraryAction = writeAction(
  {
    fallback: "Couldn't update your library. Please try again",
    input: [TMDB_ID, z.enum(MOVIE_LIBRARY_KINDS), z.boolean()],
    name: "MovieLibrary write",
    scope: "library",
  },
  async (
    [tmdbId, kind, active],
    { session, userId },
  ): Promise<MovieLibraryResult> => {
    const problem = await libraryConflict(session, userId, tmdbId, {
      active,
      kind,
    });
    if (problem) return fail(problem);

    let media: MovieDetails | null = null;
    if (active) {
      const result = await getMovieDetails(tmdbId);
      if (!result.success) return fail(MOVIE_LOAD_FAILED);
      media = result.data;
      if (
        kind !== "watchlist" &&
        !isReleased(media.releaseDate, latestToday())
      ) {
        return fail(NOT_OUT_YET);
      }
    }

    await writeLibraryEntry(session, userId, tmdbId, kind, media);

    return ok({ state: await readLibraryState(session, userId, tmdbId) });
  },
);

const deleteDiaryEntryAction = writeAction(
  {
    fallback: "Couldn't remove this diary entry. Please try again",
    input: [ID],
    name: "Diary delete",
  },
  async ([id], { session, userId }): Promise<ActionResult> => {
    await session.db
      .delete(accountDiary)
      .where(and(eq(accountDiary.id, id), eq(accountDiary.accountId, userId)));
    return ok();
  },
);

type MovieSnapshot = Omit<ReturnType<typeof movieSnapshot>, "payload">;

function movieDayProblem(
  releaseDate: string | null,
  watchedOn: string | null,
): string | null {
  if (!isReleased(releaseDate, latestToday())) return NOT_OUT_YET;
  if (watchedOn && releaseDate && watchedOn < releaseDate) {
    return "This movie wasn't out yet on that day";
  }
  return null;
}

async function addMovieDiaryEntry(
  session: Session,
  accountId: string,
  tmdbId: number,
  snapshot: MovieSnapshot,
  { tags, watchedOn, watchedWith }: z.output<typeof MOVIE_LOG>,
): Promise<string | null> {
  const before = await readLibraryState(session, accountId, tmdbId);
  try {
    await session.db.insert(accountDiary).values({
      accountId,
      ...snapshot,
      isRewatch: before.watched,
      tags,
      tmdbId,
      watchedOn: watchedOn!,
      watchedWith,
    });
    return null;
  } catch (error) {
    const refused = diaryRule(DIARY_INSERT_ERRORS, error);
    if (refused) return refused;
    throw error;
  }
}

async function writeMovieReview(
  session: Session,
  accountId: string,
  tmdbId: number,
  snapshot: MovieSnapshot,
  review: z.output<typeof REVIEW_DRAFT>,
): Promise<void> {
  const { content, rating } = review;
  if (!content && rating === null) {
    await session.db.delete(reviews).where(own(reviews, accountId, tmdbId));
    return;
  }
  const isSpoiler = review.isSpoiler && content.length > 0;
  const fields = { ...snapshot, content, isSpoiler, rating };
  await session.db
    .insert(reviews)
    .values({ ...fields, accountId, tmdbId })
    .onConflictDoUpdate({
      set: fields,
      target: [reviews.accountId, reviews.tmdbId],
      targetWhere: sql`${reviews.tmdbId} is not null`,
    });
}

const saveMovieLogAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't save your log. Please try again",
    input: [TMDB_ID, MOVIE_LOG],
    name: "MovieLog save",
  },
  async ([tmdbId, log], { session, userId }): Promise<MovieLogResult> => {
    const media = await getMovieDetails(tmdbId);
    if (!media.success) return fail(MOVIE_LOAD_FAILED);
    const { payload, ...snapshot } = movieSnapshot(media.data);
    const problem = movieDayProblem(snapshot.releaseDate, log.watchedOn);
    if (problem) return fail(problem);

    if (log.watchedOn) {
      const refused = await addMovieDiaryEntry(
        session,
        userId,
        tmdbId,
        snapshot,
        log,
      );
      if (refused) return fail(refused);
    } else {
      await writeLibraryEntry(session, userId, tmdbId, "watched", media.data);
    }

    await writeLibraryEntry(
      session,
      userId,
      tmdbId,
      "liked",
      log.liked ? media.data : null,
    );
    await writeMovieReview(session, userId, tmdbId, snapshot, log.review);
    await rememberWatchedPayload(session, userId, tmdbId, payload);
    return ok({ log: await readMovieLog(session, userId, tmdbId) });
  },
);

const removeMovieLogAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't remove this movie. Please try again",
    input: [TMDB_ID],
    name: "MovieLog remove",
  },
  async ([tmdbId], { session, userId }): Promise<MovieLogResult> => {
    await session.db.delete(reviews).where(own(reviews, userId, tmdbId));
    await writeLibraryEntry(session, userId, tmdbId, "watched", null);
    return ok({ log: await readMovieLog(session, userId, tmdbId) });
  },
);

type LogResult = ActionResult<{ log: SeriesLog }>;

type MarkResult = ActionResult<{
  diaryId: string | null;
  log: SeriesLog;
  marked: string | null;
  restore: ProgressRestore | null;
}>;

const LOAD_FAILED = "Couldn't load this series. Please try again";

const NOTHING_AIRED = "This series has no aired episodes yet";

const rated = (rating: number | null) =>
  rating === null ? null : getReviewValidationError({ content: "", rating });

const NOT_AIRED = "That episode hasn't aired yet";

const hasAired = (
  aired: readonly Aired[],
  { episode, season }: NonNullable<Cursor>,
) => aired.find((a) => a.season === season && a.episode === episode);

function seriesDayProblem(
  aired: readonly Aired[],
  anchor: NonNullable<Cursor>,
  watchedOn: string,
): string | null {
  if (watchedOn > latestToday())
    return SERIES_DIARY_ERRORS.DIARY_DATE_IN_FUTURE!;
  const episode = hasAired(aired, anchor);
  return episode && watchedOn < episode.airDate
    ? "This episode wasn't out yet on that day"
    : null;
}

async function writeDiary(
  session: Session,
  accountId: string,
  tmdbId: number,
  { aired, snapshot }: SeriesMedia,
  anchor: NonNullable<Cursor>,
  watchedOn: string,
  isRewatch: boolean,
): Promise<{ id: string } | { error: string }> {
  const problem = seriesDayProblem(aired, anchor, watchedOn);
  if (problem) return { error: problem };
  const { payload: _payload, ...fields } = snapshot;
  try {
    const [row] = await session.db
      .insert(accountSeriesDiary)
      .values({
        ...fields,
        accountId,
        episodeNumber: anchor.episode,
        isRewatch,
        seasonNumber: anchor.season,
        tmdbId,
        watchedOn,
      })
      .returning({ id: accountSeriesDiary.id });
    return { id: row!.id };
  } catch (error) {
    const refused = diaryRule(SERIES_DIARY_ERRORS, error);
    if (refused) return { error: refused };
    throw error;
  }
}

async function clearDiaryPast(
  session: Session,
  accountId: string,
  tmdbId: number,
  cursor: Cursor,
  rewatchCount: number,
): Promise<DiaryDay[]> {
  const table = accountSeriesDiary;
  const rows = await session.db
    .select({
      episode: table.episodeNumber,
      id: table.id,
      season: table.seasonNumber,
      watchedAt: table.watchedAt,
      watchedOn: table.watchedOn,
    })
    .from(table)
    .where(
      and(own(table, accountId, tmdbId), eq(table.isRewatch, rewatchCount > 0)),
    )
    .orderBy(desc(table.watchedAt), desc(table.createdAt));
  const viewing = rewatchCount > 1 ? currentViewing(rows) : rows;
  const past = viewing.filter(
    ({ episode, season }) => !isWatched(cursor, season, episode),
  );
  if (past.length > 0) {
    await session.db.delete(table).where(
      and(
        own(table, accountId, tmdbId),
        inArray(
          table.id,
          past.map(({ id }) => id),
        ),
      ),
    );
  }
  return past.map((row) => ({ ...row, watchedAt: isoTime(row.watchedAt)! }));
}

async function restoreDiary(
  session: Session,
  accountId: string,
  tmdbId: number,
  { aired, snapshot }: SeriesMedia,
  { cursor, diary }: ProgressRestore,
  isRewatch: boolean,
): Promise<void> {
  const { payload: _payload, ...fields } = snapshot;
  const rows = diary.filter(
    (day) =>
      hasAired(aired, day) &&
      isWatched(cursor, day.season, day.episode) &&
      !seriesDayProblem(aired, day, day.watchedOn),
  );
  if (rows.length === 0) return;
  await session.db
    .insert(accountSeriesDiary)
    .values(
      rows.map(({ episode, id, season, watchedAt, watchedOn }) => ({
        ...fields,
        accountId,
        episodeNumber: episode,
        id,
        isRewatch,
        seasonNumber: season,
        tmdbId,
        watchedAt,
        watchedOn,
      })),
    )
    .onConflictDoNothing();
}

async function advanceProgress(
  session: Session,
  accountId: string,
  tmdbId: number,
  media: SeriesMedia,
  before: SeriesLog,
  request: ProgressRequest,
  watchedOn: string | null,
): Promise<
  | { error: string }
  | {
      cleared: DiaryDay[];
      diaryId: string | null;
      target: ReturnType<typeof targetCursor>;
    }
> {
  let target: ReturnType<typeof targetCursor>;
  try {
    target = targetCursor(media.aired, before.cursor, request);
  } catch {
    return { error: NOT_AIRED };
  }
  if (!target) return { cleared: [], diaryId: null, target };

  let diaryId: string | null = null;
  if (target.direction === "forward" && watchedOn && target.cursor) {
    const entry = await writeDiary(
      session,
      accountId,
      tmdbId,
      media,
      target.cursor,
      watchedOn,
      before.rewatchCount > 0,
    );
    if ("error" in entry) return entry;
    diaryId = entry.id;
  }
  await writeCursor(session, accountId, tmdbId, media, target.cursor, before);
  const cleared =
    target.direction === "back"
      ? await clearDiaryPast(
          session,
          accountId,
          tmdbId,
          target.cursor,
          before.rewatchCount,
        )
      : [];
  return { cleared, diaryId, target };
}

async function withSeries<T extends object>(
  tmdbId: number,
  work: (media: SeriesMedia) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const media = await loadSeries(tmdbId);
  return media ? work(media) : fail(LOAD_FAILED);
}

const seriesLogResult = async (
  session: Session,
  accountId: string,
  tmdbId: number,
  aired: readonly Aired[] | null,
): Promise<LogResult> =>
  ok({ log: await readSeriesLog(session, accountId, tmdbId, aired) });

const isoTime = (time: string | null | undefined): string | null =>
  time ? new Date(time).toISOString() : null;

async function readRestore(
  session: Session,
  accountId: string,
  tmdbId: number,
  { cursor, watchlist }: SeriesLog,
): Promise<ProgressRestore> {
  const [row] = await session.db
    .select({
      completedAt: accountSeries.completedAt,
      lastWatchedAt: accountSeries.lastWatchedAt,
      startedAt: accountSeries.startedAt,
    })
    .from(accountSeries)
    .where(own(accountSeries, accountId, tmdbId))
    .limit(1);
  return {
    completedAt: isoTime(row?.completedAt),
    cursor,
    diary: [],
    lastWatchedAt: isoTime(row?.lastWatchedAt),
    startedAt: isoTime(row?.startedAt),
    watchlist,
  };
}

const setSeriesProgressAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't update your progress. Please try again",
    input: [TMDB_ID, PROGRESS_SCOPE, z.iso.date().nullable().default(null)],
    name: "SeriesProgress write",
  },
  async (
    [tmdbId, request, watchedOn],
    { session, userId },
  ): Promise<MarkResult> =>
    withSeries(tmdbId, async (media) => {
      const { aired } = media;
      if (aired.length === 0) return fail(NOTHING_AIRED);

      const before = await readSeriesLog(session, userId, tmdbId, aired);
      const restore = await readRestore(session, userId, tmdbId, before);
      const moved = await advanceProgress(
        session,
        userId,
        tmdbId,
        media,
        before,
        request,
        watchedOn,
      );
      if ("error" in moved) return fail(moved.error);
      const { cleared, diaryId, target } = moved;
      if (!target) {
        return ok({ diaryId, log: before, marked: null, restore: null });
      }

      const log = await readSeriesLog(session, userId, tmdbId, aired);
      const marked =
        target.direction === "forward" && target.cursor
          ? markedLabel(target.cursor.season, target.cursor.episode)
          : null;
      return ok({
        diaryId,
        log,
        marked,
        restore: { ...restore, diary: cleared },
      });
    }),
);

const undoSeriesProgressAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't undo that. Please try again",
    input: [TMDB_ID, PROGRESS_RESTORE, z.uuid().nullable().default(null)],
    name: "SeriesProgress undo",
  },
  async ([tmdbId, restore, diaryId], { session, userId }): Promise<LogResult> =>
    withSeries(tmdbId, async (media) => {
      const { cursor, lastWatchedAt, startedAt } = restore;
      if (cursor && !hasAired(media.aired, cursor)) return fail(NOT_AIRED);
      if (diaryId) {
        await session.db
          .delete(accountSeriesDiary)
          .where(
            and(
              eq(accountSeriesDiary.id, diaryId),
              eq(accountSeriesDiary.accountId, userId),
            ),
          );
      }
      const before = await readSeriesLog(session, userId, tmdbId, media.aired);
      await writeCursor(session, userId, tmdbId, media, cursor, before);
      await session.db
        .update(accountSeries)
        .set({
          lastWatchedAt,
          startedAt,
          ...(restore.completedAt && isComplete(media.aired, cursor)
            ? { completedAt: restore.completedAt }
            : {}),
        })
        .where(own(accountSeries, userId, tmdbId));
      await restoreDiary(
        session,
        userId,
        tmdbId,
        media,
        restore,
        before.rewatchCount > 0,
      );
      if (restore.watchlist && !cursor) {
        await session.db
          .insert(accountSeriesWatchlist)
          .values({ ...media.snapshot, accountId: userId, tmdbId })
          .onConflictDoNothing();
      }
      return seriesLogResult(session, userId, tmdbId, media.aired);
    }),
);

const NOTHING_TO_DATE = "There is nothing to put a day on";

const setSeriesMarkDayAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't change the day. Please try again",
    input: [TMDB_ID, z.uuid().nullable(), z.iso.date().nullable()],
    name: "SeriesProgress day",
  },
  async (
    [tmdbId, diaryId, watchedOn],
    { session, userId },
  ): Promise<ActionResult<{ diaryId: string | null; log: SeriesLog }>> =>
    withSeries(tmdbId, async (media) => {
      const { aired } = media;
      const answer = async (kept: string | null) =>
        ok({
          diaryId: kept,
          log: await readSeriesLog(session, userId, tmdbId, aired),
        });

      if (!diaryId) {
        if (!watchedOn) return answer(null);
        const { cursor, rewatchCount } = await readSeriesLog(
          session,
          userId,
          tmdbId,
          aired,
        );
        if (!cursor) return fail(NOTHING_TO_DATE);
        const written = await writeDiary(
          session,
          userId,
          tmdbId,
          media,
          cursor,
          watchedOn,
          rewatchCount > 0,
        );
        return "error" in written ? fail(written.error) : answer(written.id);
      }

      const entry = and(
        own(accountSeriesDiary, userId, tmdbId),
        eq(accountSeriesDiary.id, diaryId),
      );
      if (!watchedOn) {
        await session.db.delete(accountSeriesDiary).where(entry);
        return answer(null);
      }
      const [reached] = await session.db
        .select({
          episode: accountSeriesDiary.episodeNumber,
          season: accountSeriesDiary.seasonNumber,
        })
        .from(accountSeriesDiary)
        .where(entry)
        .limit(1);
      if (!reached) return fail(NOTHING_TO_DATE);
      const problem = seriesDayProblem(aired, reached, watchedOn);
      if (problem) return fail(problem);
      await session.db
        .update(accountSeriesDiary)
        .set({ watchedOn })
        .where(entry);
      return answer(diaryId);
    }),
);

async function rateSeries(
  session: Session,
  accountId: string,
  tmdbId: number,
  { snapshot }: SeriesMedia,
  rating: number | null,
  existing: SeriesLog["review"],
): Promise<void> {
  const key = own(accountSeriesReviews, accountId, tmdbId);
  if (rating !== null) {
    const { payload: _payload, ...fields } = snapshot;
    await session.db
      .insert(accountSeriesReviews)
      .values({ ...fields, accountId, rating, tmdbId })
      .onConflictDoUpdate({
        set: { rating },
        target: [accountSeriesReviews.accountId, accountSeriesReviews.tmdbId],
      });
  } else if (existing?.content) {
    await session.db
      .update(accountSeriesReviews)
      .set({ rating: null })
      .where(key);
  } else {
    await session.db.delete(accountSeriesReviews).where(key);
  }
}

async function rateSeason(
  session: Session,
  accountId: string,
  tmdbId: number,
  season: number,
  rating: number | null,
): Promise<void> {
  const key = and(
    own(accountSeriesRatings, accountId, tmdbId),
    eq(accountSeriesRatings.seasonNumber, season),
    isNull(accountSeriesRatings.episodeNumber),
  );
  if (rating === null) {
    await session.db.delete(accountSeriesRatings).where(key);
    return;
  }
  const updated = await session.db
    .update(accountSeriesRatings)
    .set({ rating })
    .where(key)
    .returning({ season: accountSeriesRatings.seasonNumber });
  if (updated.length > 0) return;
  await session.db.insert(accountSeriesRatings).values({
    accountId,
    rating,
    seasonNumber: season,
    tmdbId,
  });
}

const setSeriesRatingAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't save your rating. Please try again",
    input: [TMDB_ID, RATING_SCOPE, z.number().nullable()],
    name: "SeriesRating write",
  },
  async ([tmdbId, scope, rating], { session, userId }): Promise<LogResult> => {
    const problem = rated(rating);
    if (problem) return fail(problem);

    return withSeries(tmdbId, async (media) => {
      const { aired } = media;
      const before = await readSeriesLog(session, userId, tmdbId, aired);

      if (scope.kind === "series") {
        await rateSeries(session, userId, tmdbId, media, rating, before.review);
      } else {
        if (rating !== null) {
          try {
            cursorFor(aired, scope);
          } catch {
            return fail(NOT_AIRED);
          }
        }
        await rateSeason(session, userId, tmdbId, scope.season, rating);
      }
      return seriesLogResult(session, userId, tmdbId, aired);
    });
  },
);

async function writeSeriesLike(
  session: Session,
  accountId: string,
  tmdbId: number,
  { snapshot }: SeriesMedia,
  liked: boolean,
): Promise<void> {
  if (!liked) {
    await session.db
      .delete(accountSeriesLikes)
      .where(own(accountSeriesLikes, accountId, tmdbId));
    return;
  }
  await session.db
    .insert(accountSeriesLikes)
    .values({ ...snapshot, accountId, tmdbId })
    .onConflictDoNothing();
}

async function writeSeriesReview(
  session: Session,
  accountId: string,
  tmdbId: number,
  { snapshot }: SeriesMedia,
  { content, isSpoiler, rating }: z.output<typeof REVIEW_DRAFT>,
): Promise<void> {
  if (!content && rating === null) {
    await session.db
      .delete(accountSeriesReviews)
      .where(own(accountSeriesReviews, accountId, tmdbId));
    return;
  }
  const { payload: _payload, ...fields } = snapshot;
  const values = {
    content,
    isSpoiler: isSpoiler && content.length > 0,
    rating,
  };
  await session.db
    .insert(accountSeriesReviews)
    .values({ ...fields, ...values, accountId, tmdbId })
    .onConflictDoUpdate({
      set: { ...fields, ...values },
      target: [accountSeriesReviews.accountId, accountSeriesReviews.tmdbId],
    });
}

const saveSeriesLogAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't save your log. Please try again",
    input: [TMDB_ID, SERIES_LOG],
    name: "SeriesLog save",
  },
  async ([tmdbId, input], { session, userId }): Promise<LogResult> =>
    withSeries(tmdbId, async (media) => {
      const { aired } = media;
      const before = await readSeriesLog(session, userId, tmdbId, aired);

      if (input.progress && aired.length > 0) {
        const moved = await advanceProgress(
          session,
          userId,
          tmdbId,
          media,
          before,
          input.progress,
          input.watchedOn,
        );
        if ("error" in moved) return fail(moved.error);
      }

      await writeSeriesLike(session, userId, tmdbId, media, input.liked);
      await writeSeriesReview(session, userId, tmdbId, media, input.review);
      return seriesLogResult(session, userId, tmdbId, aired);
    }),
);

const restartSeriesAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't restart this series. Please try again",
    input: [TMDB_ID],
    name: "SeriesLog restart",
  },
  async ([tmdbId], { session, userId }): Promise<LogResult> =>
    withSeries(tmdbId, async (media) => {
      const before = await readSeriesLog(session, userId, tmdbId, media.aired);
      if (!before.completed)
        return fail("Finish this series before watching it again");
      await writeCursor(session, userId, tmdbId, media, null, before, {
        restart: true,
      });
      return seriesLogResult(session, userId, tmdbId, media.aired);
    }),
);

const SERIES_LOG_TABLES = [
  accountSeriesDiary,
  accountSeriesRatings,
  accountSeriesReviews,
  accountSeriesLikes,
  accountSeries,
] as const;

const removeSeriesLogAction = writeAction(
  {
    ...LOG_WRITE,
    fallback: "Couldn't remove this series. Please try again",
    input: [TMDB_ID],
    name: "SeriesLog remove",
  },
  async ([tmdbId], { session, userId }): Promise<LogResult> => {
    for (const table of SERIES_LOG_TABLES) {
      await session.db.delete(table).where(own(table, userId, tmdbId));
    }
    return ok({ log: EMPTY_SERIES_LOG });
  },
);

const setSeriesLibraryAction = writeAction(
  {
    fallback: "Couldn't update your library. Please try again",
    input: [TMDB_ID, z.enum(["liked", "watchlist"]), z.boolean()],
    name: "SeriesLibrary write",
    scope: "library",
  },
  async ([tmdbId, kind, active], { session, userId }): Promise<LogResult> => {
    const table =
      kind === "liked" ? accountSeriesLikes : accountSeriesWatchlist;
    if (!active) {
      await session.db.delete(table).where(own(table, userId, tmdbId));
    } else {
      if (kind === "watchlist") {
        const current = await readSeriesLog(session, userId, tmdbId, null);
        if (current.cursor) return fail("You've already started this");
      }
      const details = await getSeriesDetails(tmdbId);
      if (!details.success) return fail(LOAD_FAILED);
      await session.db
        .insert(table)
        .values({
          ...seriesSnapshot(details.data),
          accountId: userId,
          tmdbId,
        })
        .onConflictDoNothing();
    }
    return seriesLogResult(session, userId, tmdbId, null);
  },
);

const getAiredSeasonsAction = readAction(
  {
    fallback: "Couldn't load the episodes. Please try again",
    input: [TMDB_ID],
    name: "SeriesEpisodes read",
  },
  async ([tmdbId]): Promise<ActionResult<{ seasons: AiredSeason[] }>> => {
    const seasons = await getAiredSeasons(tmdbId);
    return seasons ? ok({ seasons }) : fail(LOAD_FAILED);
  },
);

const CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

export const movieActions = {
  getLibraryMarksAction,
  setMovieLibraryAction,
  deleteDiaryEntryAction,
  saveMovieLogAction,
  removeMovieLogAction,
};

export const seriesActions = {
  setSeriesProgressAction,
  setSeriesMarkDayAction,
  undoSeriesProgressAction,
  setSeriesRatingAction,
  saveSeriesLogAction,
  restartSeriesAction,
  removeSeriesLogAction,
  setSeriesLibraryAction,
  getAiredSeasonsAction,
};

const logRoute = <T>(
  name: string,
  empty: T,
  read: (session: Session, userId: string, tmdbId: number) => Promise<T>,
) =>
  route(
    {
      caller: "viewer",
      fallback: "Couldn't load your log. Please try again",
      name,
      query: z.object({ id: z.coerce.number().pipe(TMDB_ID) }),
    },
    async ({ query, user }) => ({
      log: user ? await read(viewer(user.id), user.id, query.id) : empty,
    }),
  );

export const routes = {
  "/api/movie/log": {
    GET: logRoute("MovieLog read", EMPTY_MOVIE_LOG, readMovieLog),
  },
  "/api/series/log": {
    GET: logRoute(
      "SeriesLog read",
      EMPTY_SERIES_LOG,
      async (session, userId, tmdbId) =>
        readSeriesLog(session, userId, tmdbId, await getAiredEpisodes(tmdbId)),
    ),
  },
  "/api/series/facts": {
    GET: route(
      {
        limit: { perMinute: 120, scope: "picture" },
        query: z.object({ id: z.string().catch("") }),
      },
      async ({ query }) => {
        const id = parseSeriesId(query.id);
        const result = id === null ? null : await getSeriesFacts(id);
        return Response.json(
          { facts: result?.success ? result.data : null },
          { headers: { "Cache-Control": CACHE_CONTROL } },
        );
      },
    ),
  },
};
