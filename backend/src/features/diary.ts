import { and, desc, eq, gte, inArray, lt, max, min } from "drizzle-orm";
import type { Session } from "#lib/db";
import {
  accountDiary,
  accountLikes,
  accountSeriesDiary,
  accountSeriesLikes,
  accountSeriesReviews,
  reviews,
} from "#lib/schema";
import { tmdbImageUrl } from "@guffin/shared/lib/tmdb";
import { getAmbientPalette, getAnySeriesDetails } from "#lib/tmdb";
import {
  type DiaryMonth,
  seasonStretches,
  shiftMonth,
} from "@guffin/shared/features/diary/model";
import { forViewer } from "#lib/action";

const MONTH_LIMIT = 400;

const SEASON_LOOKUP_LIMIT = 60;

interface DiaryInput {
  accountId: string;
  month: string | null;
  session: Session;
}

type DiaryTable = typeof accountDiary | typeof accountSeriesDiary;

type LikeTable = typeof accountLikes | typeof accountSeriesLikes;

type ReviewTable = typeof reviews | typeof accountSeriesReviews;

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

const monthOf = (day: string | null | undefined): string | null =>
  day?.slice(0, 7) ?? null;

async function readMonths(
  table: DiaryTable,
  { accountId, month, session }: DiaryInput,
) {
  const own = eq(table.accountId, accountId);
  let target = month;
  if (!target) {
    const [row] = await session.db
      .select({ day: max(table.watchedOn) })
      .from(table)
      .where(own);
    target = monthOf(row?.day) ?? new Date().toISOString().slice(0, 7);
  }
  const [[before], [after]] = await Promise.all([
    session.db
      .select({ day: max(table.watchedOn) })
      .from(table)
      .where(and(own, lt(table.watchedOn, `${target}-01`))),
    session.db
      .select({ day: min(table.watchedOn) })
      .from(table)
      .where(and(own, gte(table.watchedOn, `${shiftMonth(target, 1)}-01`))),
  ]);
  return {
    next: monthOf(after?.day),
    previous: monthOf(before?.day),
    target,
  };
}

const withinMonth = (table: DiaryTable, accountId: string, month: string) =>
  and(
    eq(table.accountId, accountId),
    gte(table.watchedOn, `${month}-01`),
    lt(table.watchedOn, `${shiftMonth(month, 1)}-01`),
  );

async function readReviews(
  session: Session,
  table: ReviewTable,
  accountId: string,
  tmdbIds: number[],
) {
  const rows =
    tmdbIds.length > 0
      ? await session.db
          .select({
            content: table.content,
            rating: table.rating,
            tmdbId: table.tmdbId,
          })
          .from(table)
          .where(
            and(eq(table.accountId, accountId), inArray(table.tmdbId, tmdbIds)),
          )
      : [];
  return new Map(rows.map((row) => [row.tmdbId, row]));
}

async function readLikes(
  session: Session,
  table: LikeTable,
  accountId: string,
  tmdbIds: number[],
): Promise<Set<number>> {
  const rows =
    tmdbIds.length > 0
      ? await session.db
          .select({ tmdbId: table.tmdbId })
          .from(table)
          .where(
            and(eq(table.accountId, accountId), inArray(table.tmdbId, tmdbIds)),
          )
      : [];
  return new Set(rows.map((row) => row.tmdbId));
}

const reviewSummary = (review?: {
  content: string | null;
  rating: number | string | null;
}) => ({
  hasReview: Boolean(review?.content?.trim()),
  rating: review?.rating == null ? null : Number(review.rating),
});

async function readPosterTints(paths: (string | null)[]) {
  return new Map(
    await Promise.all(
      unique(paths).map(async (path) => {
        const palette = await getAmbientPalette(
          tmdbImageUrl("poster", path, "w185"),
        );
        return [path, palette?.regions.bottom.color ?? null] as const;
      }),
    ),
  );
}

export async function getDiaryMonth(input: DiaryInput): Promise<DiaryMonth> {
  const { accountId, session } = input;
  const { next, previous, target } = await readMonths(accountDiary, input);

  const rows = await session.db
    .select({
      id: accountDiary.id,
      isRewatch: accountDiary.isRewatch,
      posterPath: accountDiary.posterPath,
      releaseDate: accountDiary.releaseDate,
      tags: accountDiary.tags,
      title: accountDiary.title,
      tmdbId: accountDiary.tmdbId,
      watchedOn: accountDiary.watchedOn,
      watchedWith: accountDiary.watchedWith,
    })
    .from(accountDiary)
    .where(withinMonth(accountDiary, accountId, target))
    .orderBy(desc(accountDiary.watchedOn), desc(accountDiary.watchedAt))
    .limit(MONTH_LIMIT);

  const ids = unique(rows.map((row) => row.tmdbId));
  const reviewed = await readReviews(session, reviews, accountId, ids);
  const liked = await readLikes(session, accountLikes, accountId, ids);
  const tints = await readPosterTints(rows.map((row) => row.posterPath));

  return {
    entries: rows.map(({ releaseDate, ...row }) => ({
      ...row,
      ...reviewSummary(reviewed.get(row.tmdbId)),
      liked: liked.has(row.tmdbId),
      tint: tints.get(row.posterPath) ?? null,
      year: releaseDate?.slice(0, 4) ?? null,
    })),
    month: target,
    next,
    previous,
  };
}

async function seasonTotals(
  ids: readonly number[],
): Promise<Map<number, Map<number, number>>> {
  const found = await Promise.all(
    ids.slice(0, SEASON_LOOKUP_LIMIT).map(async (id) => {
      const result = await getAnySeriesDetails(id).catch(() => null);
      const seasons = result?.success ? result.data.seasons : [];
      return [
        id,
        new Map(seasons.map((season) => [season.number, season.episodes])),
      ] as const;
    }),
  );
  return new Map(found);
}

async function readEarlierEpisodes(
  session: Session,
  accountId: string,
  tmdbIds: number[],
  month: string,
) {
  if (tmdbIds.length === 0) return [];
  const table = accountSeriesDiary;
  return session.db
    .select({
      episodeNumber: table.episodeNumber,
      seasonNumber: table.seasonNumber,
      tmdbId: table.tmdbId,
    })
    .from(table)
    .where(
      and(
        eq(table.accountId, accountId),
        inArray(table.tmdbId, tmdbIds),
        lt(table.watchedOn, `${month}-01`),
      ),
    );
}

export async function getSeriesDiaryMonth(
  input: DiaryInput,
): Promise<DiaryMonth> {
  const { accountId, session } = input;
  const table = accountSeriesDiary;
  const { next, previous, target } = await readMonths(table, input);

  const rows = await session.db
    .select({
      episodeNumber: table.episodeNumber,
      firstAirDate: table.firstAirDate,
      isRewatch: table.isRewatch,
      posterPath: table.posterPath,
      seasonNumber: table.seasonNumber,
      title: table.title,
      tmdbId: table.tmdbId,
      watchedOn: table.watchedOn,
    })
    .from(table)
    .where(withinMonth(table, accountId, target))
    .orderBy(desc(table.watchedOn), desc(table.watchedAt))
    .limit(MONTH_LIMIT);

  const ids = unique(rows.map((row) => row.tmdbId));
  const reviewed = await readReviews(
    session,
    accountSeriesReviews,
    accountId,
    ids,
  );
  const liked = await readLikes(session, accountSeriesLikes, accountId, ids);
  const [earlier, totals] = await Promise.all([
    readEarlierEpisodes(session, accountId, ids, target),
    seasonTotals(ids),
  ]);

  const summaryOf = (tmdbId: number) => ({
    ...reviewSummary(reviewed.get(tmdbId)),
    liked: liked.has(tmdbId),
  });

  const journeys = [...Map.groupBy(rows, (row) => row.tmdbId)]
    .map(([tmdbId, watched]) => {
      const days = watched.map((row) => row.watchedOn).sort();
      const [show] = watched;
      return {
        ...summaryOf(tmdbId),
        firstDay: days[0]!,
        isRewatch: watched.some((row) => row.isRewatch),
        lastDay: days.at(-1)!,
        posterPath: show!.posterPath,
        seasons: seasonStretches(
          watched,
          earlier.filter((row) => row.tmdbId === tmdbId),
          totals.get(tmdbId) ?? new Map(),
        ),
        title: show!.title,
        tmdbId,
        watched: watched.length,
      };
    })
    .sort(
      (a, b) => b.watched - a.watched || b.lastDay.localeCompare(a.lastDay),
    );

  const days = Map.groupBy(rows, (row) => `${row.watchedOn}-${row.tmdbId}`);
  const entries = [...days].map(([id, watched]) => {
    const show = watched[0]!;
    const episodes = watched
      .toSorted(
        (a, b) =>
          a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber,
      )
      .map((row) => ({
        code: `S${row.seasonNumber}·E${row.episodeNumber}`,
        isRewatch: row.isRewatch,
      }));
    return {
      ...summaryOf(show.tmdbId),
      episodes,
      id,
      isRewatch: episodes.some((episode) => episode.isRewatch),
      posterPath: show.posterPath,
      tags: [],
      tint: null,
      title: show.title,
      tmdbId: show.tmdbId,
      watchedOn: show.watchedOn,
      watchedWith: [],
      year: show.firstAirDate?.slice(0, 4) ?? null,
    };
  });

  return { entries, journeys, month: target, next, previous };
}

export const reads = {
  getDiaryMonth: forViewer(getDiaryMonth),
  getSeriesDiaryMonth: forViewer(getSeriesDiaryMonth),
};
